import { NotificationService } from './NotificationService';
import { WebSocketService } from './WebSocketService';
import { logInfo, logError, logWarn } from '../config/logger';
import { config } from '../config/env';

export interface NotificationChannel {
  type: 'email' | 'sms' | 'websocket';
  enabled: boolean;
  priority: number; // Lower number = higher priority
}

export interface NotificationRequest {
  userId: string;
  ticketId?: string;
  type: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert' | 'system_announcement';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  data?: any;
  channels?: NotificationChannel[];
}

export interface NotificationDeliveryAttempt {
  channel: 'email' | 'sms' | 'websocket';
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'retry';
  timestamp: Date;
  error?: string;
  messageId?: string;
  retryCount: number;
}

export interface NotificationDeliveryResult {
  notificationId: string;
  userId: string;
  attempts: NotificationDeliveryAttempt[];
  finalStatus: 'success' | 'partial_success' | 'failed';
  timestamp: Date;
}

export interface SMSProvider {
  sendSMS(to: string, message: string): Promise<{ success: boolean; messageId?: string; error?: string }>;
}

// Mock SMS provider for demonstration
class MockSMSProvider implements SMSProvider {
  async sendSMS(to: string, message: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    logInfo('Mock SMS sent', { to, message: message.substring(0, 50) + '...' });
    
    // Simulate random failures for testing
    if (Math.random() < 0.1) {
      return {
        success: false,
        error: 'SMS delivery failed - network error'
      };
    }
    
    return {
      success: true,
      messageId: `sms_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
  }
}

export class MultiChannelNotificationService {
  private notificationService: NotificationService;
  private webSocketService?: WebSocketService;
  private smsProvider: SMSProvider;
  private deliveryTracking: Map<string, NotificationDeliveryResult> = new Map();

  constructor(webSocketService?: WebSocketService) {
    this.notificationService = new NotificationService();
    this.webSocketService = webSocketService;
    this.smsProvider = new MockSMSProvider(); // In production, use real SMS provider
  }

  /**
   * Set WebSocket service for real-time notifications
   */
  setWebSocketService(webSocketService: WebSocketService): void {
    this.webSocketService = webSocketService;
  }

  /**
   * Send notification through multiple channels based on priority and user preferences
   */
  async sendNotification(request: NotificationRequest): Promise<NotificationDeliveryResult> {
    const notificationId = `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    logInfo('Sending multi-channel notification', {
      notificationId,
      userId: request.userId,
      type: request.type,
      priority: request.priority,
    });

    const result: NotificationDeliveryResult = {
      notificationId,
      userId: request.userId,
      attempts: [],
      finalStatus: 'failed',
      timestamp: new Date(),
    };

    try {
      // Get user notification preferences
      const userPreferences = await this.getUserNotificationPreferences(request.userId);
      
      // Determine channels to use based on priority and preferences
      const channels = this.determineChannels(request, userPreferences);
      
      // Send through each channel
      const deliveryPromises = channels.map(channel => 
        this.sendThroughChannel(request, channel, notificationId)
      );
      
      const attempts = await Promise.allSettled(deliveryPromises);
      
      // Process results
      attempts.forEach((attempt, index) => {
        if (attempt.status === 'fulfilled') {
          result.attempts.push(attempt.value);
        } else {
          result.attempts.push({
            channel: channels[index].type,
            status: 'failed',
            timestamp: new Date(),
            error: attempt.reason?.message || 'Unknown error',
            retryCount: 0,
          });
        }
      });

      // Determine final status
      const successfulAttempts = result.attempts.filter(a => a.status === 'sent' || a.status === 'delivered');
      const failedAttempts = result.attempts.filter(a => a.status === 'failed');
      
      if (successfulAttempts.length === result.attempts.length) {
        result.finalStatus = 'success';
      } else if (successfulAttempts.length > 0) {
        result.finalStatus = 'partial_success';
      } else {
        result.finalStatus = 'failed';
      }

      // Store delivery tracking
      this.deliveryTracking.set(notificationId, result);

      logInfo('Multi-channel notification completed', {
        notificationId,
        finalStatus: result.finalStatus,
        successfulChannels: successfulAttempts.length,
        totalChannels: result.attempts.length,
      });

      return result;

    } catch (error) {
      logError(error as Error, {
        context: 'sendNotification',
        notificationId,
        userId: request.userId,
      });

      result.finalStatus = 'failed';
      return result;
    }
  }

  /**
   * Send notification through a specific channel
   */
  private async sendThroughChannel(
    request: NotificationRequest, 
    channel: NotificationChannel, 
    notificationId: string
  ): Promise<NotificationDeliveryAttempt> {
    const attempt: NotificationDeliveryAttempt = {
      channel: channel.type,
      status: 'pending',
      timestamp: new Date(),
      retryCount: 0,
    };

    try {
      switch (channel.type) {
        case 'email':
          return await this.sendEmailNotification(request, attempt);
        
        case 'sms':
          return await this.sendSMSNotification(request, attempt);
        
        case 'websocket':
          return await this.sendWebSocketNotification(request, attempt);
        
        default:
          throw new Error(`Unsupported channel type: ${channel.type}`);
      }
    } catch (error) {
      attempt.status = 'failed';
      attempt.error = error instanceof Error ? error.message : 'Unknown error';
      
      logError(error as Error, {
        context: 'sendThroughChannel',
        channel: channel.type,
        notificationId,
        userId: request.userId,
      });

      return attempt;
    }
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(
    request: NotificationRequest, 
    attempt: NotificationDeliveryAttempt
  ): Promise<NotificationDeliveryAttempt> {
    try {
      // Get user email from preferences or user service
      const userPreferences = await this.getUserNotificationPreferences(request.userId);
      const userEmail = userPreferences?.email || `${request.userId}@powergrid.com`; // Fallback

      const emailResult = await this.notificationService.sendEmail({
        to: userEmail,
        subject: request.title,
        body: request.message,
        ticketId: request.ticketId,
        priority: request.priority,
      });

      attempt.status = emailResult.success ? 'sent' : 'failed';
      attempt.messageId = emailResult.messageId;
      attempt.error = emailResult.error;

      return attempt;
    } catch (error) {
      attempt.status = 'failed';
      attempt.error = error instanceof Error ? error.message : 'Email sending failed';
      return attempt;
    }
  }

  /**
   * Send SMS notification
   */
  private async sendSMSNotification(
    request: NotificationRequest, 
    attempt: NotificationDeliveryAttempt
  ): Promise<NotificationDeliveryAttempt> {
    try {
      // Get user phone number from preferences
      const userPreferences = await this.getUserNotificationPreferences(request.userId);
      const phoneNumber = userPreferences?.smsNumber;

      if (!phoneNumber) {
        attempt.status = 'failed';
        attempt.error = 'No phone number configured for user';
        return attempt;
      }

      // Format SMS message (keep it short)
      const smsMessage = `${request.title}: ${request.message.substring(0, 100)}${request.message.length > 100 ? '...' : ''}`;
      
      const smsResult = await this.smsProvider.sendSMS(phoneNumber, smsMessage);

      attempt.status = smsResult.success ? 'sent' : 'failed';
      attempt.messageId = smsResult.messageId;
      attempt.error = smsResult.error;

      return attempt;
    } catch (error) {
      attempt.status = 'failed';
      attempt.error = error instanceof Error ? error.message : 'SMS sending failed';
      return attempt;
    }
  }

  /**
   * Send WebSocket notification
   */
  private async sendWebSocketNotification(
    request: NotificationRequest, 
    attempt: NotificationDeliveryAttempt
  ): Promise<NotificationDeliveryAttempt> {
    try {
      if (!this.webSocketService) {
        attempt.status = 'failed';
        attempt.error = 'WebSocket service not available';
        return attempt;
      }

      // Check if user is online
      const isOnline = this.webSocketService.isUserOnline(request.userId);
      
      if (!isOnline) {
        attempt.status = 'failed';
        attempt.error = 'User not online';
        return attempt;
      }

      // Send real-time notification
      const notificationData = {
        id: `ws_${Date.now()}`,
        type: request.type,
        title: request.title,
        message: request.message,
        priority: request.priority,
        ticketId: request.ticketId,
        timestamp: new Date().toISOString(),
        data: request.data,
      };

      this.webSocketService.sendMessageToUser(
        request.userId, 
        'notification:received', 
        notificationData
      );

      attempt.status = 'sent';
      attempt.messageId = notificationData.id;

      return attempt;
    } catch (error) {
      attempt.status = 'failed';
      attempt.error = error instanceof Error ? error.message : 'WebSocket sending failed';
      return attempt;
    }
  }

  /**
   * Determine which channels to use based on priority and user preferences
   */
  private determineChannels(
    request: NotificationRequest, 
    userPreferences: any
  ): NotificationChannel[] {
    const channels: NotificationChannel[] = [];

    // Always try WebSocket for real-time notifications if user is online
    if (this.webSocketService?.isUserOnline(request.userId)) {
      channels.push({
        type: 'websocket',
        enabled: true,
        priority: 1, // Highest priority for real-time
      });
    }

    // Email notifications based on preferences and priority
    if (userPreferences?.emailEnabled !== false) {
      channels.push({
        type: 'email',
        enabled: true,
        priority: 2,
      });
    }

    // SMS for high/critical priority notifications
    if ((request.priority === 'high' || request.priority === 'critical') && 
        userPreferences?.smsEnabled === true && 
        userPreferences?.smsNumber) {
      channels.push({
        type: 'sms',
        enabled: true,
        priority: request.priority === 'critical' ? 1 : 3,
      });
    }

    // Sort by priority (lower number = higher priority)
    return channels.sort((a, b) => a.priority - b.priority);
  }

  /**
   * Retry failed notifications with exponential backoff
   */
  async retryFailedNotifications(maxRetries: number = 3): Promise<number> {
    let retriedCount = 0;

    for (const [notificationId, result] of this.deliveryTracking.entries()) {
      if (result.finalStatus === 'failed' || result.finalStatus === 'partial_success') {
        const failedAttempts = result.attempts.filter(a => 
          a.status === 'failed' && a.retryCount < maxRetries
        );

        for (const attempt of failedAttempts) {
          try {
            // Exponential backoff: 2^retryCount seconds
            const backoffMs = Math.pow(2, attempt.retryCount) * 1000;
            await new Promise(resolve => setTimeout(resolve, backoffMs));

            // Create a mock request for retry (in production, store original request)
            const retryRequest: NotificationRequest = {
              userId: result.userId,
              type: 'ticket_updated', // Default type for retry
              priority: 'medium',
              title: 'Retry Notification',
              message: 'This is a retry of a failed notification',
            };

            const channel: NotificationChannel = {
              type: attempt.channel,
              enabled: true,
              priority: 1,
            };

            const retryAttempt = await this.sendThroughChannel(
              retryRequest, 
              channel, 
              notificationId
            );

            retryAttempt.retryCount = attempt.retryCount + 1;

            // Update the original attempt
            attempt.status = retryAttempt.status;
            attempt.error = retryAttempt.error;
            attempt.messageId = retryAttempt.messageId;
            attempt.retryCount = retryAttempt.retryCount;

            if (retryAttempt.status === 'sent') {
              retriedCount++;
              logInfo('Notification retry successful', {
                notificationId,
                channel: attempt.channel,
                retryCount: attempt.retryCount,
              });
            }

          } catch (error) {
            attempt.retryCount++;
            logError(error as Error, {
              context: 'retryFailedNotifications',
              notificationId,
              channel: attempt.channel,
              retryCount: attempt.retryCount,
            });
          }
        }

        // Update final status after retries
        const successfulAttempts = result.attempts.filter(a => a.status === 'sent' || a.status === 'delivered');
        if (successfulAttempts.length === result.attempts.length) {
          result.finalStatus = 'success';
        } else if (successfulAttempts.length > 0) {
          result.finalStatus = 'partial_success';
        }
      }
    }

    logInfo('Notification retry process completed', { retriedCount });
    return retriedCount;
  }

  /**
   * Get notification delivery status
   */
  getDeliveryStatus(notificationId: string): NotificationDeliveryResult | undefined {
    return this.deliveryTracking.get(notificationId);
  }

  /**
   * Get delivery statistics
   */
  getDeliveryStats(): {
    total: number;
    successful: number;
    partialSuccess: number;
    failed: number;
    byChannel: Record<string, { sent: number; failed: number }>;
  } {
    const stats = {
      total: this.deliveryTracking.size,
      successful: 0,
      partialSuccess: 0,
      failed: 0,
      byChannel: {} as Record<string, { sent: number; failed: number }>,
    };

    for (const result of this.deliveryTracking.values()) {
      switch (result.finalStatus) {
        case 'success':
          stats.successful++;
          break;
        case 'partial_success':
          stats.partialSuccess++;
          break;
        case 'failed':
          stats.failed++;
          break;
      }

      // Channel statistics
      for (const attempt of result.attempts) {
        if (!stats.byChannel[attempt.channel]) {
          stats.byChannel[attempt.channel] = { sent: 0, failed: 0 };
        }

        if (attempt.status === 'sent' || attempt.status === 'delivered') {
          stats.byChannel[attempt.channel].sent++;
        } else {
          stats.byChannel[attempt.channel].failed++;
        }
      }
    }

    return stats;
  }

  /**
   * Clean up old delivery tracking data
   */
  cleanupOldDeliveryData(olderThanHours: number = 24): number {
    const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
    let cleanedCount = 0;

    for (const [notificationId, result] of this.deliveryTracking.entries()) {
      if (result.timestamp < cutoffTime) {
        this.deliveryTracking.delete(notificationId);
        cleanedCount++;
      }
    }

    logInfo('Cleaned up old delivery tracking data', { cleanedCount, olderThanHours });
    return cleanedCount;
  }

  /**
   * Get user notification preferences (delegated to existing service)
   */
  private async getUserNotificationPreferences(userId: string): Promise<{
    emailEnabled: boolean;
    smsEnabled: boolean;
    email: string;
    smsNumber?: string;
  }> {
    try {
      const preferences = await this.notificationService.getUserNotificationPreferences(userId);
      
      // Convert NotificationPreference[] to our expected format
      const emailPref = preferences.find(p => p.delivery_method === 'email' || p.delivery_method === 'both');
      const smsPref = preferences.find(p => p.delivery_method === 'sms' || p.delivery_method === 'both');
      
      return {
        emailEnabled: emailPref?.enabled || false,
        smsEnabled: smsPref?.enabled || false,
        email: emailPref?.email_address || `${userId}@powergrid.com`,
        smsNumber: smsPref?.phone_number,
      };
    } catch (error) {
      logWarn('Failed to get user notification preferences, using defaults', {
        userId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      
      // Return default preferences
      return {
        emailEnabled: true,
        smsEnabled: false,
        email: `${userId}@powergrid.com`,
        smsNumber: undefined,
      };
    }
  }

  /**
   * Health check for all notification channels
   */
  async healthCheck(): Promise<{
    overall: boolean;
    channels: Record<string, { healthy: boolean; error?: string }>;
  }> {
    const health = {
      overall: true,
      channels: {} as Record<string, { healthy: boolean; error?: string }>,
    };

    // Check email service
    try {
      const emailHealthy = await this.notificationService.healthCheck();
      health.channels.email = { healthy: emailHealthy };
    } catch (error) {
      health.channels.email = { 
        healthy: false, 
        error: error instanceof Error ? error.message : 'Email service error' 
      };
      health.overall = false;
    }

    // Check WebSocket service
    if (this.webSocketService) {
      try {
        const connectedUsers = this.webSocketService.getConnectedUsersCount();
        health.channels.websocket = { healthy: true };
        logInfo('WebSocket health check', { connectedUsers });
      } catch (error) {
        health.channels.websocket = { 
          healthy: false, 
          error: error instanceof Error ? error.message : 'WebSocket service error' 
        };
        health.overall = false;
      }
    } else {
      health.channels.websocket = { healthy: false, error: 'WebSocket service not configured' };
    }

    // Check SMS service (mock always healthy for demo)
    health.channels.sms = { healthy: true };

    return health;
  }
}