import { EventEmitter } from 'events';
import { EmailConnector } from './EmailConnector';
import { EmailToTicketService } from './EmailToTicketService';
import { EmailMessage, EmailProcessingResult } from '../types/email';
import { logInfo, logError, logWarn } from '../config/logger';

export interface EmailProcessorStats {
  totalEmailsReceived: number;
  totalTicketsCreated: number;
  totalProcessingErrors: number;
  averageProcessingTime: number;
  lastProcessedAt?: Date;
  isRunning: boolean;
}

export class EmailProcessor extends EventEmitter {
  private emailConnector: EmailConnector;
  private emailToTicketService: EmailToTicketService;
  private isProcessing = false;
  private stats: EmailProcessorStats = {
    totalEmailsReceived: 0,
    totalTicketsCreated: 0,
    totalProcessingErrors: 0,
    averageProcessingTime: 0,
    isRunning: false
  };

  constructor(emailConnector: EmailConnector) {
    super();
    this.emailConnector = emailConnector;
    this.emailToTicketService = new EmailToTicketService();
    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    // Listen for new emails from the connector
    this.emailConnector.on('emailReceived', (emailMessage: EmailMessage) => {
      this.handleNewEmail(emailMessage);
    });

    this.emailConnector.on('emailProcessingError', (errorInfo: any) => {
      logError(errorInfo.error, {
        context: 'Email connector processing error',
        seqno: errorInfo.seqno
      });
      this.stats.totalProcessingErrors++;
    });

    this.emailConnector.on('connected', () => {
      logInfo('Email processor connected to email server');
      this.emit('connected');
    });

    this.emailConnector.on('disconnected', () => {
      logInfo('Email processor disconnected from email server');
      this.emit('disconnected');
    });

    this.emailConnector.on('error', (error: Error) => {
      logError(error, { context: 'Email processor connection error' });
      this.emit('error', error);
    });
  }

  /**
   * Start the email processing service
   */
  async start(mailbox = 'INBOX'): Promise<void> {
    try {
      logInfo('Starting email processor', { mailbox });
      
      if (!this.emailConnector.isConnectedToServer()) {
        await this.emailConnector.connect();
      }

      await this.emailConnector.startMonitoring(mailbox);
      
      this.isProcessing = true;
      this.stats.isRunning = true;
      
      logInfo('Email processor started successfully', { 
        mailbox,
        isConnected: this.emailConnector.isConnectedToServer(),
        isMonitoring: this.emailConnector.isCurrentlyMonitoring()
      });

      this.emit('started');

    } catch (error) {
      logError(error as Error, { context: 'Failed to start email processor' });
      this.stats.isRunning = false;
      throw error;
    }
  }

  /**
   * Stop the email processing service
   */
  async stop(): Promise<void> {
    try {
      logInfo('Stopping email processor');
      
      this.isProcessing = false;
      this.stats.isRunning = false;
      
      await this.emailConnector.disconnect();
      
      logInfo('Email processor stopped successfully');
      this.emit('stopped');

    } catch (error) {
      logError(error as Error, { context: 'Failed to stop email processor' });
      throw error;
    }
  }

  /**
   * Handle a new email message
   */
  private async handleNewEmail(emailMessage: EmailMessage): Promise<void> {
    const startTime = Date.now();
    
    try {
      logInfo('Processing new email', {
        messageId: emailMessage.messageId,
        from: emailMessage.from,
        subject: emailMessage.subject,
        attachmentCount: emailMessage.attachments.length
      });

      this.stats.totalEmailsReceived++;

      // Skip processing if not currently processing
      if (!this.isProcessing) {
        logWarn('Email processor not active, skipping email', {
          messageId: emailMessage.messageId
        });
        return;
      }

      // Filter out auto-replies and system messages
      if (this.isAutoReply(emailMessage)) {
        logInfo('Skipping auto-reply email', {
          messageId: emailMessage.messageId,
          from: emailMessage.from
        });
        return;
      }

      // Process email to ticket conversion
      const result = await this.emailToTicketService.processEmailToTicket(emailMessage);
      
      const processingTime = Date.now() - startTime;
      this.updateProcessingStats(result.success, processingTime);

      if (result.success) {
        this.stats.totalTicketsCreated++;
        
        logInfo('Email successfully converted to ticket', {
          messageId: emailMessage.messageId,
          ticketId: result.ticketId,
          processingTime: `${processingTime}ms`
        });

        this.emit('ticketCreated', {
          emailMessage,
          ticketId: result.ticketId,
          processingTime
        });
      } else {
        this.stats.totalProcessingErrors++;
        
        logError(new Error(result.error || 'Unknown processing error'), {
          context: 'Email to ticket conversion failed',
          messageId: emailMessage.messageId,
          from: emailMessage.from,
          processingTime: `${processingTime}ms`
        });

        this.emit('processingError', {
          emailMessage,
          error: result.error,
          processingTime
        });
      }

    } catch (error) {
      const processingTime = Date.now() - startTime;
      this.stats.totalProcessingErrors++;
      this.updateProcessingStats(false, processingTime);

      logError(error as Error, {
        context: 'Unexpected error processing email',
        messageId: emailMessage.messageId,
        from: emailMessage.from,
        processingTime: `${processingTime}ms`
      });

      this.emit('processingError', {
        emailMessage,
        error: (error as Error).message,
        processingTime
      });
    }
  }

