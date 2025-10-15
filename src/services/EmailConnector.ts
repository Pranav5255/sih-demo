import Imap from 'node-imap';
import { simpleParser, ParsedMail, Attachment } from 'mailparser';
import { EventEmitter } from 'events';
import { logInfo, logError, logWarn } from '../config/logger';
import { 
  EmailMessage, 
  EmailAttachment, 
  ParsedEmail, 
  EmailConfig, 
  EmailMonitoringStats 
} from '../types/email';

export class EmailConnector extends EventEmitter {
  private imap: Imap | null = null;
  private config: EmailConfig;
  private isConnected = false;
  private isMonitoring = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 5000; // 5 seconds
  private stats: EmailMonitoringStats = {
    totalProcessed: 0,
    successfullyProcessed: 0,
    failed: 0,
    averageProcessingTime: 0
  };

  constructor(config: EmailConfig) {
    super();
    this.config = config;
    this.setupImap();
  }

  private setupImap(): void {
    const imapConfig: any = {
      user: this.config.user,
      password: this.config.password,
      host: this.config.host,
      port: this.config.port,
      tls: this.config.tls,
      connTimeout: this.config.connTimeout,
      authTimeout: this.config.authTimeout,
      keepalive: this.config.keepalive
    };

    if (this.config.tlsOptions) {
      imapConfig.tlsOptions = this.config.tlsOptions;
    }

    this.imap = new Imap(imapConfig);

    this.setupImapEventHandlers();
  }

  private setupImapEventHandlers(): void {
    if (!this.imap) return;

    this.imap.once('ready', () => {
      logInfo('IMAP connection ready');
      this.isConnected = true;
      this.reconnectAttempts = 0;
      this.emit('connected');
    });

    this.imap.once('error', (error: Error) => {
      logError(error, { context: 'IMAP connection error' });
      this.isConnected = false;
      this.emit('error', error);
      this.handleReconnection();
    });

    this.imap.once('end', () => {
      logInfo('IMAP connection ended');
      this.isConnected = false;
      this.emit('disconnected');
      if (this.isMonitoring) {
        this.handleReconnection();
      }
    });
  }

  private async handleReconnection(): Promise<void> {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logError(new Error('Max reconnection attempts reached'), {
        context: 'Email connector reconnection'
      });
      this.emit('maxReconnectAttemptsReached');
      return;
    }

