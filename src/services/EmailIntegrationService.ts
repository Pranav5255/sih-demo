import { EventEmitter } from 'events';
import { EmailConnector } from './EmailConnector';
import { EmailProcessor } from './EmailProcessor';
import { getEmailConnector } from '../config/email';
import { logInfo, logError, logWarn } from '../config/logger';

export interface EmailIntegrationStats {
  connector: {
    isConnected: boolean;
    isMonitoring: boolean;
    stats: any;
  };
  processor: {
    isRunning: boolean;
    stats: any;
  };
  uptime: number;
  lastHealthCheck?: Date;
}

export class EmailIntegrationService extends EventEmitter {
  private emailConnector: EmailConnector | null = null;
  private emailProcessor: EmailProcessor | null = null;
  private isInitialized = false;
  private startTime: Date | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor() {
    super();
  }

  /**
   * Initialize the email integration service
   */
  async initialize(): Promise<void> {
    try {
      logInfo('Initializing email integration service');

      // Get email connector instance
      this.emailConnector = await getEmailConnector();
      
      // Create email processor
      this.emailProcessor = new EmailProcessor(this.emailConnector);
      
      // Setup event forwarding
      this.setupEventForwarding();
      
      this.isInitialized = true;
      
      logInfo('Email integration service initialized successfully');
      this.emit('initialized');

    } catch (error) {
      logError(error as Error, { context: 'Email integration service initialization' });
      throw error;
    }
  }

  /**
   * Start the email integration service
   */
  async start(mailbox = 'INBOX'): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    if (!this.emailProcessor) {
      throw new Error('Email processor not initialized');
    }

