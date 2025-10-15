import { MultiChannelNotificationService, NotificationRequest } from '../../services/MultiChannelNotificationService';
import { WebSocketService } from '../../services/WebSocketService';
import { NotificationService } from '../../services/NotificationService';

// Mock dependencies
jest.mock('../../services/NotificationService');
jest.mock('../../services/WebSocketService');
jest.mock('../../config/logger');

describe('MultiChannelNotificationService', () => {
  let multiChannelService: MultiChannelNotificationService;
  let mockWebSocketService: jest.Mocked<WebSocketService>;
  let mockNotificationService: jest.Mocked<NotificationService>;

  beforeEach(() => {
    mockWebSocketService = {
      isUserOnline: jest.fn(),
      sendMessageToUser: jest.fn(),
      getConnectedUsersCount: jest.fn(),
    } as any;

    mockNotificationService = {
      sendEmail: jest.fn(),
      getUserNotificationPreferences: jest.fn(),
      healthCheck: jest.fn(),
    } as any;

    multiChannelService = new MultiChannelNotificationService(mockWebSocketService);
    
    // Mock the internal notification service
    (multiChannelService as any).notificationService = mockNotificationService;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('sendNotification', () => {
    const mockRequest: NotificationRequest = {
      userId: 'user123',
      ticketId: 'ticket456',
      type: 'ticket_created',
      priority: 'medium',
      title: 'New Ticket Created',
      message: 'A new ticket has been created and assigned to you.',
    };

    it('should send notification through multiple channels', async () => {
      // Setup mocks
      mockWebSocketService.isUserOnline.mockReturnValue(true);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: 'user123@powergrid.com',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email123',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const result = await multiChannelService.sendNotification(mockRequest);

      expect(result.finalStatus).toBe('success');
      expect(result.attempts).toHaveLength(2); // WebSocket + Email
      expect(mockWebSocketService.sendMessageToUser).toHaveBeenCalledWith(
        'user123',
        'notification:received',
        expect.objectContaining({
          type: 'ticket_created',
          title: 'New Ticket Created',
          priority: 'medium',
        })
      );
      expect(mockNotificationService.sendEmail).toHaveBeenCalled();
    });

    it('should handle user offline for WebSocket', async () => {
      mockWebSocketService.isUserOnline.mockReturnValue(false);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: 'user123@powergrid.com',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email123',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const result = await multiChannelService.sendNotification(mockRequest);

      expect(result.finalStatus).toBe('success');
      expect(result.attempts).toHaveLength(1); // Only Email
      expect(mockWebSocketService.sendMessageToUser).not.toHaveBeenCalled();
    });

    it('should send SMS for high priority notifications', async () => {
      const highPriorityRequest: NotificationRequest = {
        ...mockRequest,
        priority: 'high',
      };

      mockWebSocketService.isUserOnline.mockReturnValue(false);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'both',
          enabled: true,
          email_address: 'user123@powergrid.com',
          phone_number: '+1234567890',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email123',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const result = await multiChannelService.sendNotification(highPriorityRequest);

      expect(result.attempts).toHaveLength(2); // Email + SMS
      expect(result.attempts.some(a => a.channel === 'sms')).toBe(true);
    });

    it('should handle partial success when some channels fail', async () => {
      mockWebSocketService.isUserOnline.mockReturnValue(true);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: 'user123@powergrid.com',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: false,
        error: 'SMTP server unavailable',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const result = await multiChannelService.sendNotification(mockRequest);

      expect(result.finalStatus).toBe('partial_success');
      expect(result.attempts).toHaveLength(2);
      expect(result.attempts.some(a => a.status === 'sent')).toBe(true); // WebSocket
      expect(result.attempts.some(a => a.status === 'failed')).toBe(true); // Email
    });

    it('should handle complete failure', async () => {
      mockWebSocketService.isUserOnline.mockReturnValue(false);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: 'user123@powergrid.com',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: false,
        error: 'SMTP server unavailable',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const result = await multiChannelService.sendNotification(mockRequest);

      expect(result.finalStatus).toBe('failed');
      expect(result.attempts.every(a => a.status === 'failed')).toBe(true);
    });
  });

  describe('retryFailedNotifications', () => {
    it('should retry failed notifications', async () => {
      // First, create a failed notification
      mockWebSocketService.isUserOnline.mockReturnValue(false);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: 'user123@powergrid.com',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValueOnce({
        success: false,
        error: 'Temporary failure',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const mockRequest: NotificationRequest = {
        userId: 'user123',
        type: 'ticket_created',
        priority: 'medium',
        title: 'Test',
        message: 'Test message',
      };

      await multiChannelService.sendNotification(mockRequest);

      // Now mock successful retry
      mockNotificationService.sendEmail.mockResolvedValueOnce({
        success: true,
        messageId: 'email123',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const retriedCount = await multiChannelService.retryFailedNotifications(1);

      expect(retriedCount).toBeGreaterThan(0);
    });
  });

  describe('getDeliveryStats', () => {
    it('should return delivery statistics', async () => {
      // Send a few notifications to generate stats
      mockWebSocketService.isUserOnline.mockReturnValue(true);
      mockNotificationService.getUserNotificationPreferences.mockResolvedValue([
        {
          preference_id: 'pref1',
          user_id: 'user123',
          notification_type: 'ticket_created',
          delivery_method: 'email',
          enabled: true,
          email_address: 'user123@powergrid.com',
          created_at: new Date(),
          updated_at: new Date(),
        }
      ]);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email123',
        recipient: 'user123@powergrid.com',
        timestamp: new Date(),
      });

      const mockRequest: NotificationRequest = {
        userId: 'user123',
        type: 'ticket_created',
        priority: 'medium',
        title: 'Test',
        message: 'Test message',
      };

      await multiChannelService.sendNotification(mockRequest);

      const stats = multiChannelService.getDeliveryStats();

      expect(stats.total).toBe(1);
      expect(stats.successful).toBe(1);
      expect(stats.byChannel).toHaveProperty('websocket');
      expect(stats.byChannel).toHaveProperty('email');
    });
  });

  describe('healthCheck', () => {
    it('should check health of all channels', async () => {
      mockNotificationService.healthCheck.mockResolvedValue(true);
      mockWebSocketService.getConnectedUsersCount.mockReturnValue(5);

      const health = await multiChannelService.healthCheck();

      expect(health.overall).toBe(true);
      expect(health.channels['email']?.healthy).toBe(true);
      expect(health.channels['websocket']?.healthy).toBe(true);
      expect(health.channels['sms']?.healthy).toBe(true);
    });

    it('should report unhealthy when services fail', async () => {
      mockNotificationService.healthCheck.mockRejectedValue(new Error('Email service down'));

      const health = await multiChannelService.healthCheck();

      expect(health.overall).toBe(false);
      expect(health.channels['email']?.healthy).toBe(false);
      expect(health.channels['email']?.error).toContain('Email service down');
    });
  });

  describe('cleanupOldDeliveryData', () => {
    it('should clean up old delivery tracking data', () => {
      const cleanedCount = multiChannelService.cleanupOldDeliveryData(1);
      expect(cleanedCount).toBeGreaterThanOrEqual(0);
    });
  });
});