    this.reconnectAttempts++;
    logWarn(`Attempting to reconnect to IMAP server (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

    setTimeout(async () => {
      try {
        await this.connect();
      } catch (error) {
        logError(error as Error, { context: 'IMAP reconnection failed' });
      }
    }, this.reconnectDelay * this.reconnectAttempts);
  }

  public async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isConnected) {
        resolve();
        return;
      }

      if (!this.imap) {
        this.setupImap();
      }

      const timeout = setTimeout(() => {
        reject(new Error('IMAP connection timeout'));
      }, this.config.connTimeout);

      this.imap!.once('ready', () => {
        clearTimeout(timeout);
        resolve();
      });

      this.imap!.once('error', (error: Error) => {
        clearTimeout(timeout);
        reject(error);
      });

      this.imap!.connect();
    });
  }

  public async disconnect(): Promise<void> {
    return new Promise((resolve) => {
      this.isMonitoring = false;
      
      if (this.imap && this.isConnected) {
        this.imap.once('end', () => {
          resolve();
        });
        this.imap.end();
      } else {
        resolve();
      }
    });
  }

  public async startMonitoring(mailbox = 'INBOX'): Promise<void> {
    if (!this.isConnected) {
      await this.connect();
    }

    return new Promise((resolve, reject) => {
      this.imap!.openBox(mailbox, false, (error, box) => {
        if (error) {
          reject(error);
          return;
        }

        logInfo(`Monitoring mailbox: ${mailbox}`, { 
          totalMessages: box.messages.total,
          newMessages: box.messages.new 
        });

        this.isMonitoring = true;
        this.setupMailboxMonitoring();
        resolve();
      });
    });
  }

  private setupMailboxMonitoring(): void {
    if (!this.imap) return;

    // Listen for new messages
    this.imap.on('mail', (numNewMsgs: number) => {
      logInfo(`Received ${numNewMsgs} new email(s)`);
      this.processNewMessages();
    });

    // Process existing unread messages
    this.processNewMessages();
  }

  private async processNewMessages(): Promise<void> {
    if (!this.imap || !this.isConnected) return;

    try {
      // Search for unread messages
      this.imap.search(['UNSEEN'], (error, results) => {
        if (error) {
          logError(error, { context: 'Email search failed' });
          return;
        }

        if (results.length === 0) {
          logInfo('No new unread messages');
          return;
        }

        logInfo(`Processing ${results.length} unread message(s)`);
        this.fetchAndProcessMessages(results);
      });
    } catch (error) {
      logError(error as Error, { context: 'Processing new messages' });
    }
  }

  private fetchAndProcessMessages(messageIds: number[]): void {
    if (!this.imap) return;

    const fetch = this.imap.fetch(messageIds, {
      bodies: '',
      markSeen: true,
      struct: true
    });

    fetch.on('message', (msg, seqno) => {
      this.processMessage(msg, seqno);
    });

    fetch.once('error', (error: Error) => {
      logError(error, { context: 'Message fetch error' });
    });

    fetch.once('end', () => {
      logInfo('Finished processing batch of messages');
    });
  }

  private processMessage(msg: any, seqno: number): void {
    const startTime = Date.now();
    let buffer = '';

    msg.on('body', (stream: any) => {
      stream.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
      });

      stream.once('end', async () => {
        try {
          const parsedEmail = await this.parseEmail(buffer);
          const emailMessage = this.convertToEmailMessage(parsedEmail, seqno);
          
          const processingTime = Date.now() - startTime;
          this.updateStats(true, processingTime);

          logInfo('Email processed successfully', {
            messageId: emailMessage.messageId,
            from: emailMessage.from,
            subject: emailMessage.subject,
            processingTime: `${processingTime}ms`
          });

          this.emit('emailReceived', emailMessage);

        } catch (error) {
          const processingTime = Date.now() - startTime;
          this.updateStats(false, processingTime);
          
          logError(error as Error, { 
            context: 'Email parsing failed',
            seqno,
            processingTime: `${processingTime}ms`
          });

          this.emit('emailProcessingError', {
            error: error as Error,
            seqno,
            processingTime
          });
        }
      });
    });

    msg.once('attributes', (attrs: any) => {
      logInfo('Message attributes', {
        seqno,
        uid: attrs.uid,
        flags: attrs.flags,
        date: attrs.date
      });
    });
  }

  private async parseEmail(rawEmail: string): Promise<ParsedEmail> {
    try {
      const parsed: ParsedMail = await simpleParser(rawEmail);
      
      // Extract from address safely
      let fromAddress = '';
      let fromName: string | undefined = undefined;
      if (parsed.from && 'value' in parsed.from && Array.isArray(parsed.from.value) && parsed.from.value.length > 0) {
        const firstFrom = parsed.from.value[0];
        if (firstFrom) {
          fromAddress = firstFrom.address || '';
          fromName = firstFrom.name;
        }
      }
      
      // Extract to addresses safely
      const toAddresses: Array<{ address: string; name?: string }> = [];
      if (parsed.to && 'value' in parsed.to && Array.isArray(parsed.to.value)) {
        parsed.to.value.forEach((addr: any) => {
          toAddresses.push({
            address: addr.address || '',
            ...(addr.name && { name: addr.name })
          });
        });
      }
      
      return {
        messageId: parsed.messageId || `generated-${Date.now()}`,
        from: {
          address: fromAddress,
          ...(fromName && { name: fromName })
        },
        to: toAddresses,
        subject: parsed.subject || '',
        text: parsed.text || '',
        html: typeof parsed.html === 'string' ? parsed.html : undefined,
        attachments: this.processAttachments(parsed.attachments || []),
        date: parsed.date || new Date(),
        headers: this.convertHeaders(parsed.headers)
      };
    } catch (error) {
      logError(error as Error, { context: 'Email parsing error' });
      throw new Error(`Failed to parse email: ${(error as Error).message}`);
    }
  }

  private processAttachments(attachments: Attachment[]): EmailAttachment[] {
    return attachments.map(attachment => ({
      filename: attachment.filename || 'unknown',
      contentType: attachment.contentType || 'application/octet-stream',
      size: attachment.size || 0,
      content: attachment.content,
      contentId: attachment.contentId
    }));
  }

  private convertHeaders(headers: any): Record<string, string> {
    const result: Record<string, string> = {};
    
    if (headers && typeof headers === 'object') {
      if (headers instanceof Map) {
        headers.forEach((value, key) => {
          result[key] = String(value);
        });
      } else {
        Object.entries(headers).forEach(([key, value]) => {
          result[key] = String(value);
        });
      }
    }
    
    return result;
  }

  private convertToEmailMessage(parsedEmail: ParsedEmail, _seqno: number): EmailMessage {
    return {
      messageId: parsedEmail.messageId,
      from: parsedEmail.from.address,
      to: parsedEmail.to.map(addr => addr.address),
      subject: parsedEmail.subject,
      body: parsedEmail.text,
      htmlBody: parsedEmail.html,
      attachments: parsedEmail.attachments,
      receivedAt: parsedEmail.date,
      headers: parsedEmail.headers
    };
  }

  private updateStats(success: boolean, processingTime: number): void {
    this.stats.totalProcessed++;
    
    if (success) {
      this.stats.successfullyProcessed++;
    } else {
      this.stats.failed++;
    }

    // Update average processing time
    const totalTime = this.stats.averageProcessingTime * (this.stats.totalProcessed - 1) + processingTime;
    this.stats.averageProcessingTime = totalTime / this.stats.totalProcessed;
    
    this.stats.lastProcessedAt = new Date();
  }

  public getStats(): EmailMonitoringStats {
    return { ...this.stats };
  }

  public resetStats(): void {
    this.stats = {
      totalProcessed: 0,
      successfullyProcessed: 0,
      failed: 0,
      averageProcessingTime: 0
    };
  }

  public isConnectedToServer(): boolean {
    return this.isConnected;
  }

  public isCurrentlyMonitoring(): boolean {
    return this.isMonitoring;
  }
}