    try {
      logInfo('Starting email integration service', { mailbox });
      
      await this.emailProcessor.start(mailbox);
      this.startTime = new Date();
      
      // Start health check monitoring
      this.startHealthCheckMonitoring();
      
      logInfo('Email integration service started successfully');
      this.emit('started');

    } catch (error) {
      logError(error as Error, { context: 'Email integration service start' });
      throw error;
    }
  }

  /**
   * Stop the email integration service
   */
  async stop(): Promise<void> {
    try {
      logInfo('Stopping email integration service');
      
      // Stop health check monitoring
      if (this.healthCheckInterval) {
        clearInterval(this.healthCheckInterval);
        this.healthCheckInterval = null;
      }
      
      // Stop email processor
      if (this.emailProcessor) {
        await this.emailProcessor.stop();
      }
      
      this.startTime = null;
      
      logInfo('Email integration service stopped successfully');
      this.emit('stopped');

    } catch (error) {
      logError(error as Error, { context: 'Email integration service stop' });
      throw error;
    }
  }

  /**
   * Restart the email integration service
   */
  async restart(mailbox = 'INBOX'): Promise<void> {
    logInfo('Restarting email integration service');
    
    await this.stop();
    await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
    await this.start(mailbox);
    
    logInfo('Email integration service restarted successfully');
    this.emit('restarted');
  }

  /**
   * Setup event forwarding from processor to integration service
   */
  private setupEventForwarding(): void {
    if (!this.emailProcessor) return;

    // Forward processor events
    this.emailProcessor.on('started', () => {
      logInfo('Email processor started');
      this.emit('processorStarted');
    });

    this.emailProcessor.on('stopped', () => {
      logInfo('Email processor stopped');
      this.emit('processorStopped');
    });

    this.emailProcessor.on('connected', () => {
      logInfo('Email processor connected');
      this.emit('connected');
    });

    this.emailProcessor.on('disconnected', () => {
      logWarn('Email processor disconnected');
      this.emit('disconnected');
    });

    this.emailProcessor.on('error', (error: Error) => {
      logError(error, { context: 'Email processor error' });
      this.emit('error', error);
    });

    this.emailProcessor.on('ticketCreated', (data: any) => {
      logInfo('Ticket created from email', {
        messageId: data.emailMessage.messageId,
        ticketId: data.ticketId,
        from: data.emailMessage.from,
        subject: data.emailMessage.subject
      });
      this.emit('ticketCreated', data);
    });

    this.emailProcessor.on('processingError', (data: any) => {
      logError(new Error(data.error), {
        context: 'Email processing error',
        messageId: data.emailMessage.messageId,
        from: data.emailMessage.from
      });
      this.emit('processingError', data);
    });
  }

  /**
   * Start periodic health check monitoring
   */
  private startHealthCheckMonitoring(): void {
    // Check health every 5 minutes
    this.healthCheckInterval = setInterval(async () => {
      try {
        const health = await this.getHealthStatus();
        
        if (!health.connector.isConnected || !health.processor.isRunning) {
          logWarn('Email integration service health check failed', health);
          this.emit('healthCheckFailed', health);
        } else {
          logInfo('Email integration service health check passed');
          this.emit('healthCheckPassed', health);
        }
      } catch (error) {
        logError(error as Error, { context: 'Health check monitoring' });
        this.emit('healthCheckError', error);
      }
    }, 5 * 60 * 1000); // 5 minutes
  }

  /**
   * Get comprehensive health status
   */
  async getHealthStatus(): Promise<EmailIntegrationStats> {
    const stats: EmailIntegrationStats = {
      connector: {
        isConnected: false,
        isMonitoring: false,
        stats: {}
      },
      processor: {
        isRunning: false,
        stats: {}
      },
      uptime: 0,
      lastHealthCheck: new Date()
    };

    try {
      if (this.emailConnector) {
        stats.connector.isConnected = this.emailConnector.isConnectedToServer();
        stats.connector.isMonitoring = this.emailConnector.isCurrentlyMonitoring();
        stats.connector.stats = this.emailConnector.getStats();
      }

      if (this.emailProcessor) {
        const processorHealth = await this.emailProcessor.healthCheck();
        stats.processor.isRunning = processorHealth.isProcessing;
        stats.processor.stats = this.emailProcessor.getStats();
      }

      if (this.startTime) {
        stats.uptime = Date.now() - this.startTime.getTime();
      }

    } catch (error) {
      logError(error as Error, { context: 'Getting health status' });
    }

    return stats;
  }

  /**
   * Get processing statistics
   */
  getStats(): any {
    if (!this.emailProcessor) {
      return {
        processor: null,
        connector: null
      };
    }

    return {
      processor: this.emailProcessor.getStats(),
      connector: this.emailConnector?.getStats() || null
    };
  }

  /**
   * Reset processing statistics
   */
  resetStats(): void {
    if (this.emailProcessor) {
      this.emailProcessor.resetStats();
    }
    
    if (this.emailConnector) {
      this.emailConnector.resetStats();
    }
    
    logInfo('Email integration service statistics reset');
  }

  /**
   * Process a single email manually (for testing)
   */
  async processEmailManually(emailMessage: any): Promise<any> {
    if (!this.emailProcessor) {
      throw new Error('Email processor not initialized');
    }

    return await this.emailProcessor.processEmailManually(emailMessage);
  }

  /**
   * Check if the service is running
   */
  isRunning(): boolean {
    return this.emailProcessor?.isRunning() || false;
  }

  /**
   * Check if the service is initialized
   */
  isServiceInitialized(): boolean {
    return this.isInitialized;
  }

  /**
   * Get uptime in milliseconds
   */
  getUptime(): number {
    if (!this.startTime) return 0;
    return Date.now() - this.startTime.getTime();
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    try {
      logInfo('Cleaning up email integration service');
      
      await this.stop();
      
      // Remove all listeners
      this.removeAllListeners();
      
      // Reset state
      this.emailConnector = null;
      this.emailProcessor = null;
      this.isInitialized = false;
      this.startTime = null;
      
      logInfo('Email integration service cleanup completed');

    } catch (error) {
      logError(error as Error, { context: 'Email integration service cleanup' });
      throw error;
    }
  }
}

// Export singleton instance
export const emailIntegrationService = new EmailIntegrationService();