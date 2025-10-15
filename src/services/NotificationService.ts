import nodemailer, { Transporter, SendMailOptions } from 'nodemailer';
import { config } from '../config/env';
import { logInfo, logError, logWarn } from '../config/logger';
import { EmailTemplateService } from './EmailTemplateService';
import { NotificationPreferenceService } from './NotificationPreferenceService';
import { NotificationDeliveryService } from './NotificationDeliveryService';
import { NotificationEmailRequest, EmailDeliveryResult, EmailTemplateVariables } from '../types/email';

export interface EmailNotification {
  to: string | string[];
  subject: string;
  body: string;
  html?: string;
  ticketId?: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
}

export interface NotificationResult {
  success: boolean;
  messageId?: string;
  error?: string;
  recipient: string;
  timestamp: Date;
}

export class NotificationServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'NotificationServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class NotificationService {
  private transporter!: Transporter;
  private isInitialized = false;
  private emailTemplateService: EmailTemplateService;
  private notificationPreferenceService: NotificationPreferenceService;
  private notificationDeliveryService: NotificationDeliveryService;

  constructor() {
    this.emailTemplateService = new EmailTemplateService();
    this.notificationPreferenceService = new NotificationPreferenceService();
    this.notificationDeliveryService = new NotificationDeliveryService();
    this.initializeTransporter();
  }

  private initializeTransporter(): void {
    try {
      this.transporter = nodemailer.createTransport({
        host: config.email.host,
        port: config.email.port,
        secure: config.email.secure, // true for 465, false for other ports
        auth: {
          user: config.email.user,
          pass: config.email.password,
        },
        // Additional options for better reliability
        pool: true, // Use connection pooling
        maxConnections: 5,
        maxMessages: 100,
        rateDelta: 1000, // 1 second
        rateLimit: 5, // 5 emails per second max
      });

      // Verify connection configuration
      this.verifyConnection();
      this.isInitialized = true;

      logInfo('Email notification service initialized', {
        host: config.email.host,
        port: config.email.port,
        secure: config.email.secure,
        user: config.email.user
      });

    } catch (error) {
      logError(error as Error, { context: 'Email transporter initialization' });
      throw new NotificationServiceError(
        'Failed to initialize email transporter',
        'TRANSPORTER_INIT_ERROR',
        500
      );
    }
  }

  private async verifyConnection(): Promise<void> {
    try {
      await this.transporter.verify();
      logInfo('Email transporter connection verified successfully');
    } catch (error) {
      logWarn('Email transporter verification failed', {
        error: (error as Error).message
      });
      // Don't throw error here - connection might work when actually sending
    }
  }

  /**
   * Send a single email notification
   */
  async sendEmail(notification: EmailNotification): Promise<NotificationResult> {
    if (!this.isInitialized) {
      throw new NotificationServiceError(
        'Notification service not initialized',
        'SERVICE_NOT_INITIALIZED',
        500
      );
    }

    const recipients = Array.isArray(notification.to) ? notification.to : [notification.to];
    const primaryRecipient = recipients[0] || 'unknown';

    try {
      logInfo('Sending email notification', {
        to: notification.to,
        subject: notification.subject,
        ticketId: notification.ticketId,
        priority: notification.priority
      });

      const mailOptions: SendMailOptions = {
        from: {
          name: 'POWERGRID IT Support',
          address: config.email.from
        },
        to: notification.to,
        subject: notification.subject,
        text: notification.body,
        html: notification.html || this.generateHtmlFromText(notification.body),
        // Add headers for better email handling
        headers: {
          'X-Priority': this.getPriorityHeader(notification.priority),
          'X-Ticket-ID': notification.ticketId || '',
          'X-Mailer': 'POWERGRID Unified Ticketing System'
        }
      };

      const info = await this.transporter.sendMail(mailOptions);

      logInfo('Email sent successfully', {
        messageId: info.messageId,
        to: notification.to,
        subject: notification.subject,
        ticketId: notification.ticketId
      });

      return {
        success: true,
        messageId: info.messageId,
        recipient: primaryRecipient,
        timestamp: new Date()
      };

    } catch (error) {
      logError(error as Error, {
        context: 'Email sending failed',
        to: notification.to,
        subject: notification.subject,
        ticketId: notification.ticketId
      });

      return {
        success: false,
        error: (error as Error).message,
        recipient: primaryRecipient,
        timestamp: new Date()
      };
    }
  }

  /**
   * Send multiple email notifications
   */
  async sendBulkEmails(notifications: EmailNotification[]): Promise<NotificationResult[]> {
    logInfo('Sending bulk email notifications', { count: notifications.length });

    const results: NotificationResult[] = [];

    for (const notification of notifications) {
      try {
        const result = await this.sendEmail(notification);
        results.push(result);
        
        // Small delay between emails to avoid overwhelming the server
        await this.delay(100);
      } catch (error) {
        logError(error as Error, {
          context: 'Bulk email sending error',
          to: notification.to
        });

        const recipients = Array.isArray(notification.to) ? notification.to : [notification.to];
        results.push({
          success: false,
          error: (error as Error).message,
          recipient: recipients[0] || 'unknown',
          timestamp: new Date()
        });
      }
    }

    const successCount = results.filter(r => r.success).length;
    logInfo('Bulk email sending completed', {
      total: notifications.length,
      successful: successCount,
      failed: notifications.length - successCount
    });

    return results;
  }

  /**
   * Send ticket creation notification
   */
  async sendTicketCreatedNotification(
    ticketId: string,
    userEmail: string,
    subject: string,
    category: string,
    priority: string
  ): Promise<NotificationResult> {
    const emailSubject = `Ticket Created: ${subject} - #${ticketId}`;
    
    const emailBody = `
Dear User,

Your IT support ticket has been successfully created and assigned to our support team.

Ticket Details:
- Ticket ID: ${ticketId}
- Subject: ${subject}
- Category: ${category}
- Priority: ${priority}
- Status: Open
- Created: ${new Date().toLocaleString()}

Our support team will review your request and respond as soon as possible. You will receive email updates as your ticket progresses.

If you need to provide additional information, please reply to this email with your ticket ID (${ticketId}) in the subject line.

Best regards,
POWERGRID IT Support Team
    `.trim();

    return await this.sendEmail({
      to: userEmail,
      subject: emailSubject,
      body: emailBody,
      ticketId,
      priority: priority as 'low' | 'medium' | 'high' | 'critical'
    });
  }

  /**
   * Send ticket status update notification
   */
  async sendTicketStatusUpdateNotification(
    ticketId: string,
    userEmail: string,
    subject: string,
    oldStatus: string,
    newStatus: string,
    notes?: string
  ): Promise<NotificationResult> {
    const emailSubject = `Ticket Update: ${subject} - #${ticketId}`;
    
    let emailBody = `
Dear User,

Your IT support ticket has been updated.

Ticket Details:
- Ticket ID: ${ticketId}
- Subject: ${subject}
- Status: ${oldStatus} → ${newStatus}
- Updated: ${new Date().toLocaleString()}
    `;

    if (notes) {
      emailBody += `\n\nUpdate Notes:\n${notes}`;
    }

    emailBody += `

If you have any questions about this update, please reply to this email with your ticket ID (${ticketId}) in the subject line.

Best regards,
POWERGRID IT Support Team
    `.trim();

    return await this.sendEmail({
      to: userEmail,
      subject: emailSubject,
      body: emailBody,
      ticketId
    });
  }

  /**
   * Send team assignment notification
   */
  async sendTeamAssignmentNotification(
    ticketId: string,
    teamEmail: string,
    subject: string,
    category: string,
    priority: string,
    userEmail: string
  ): Promise<NotificationResult> {
    const emailSubject = `New Ticket Assignment: ${subject} - #${ticketId}`;
    
    const emailBody = `
Dear Support Team,

A new ticket has been assigned to your team.

Ticket Details:
- Ticket ID: ${ticketId}
- Subject: ${subject}
- Category: ${category}
- Priority: ${priority}
- User: ${userEmail}
- Assigned: ${new Date().toLocaleString()}

Please review and respond to this ticket according to your team's SLA requirements.

Access the ticket in the support dashboard for full details and to update status.

Best regards,
POWERGRID Unified Ticketing System
    `.trim();

    return await this.sendEmail({
      to: teamEmail,
      subject: emailSubject,
      body: emailBody,
      ticketId,
      priority: priority as 'low' | 'medium' | 'high' | 'critical'
    });
  }

  /**
   * Generate HTML version from plain text
   */
  private generateHtmlFromText(text: string): string {
    return text
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>')
      .replace(/^/, '<p>')
      .replace(/$/, '</p>')
      .replace(/<p><\/p>/g, '');
  }

  /**
   * Get email priority header value
   */
  private getPriorityHeader(priority?: string): string {
    switch (priority) {
      case 'critical':
        return '1 (Highest)';
      case 'high':
        return '2 (High)';
      case 'medium':
        return '3 (Normal)';
      case 'low':
        return '4 (Low)';
      default:
        return '3 (Normal)';
    }
  }

  /**
   * Utility function to add delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Health check for the notification service
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.transporter.verify();
      return true;
    } catch (error) {
      logError(error as Error, { context: 'Notification service health check' });
      return false;
    }
  }

  /**
   * Send notification using template
   */
  async sendTemplatedNotification(request: NotificationEmailRequest): Promise<EmailDeliveryResult[]> {
    if (!this.isInitialized) {
      throw new NotificationServiceError(
        'Notification service not initialized',
        'SERVICE_NOT_INITIALIZED',
        500
      );
    }

    try {
      logInfo('Sending templated notification', {
        templateId: request.templateId,
        to: request.to,
        ticketId: request.ticketId,
        notificationType: request.notificationType
      });

      // Render the email template
      const renderedTemplate = this.emailTemplateService.renderTemplate(request.templateId, request.variables);
      if (!renderedTemplate) {
        throw new NotificationServiceError(
          `Failed to render template: ${request.templateId}`,
          'TEMPLATE_RENDER_ERROR',
          400
        );
      }

      // Prepare recipients
      const recipients = Array.isArray(request.to) ? request.to : [request.to];
      const results: EmailDeliveryResult[] = [];

      // Send to each recipient
      for (const recipient of recipients) {
        try {
          // Create delivery log entry
          const deliveryLog = await this.notificationDeliveryService.createDeliveryLog({
            ticket_id: request.ticketId,
            user_id: recipient, // Assuming recipient is user ID, adjust if needed
            notification_type: request.notificationType,
            delivery_method: 'email',
            recipient: recipient,
            status: 'pending'
          });

          // Send the email
          const mailOptions: SendMailOptions = {
            from: {
              name: 'POWERGRID IT Support',
              address: config.email.from
            },
            to: recipient,
            subject: renderedTemplate.subject,
            text: renderedTemplate.textBody,
            html: renderedTemplate.htmlBody,
            headers: {
              'X-Priority': this.getPriorityHeader(request.priority),
              'X-Ticket-ID': request.ticketId || '',
              'X-Notification-Type': request.notificationType,
              'X-Delivery-ID': deliveryLog.delivery_id,
              'X-Mailer': 'POWERGRID Unified Ticketing System'
            }
          };

          const info = await this.transporter.sendMail(mailOptions);

          // Update delivery log with success
          await this.notificationDeliveryService.updateDeliveryLog(deliveryLog.delivery_id, {
            status: 'sent',
            external_message_id: info.messageId,
            sent_at: new Date()
          });

          results.push({
            success: true,
            messageId: info.messageId,
            recipient: recipient,
            timestamp: new Date(),
            deliveryId: deliveryLog.delivery_id
          });

          logInfo('Templated email sent successfully', {
            messageId: info.messageId,
            recipient: recipient,
            templateId: request.templateId,
            deliveryId: deliveryLog.delivery_id
          });

        } catch (error) {
          logError(error as Error, {
            context: 'Failed to send templated email to recipient',
            recipient: recipient,
            templateId: request.templateId
          });

          results.push({
            success: false,
            error: (error as Error).message,
            recipient: recipient,
            timestamp: new Date(),
            deliveryId: ''
          });
        }

        // Small delay between emails
        await this.delay(100);
      }

      const successCount = results.filter(r => r.success).length;
      logInfo('Templated notification sending completed', {
        templateId: request.templateId,
        total: recipients.length,
        successful: successCount,
        failed: recipients.length - successCount
      });

      return results;

    } catch (error) {
      logError(error as Error, {
        context: 'Failed to send templated notification',
        templateId: request.templateId,
        notificationType: request.notificationType
      });

      throw error;
    }
  }

  /**
   * Send notification to users based on their preferences
   */
  async sendNotificationWithPreferences(
    notificationType: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert',
    templateVariables: EmailTemplateVariables,
    userIds?: string[]
  ): Promise<EmailDeliveryResult[]> {
    try {
      logInfo('Sending notification with user preferences', {
        notificationType,
        userIds: userIds?.length || 'all users'
      });

      // Get users who should receive this notification
      const usersForNotification = await this.notificationPreferenceService.getUsersForNotification(
        notificationType,
        userIds
      );

      if (usersForNotification.length === 0) {
        logInfo('No users found for notification', { notificationType });
        return [];
      }

      const results: EmailDeliveryResult[] = [];

      // Group users by delivery method
      const emailUsers = usersForNotification.filter(user => 
        user.deliveryMethod === 'email' || user.deliveryMethod === 'both'
      );

      // Send email notifications
      if (emailUsers.length > 0) {
        const emailRecipients = emailUsers
          .map(user => user.emailAddress)
          .filter(email => email) as string[];

        if (emailRecipients.length > 0) {
          const emailRequest: NotificationEmailRequest = {
            to: emailRecipients,
            templateId: notificationType,
            variables: {
              ...templateVariables,
              supportUrl: `${config.app.isDevelopment ? 'http://localhost:3000' : 'https://support.powergrid.com'}/tickets`,
              companyName: 'POWERGRID'
            },
            ticketId: templateVariables.ticketId,
            priority: templateVariables.ticketPriority as 'low' | 'medium' | 'high' | 'critical',
            notificationType
          };

          const emailResults = await this.sendTemplatedNotification(emailRequest);
          results.push(...emailResults);
        }
      }

      // TODO: Add SMS notification support here
      const smsUsers = usersForNotification.filter(user => 
        user.deliveryMethod === 'sms' || user.deliveryMethod === 'both'
      );

      if (smsUsers.length > 0) {
        logInfo('SMS notifications not yet implemented', {
          smsUserCount: smsUsers.length
        });
        // SMS implementation would go here
      }

      logInfo('Notification with preferences completed', {
        notificationType,
        totalResults: results.length,
        successfulEmails: results.filter(r => r.success).length
      });

      return results;

    } catch (error) {
      logError(error as Error, {
        context: 'Failed to send notification with preferences',
        notificationType
      });

      throw new NotificationServiceError(
        'Failed to send notification with preferences',
        'SEND_NOTIFICATION_WITH_PREFERENCES_ERROR',
        500
      );
    }
  }

  /**
   * Send ticket created notification with preferences
   */
  async sendTicketCreatedNotificationWithPreferences(
    ticketId: string,
    userId: string,
    subject: string,
    description: string,
    category: string,
    priority: string,
    createdAt: Date
  ): Promise<EmailDeliveryResult[]> {
    const templateVariables: EmailTemplateVariables = {
      ticketId,
      ticketSubject: subject,
      ticketDescription: description,
      ticketCategory: category,
      ticketPriority: priority,
      userEmail: userId, // Assuming userId is email for now
      createdAt: createdAt.toLocaleString()
    };

    return await this.sendNotificationWithPreferences('ticket_created', templateVariables, [userId]);
  }

  /**
   * Send ticket updated notification with preferences
   */
  async sendTicketUpdatedNotificationWithPreferences(
    ticketId: string,
    userId: string,
    subject: string,
    oldStatus: string,
    newStatus: string,
    updateNotes?: string,
    updatedAt?: Date
  ): Promise<EmailDeliveryResult[]> {
    const templateVariables: EmailTemplateVariables = {
      ticketId,
      ticketSubject: subject,
      oldStatus,
      newStatus,
      updateNotes,
      updatedAt: (updatedAt || new Date()).toLocaleString()
    };

    return await this.sendNotificationWithPreferences('ticket_updated', templateVariables, [userId]);
  }

  /**
   * Send team assignment notification with preferences
   */
  async sendTeamAssignmentNotificationWithPreferences(
    ticketId: string,
    _teamId: string,
    subject: string,
    category: string,
    priority: string,
    userEmail: string,
    teamName: string,
    createdAt: Date
  ): Promise<EmailDeliveryResult[]> {
    const templateVariables: EmailTemplateVariables = {
      ticketId,
      ticketSubject: subject,
      ticketCategory: category,
      ticketPriority: priority,
      userEmail,
      teamName,
      createdAt: createdAt.toLocaleString()
    };

    // Get team members who should receive assignment notifications
    return await this.sendNotificationWithPreferences('ticket_assigned', templateVariables);
  }

  /**
   * Send high priority alert with preferences
   */
  async sendHighPriorityAlertWithPreferences(
    ticketId: string,
    subject: string,
    priority: string,
    category: string,
    userEmail: string,
    teamName: string,
    createdAt: Date
  ): Promise<EmailDeliveryResult[]> {
    const templateVariables: EmailTemplateVariables = {
      ticketId,
      ticketSubject: subject,
      ticketPriority: priority,
      ticketCategory: category,
      userEmail,
      teamName,
      createdAt: createdAt.toLocaleString()
    };

    return await this.sendNotificationWithPreferences('high_priority_alert', templateVariables);
  }

  /**
   * Retry failed notifications
   */
  async retryFailedNotifications(maxRetryCount: number = 3): Promise<number> {
    try {
      logInfo('Starting retry of failed notifications', { maxRetryCount });

      const failedLogs = await this.notificationDeliveryService.getFailedDeliveryLogs(maxRetryCount);
      
      if (failedLogs.length === 0) {
        logInfo('No failed notifications to retry');
        return 0;
      }

      let retriedCount = 0;

      for (const failedLog of failedLogs) {
        try {
          // Increment retry count
          await this.notificationDeliveryService.incrementRetryCount(failedLog.delivery_id);

          // Attempt to resend based on the original notification
          if (failedLog.delivery_method === 'email') {
            // For email retries, we would need to reconstruct the original email
            // This is a simplified retry - in production, you might want to store
            // the original email content or template data
            
            const basicEmail: EmailNotification = {
              to: failedLog.recipient,
              subject: `Retry: Notification for Ticket ${failedLog.ticket_id}`,
              body: 'This is a retry of a previously failed notification.',
              ticketId: failedLog.ticket_id,
              priority: 'medium'
            };

            const result = await this.sendEmail(basicEmail);
            
            if (result.success) {
              await this.notificationDeliveryService.updateDeliveryLog(failedLog.delivery_id, {
                status: 'sent',
                external_message_id: result.messageId,
                sent_at: new Date()
              });
              retriedCount++;
            } else {
              await this.notificationDeliveryService.updateDeliveryLog(failedLog.delivery_id, {
                status: 'failed',
                error_message: result.error,
                failed_at: new Date()
              });
            }
          }

          // Small delay between retries
          await this.delay(500);

        } catch (error) {
          logError(error as Error, {
            context: 'Failed to retry notification',
            deliveryId: failedLog.delivery_id
          });

          await this.notificationDeliveryService.updateDeliveryLog(failedLog.delivery_id, {
            status: 'failed',
            error_message: (error as Error).message,
            failed_at: new Date()
          });
        }
      }

      logInfo('Completed retry of failed notifications', {
        totalFailed: failedLogs.length,
        retriedSuccessfully: retriedCount
      });

      return retriedCount;

    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retry failed notifications'
      });

      throw new NotificationServiceError(
        'Failed to retry failed notifications',
        'RETRY_FAILED_NOTIFICATIONS_ERROR',
        500
      );
    }
  }

  /**
   * Get notification delivery statistics
   */
  async getDeliveryStatistics(
    startDate?: Date,
    endDate?: Date,
    notificationType?: string
  ) {
    return await this.notificationDeliveryService.getDeliveryStats(startDate, endDate, notificationType);
  }

  /**
   * Initialize default notification preferences for a user
   */
  async initializeUserNotificationPreferences(userId: string, userEmail: string) {
    return await this.notificationPreferenceService.initializeDefaultPreferences(userId, userEmail);
  }

  /**
   * Get user notification preferences
   */
  async getUserNotificationPreferences(userId: string) {
    return await this.notificationPreferenceService.getUserPreferences(userId);
  }

  /**
   * Update user notification preference
   */
  async updateUserNotificationPreference(
    userId: string,
    notificationType: string,
    updates: any
  ) {
    return await this.notificationPreferenceService.updatePreference(userId, notificationType, updates);
  }

  /**
   * Close the transporter connection
   */
  async close(): Promise<void> {
    if (this.transporter) {
      this.transporter.close();
      logInfo('Email transporter connection closed');
    }
  }
}