  /**
   * Check if an email is an auto-reply that should be ignored
   */
  private isAutoReply(emailMessage: EmailMessage): boolean {
    const subject = emailMessage.subject.toLowerCase();
    const body = emailMessage.body.toLowerCase();
    
    // Common auto-reply indicators
    const autoReplyIndicators = [
      'auto-reply',
      'automatic reply',
      'out of office',
      'vacation',
      'away message',
      'delivery failure',
      'undelivered mail',
      'mailer-daemon',
      'postmaster',
      'do not reply',
      'noreply',
      'no-reply'
    ];

    // Check subject and body for auto-reply indicators
    const hasAutoReplyIndicator = autoReplyIndicators.some(indicator =>
      subject.includes(indicator) || body.includes(indicator)
    );

    // Check headers for auto-reply indicators
    const hasAutoReplyHeaders = 
      emailMessage.headers['auto-submitted'] === 'auto-replied' ||
      emailMessage.headers['x-auto-response-suppress'] === 'all' ||
      emailMessage.headers['precedence'] === 'bulk';

    // Skip emails from system accounts
    const systemSenders = [
      'noreply',
      'no-reply',
      'donotreply',
      'mailer-daemon',
      'postmaster',
      'system'
    ];

    const isSystemSender = systemSenders.some(sender =>
      emailMessage.from.toLowerCase().includes(sender)
    );

    return hasAutoReplyIndicator || hasAutoReplyHeaders || isSystemSender;
  }

  /**
   * Update processing statistics
   */
  private updateProcessingStats(_success: boolean, processingTime: number): void {
    // Update average processing time
    const totalProcessed = this.stats.totalEmailsReceived;
    const currentAverage = this.stats.averageProcessingTime;
    this.stats.averageProcessingTime = 
      ((currentAverage * (totalProcessed - 1)) + processingTime) / totalProcessed;

    this.stats.lastProcessedAt = new Date();
  }

  /**
   * Get current processing statistics
   */
  getStats(): EmailProcessorStats {
    return { ...this.stats };
  }

  /**
   * Reset processing statistics
   */
  resetStats(): void {
    this.stats = {
      totalEmailsReceived: 0,
      totalTicketsCreated: 0,
      totalProcessingErrors: 0,
      averageProcessingTime: 0,
      isRunning: this.stats.isRunning
    };
    
    logInfo('Email processor statistics reset');
  }

  /**
   * Process a single email manually (for testing)
   */
  async processEmailManually(emailMessage: EmailMessage): Promise<EmailProcessingResult> {
    logInfo('Processing email manually', {
      messageId: emailMessage.messageId,
      from: emailMessage.from
    });

    return await this.emailToTicketService.processEmailToTicket(emailMessage);
  }

  /**
   * Health check for the email processor
   */
  async healthCheck(): Promise<{
    isConnected: boolean;
    isMonitoring: boolean;
    isProcessing: boolean;
    connectorStats: any;
  }> {
    return {
      isConnected: this.emailConnector.isConnectedToServer(),
      isMonitoring: this.emailConnector.isCurrentlyMonitoring(),
      isProcessing: this.isProcessing,
      connectorStats: this.emailConnector.getStats()
    };
  }

  /**
   * Check if the processor is currently running
   */
  isRunning(): boolean {
    return this.stats.isRunning;
  }
}