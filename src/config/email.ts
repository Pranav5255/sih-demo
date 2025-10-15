import { config } from './env';
import { EmailConnector } from '../services/EmailConnector';
import { EmailConfig } from '../types/email';
import { logInfo, logError } from './logger';

class EmailConnectorManager {
  private connector: EmailConnector | null = null;
  private isInitialized = false;

  public async initialize(): Promise<EmailConnector> {
    if (this.connector && this.isInitialized) {
      return this.connector;
    }

    try {
      const emailConfig: EmailConfig = {
        host: config.imap.host,
        port: config.imap.port,
        user: config.imap.user,
        password: config.imap.password,
        tls: config.imap.tls,
        tlsOptions: {
          rejectUnauthorized: false // For development/testing
        },
        connTimeout: config.imap.connTimeout,
        authTimeout: config.imap.authTimeout,
        keepalive: config.imap.keepalive
      };

      this.connector = new EmailConnector(emailConfig);
      this.setupEventHandlers();
      
      logInfo('Email connector initialized', {
        host: emailConfig.host,
        port: emailConfig.port,
        user: emailConfig.user
      });

      this.isInitialized = true;
      return this.connector;

    } catch (error) {
      logError(error as Error, { context: 'Email connector initialization' });
      throw error;
    }
  }

  private setupEventHandlers(): void {
    if (!this.connector) return;

    this.connector.on('connected', () => {
      logInfo('Email connector connected successfully');
    });

    this.connector.on('disconnected', () => {
      logInfo('Email connector disconnected');
    });

    this.connector.on('error', (error: Error) => {
      logError(error, { context: 'Email connector error' });
    });

    this.connector.on('maxReconnectAttemptsReached', () => {
      logError(new Error('Email connector max reconnection attempts reached'), {
        context: 'Email connector critical error'
      });
    });

    this.connector.on('emailReceived', (emailMessage) => {
      logInfo('New email received', {
        messageId: emailMessage.messageId,
        from: emailMessage.from,
        subject: emailMessage.subject,
        attachmentCount: emailMessage.attachments.length
      });
    });

    this.connector.on('emailProcessingError', (errorInfo) => {
      logError(errorInfo.error, {
        context: 'Email processing error',
        seqno: errorInfo.seqno,
        processingTime: errorInfo.processingTime
      });
    });
  }

  public getConnector(): EmailConnector | null {
    return this.connector;
  }

  public async disconnect(): Promise<void> {
    if (this.connector) {
      await this.connector.disconnect();
      this.connector = null;
      this.isInitialized = false;
      logInfo('Email connector disconnected and cleaned up');
    }
  }

  public async healthCheck(): Promise<boolean> {
    if (!this.connector) {
      return false;
    }

    return this.connector.isConnectedToServer();
  }
}

// Export singleton instance
export const emailConnectorManager = new EmailConnectorManager();

// Export convenience function
export const getEmailConnector = async (): Promise<EmailConnector> => {
  return emailConnectorManager.initialize();
};