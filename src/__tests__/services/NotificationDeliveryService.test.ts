import { NotificationDeliveryService, NotificationDeliveryServiceError } from '../../services/NotificationDeliveryService';
import { db } from '../../database/connection';

// Mock database
jest.mock('../../database/connection', () => ({
  db: {
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    returning: jest.fn(),
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    count: jest.fn().mockReturnThis(),
    first: jest.fn(),
    andWhere: jest.fn().mockReturnThis(),
    whereBetween: jest.fn().mockReturnThis(),
  },
}));

const mockDb = db as jest.Mocked<typeof db>;

describe('NotificationDeliveryService', () => {
  let notificationDeliveryService: NotificationDeliveryService;

  beforeEach(() => {
    jest.clearAllMocks();
    notificationDeliveryService = new NotificationDeliveryService();
  });

  const mockDeliveryLog = {
    delivery_id: 'delivery-123',
    ticket_id: 'ticket-123',
    user_id: 'user-123',
    notification_type: 'ticket_created' as const,
    delivery_method: 'email' as const,
    recipient: 'user@powergrid.com',
    status: 'pending' as const,
    created_at: new Date(),
    sent_at: null,
    failed_at: null,
    external_message_id: null,
    error_message: null,
    retry_count: 0,
  };

  describe('createDeliveryLog', () => {
    it('should create delivery log successfully', async () => {
      const createRequest = {
        ticket_id: 'ticket-123',
        user_id: 'user-123',
        notification_type: 'ticket_created' as const,
        delivery_method: 'email' as const,
        recipient: 'user@powergrid.com',
        status: 'pending' as const,
      };

      mockDb.returning.mockResolvedValue([mockDeliveryLog]);

      const result = await notificationDeliveryService.createDeliveryLog(createRequest);

      expect(result).toEqual(mockDeliveryLog);
      expect(mockDb.insert).toHaveBeenCalledWith(expect.objectContaining(createRequest));
      expect(mockDb.into).toHaveBeenCalledWith('notification_delivery_logs');
    });

    it('should handle database errors', async () => {
      const createRequest = {
        ticket_id: 'ticket-123',
        user_id: 'user-123',
        notification_type: 'ticket_created' as const,
        delivery_method: 'email' as const,
        recipient: 'user@powergrid.com',
        status: 'pending' as const,
      };

      mockDb.returning.mockRejectedValue(new Error('Database error'));

      await expect(notificationDeliveryService.createDeliveryLog(createRequest))
        .rejects.toThrow(NotificationDeliveryServiceError);
    });
  });

  describe('updateDeliveryLog', () => {
    it('should update delivery log successfully', async () => {
      const updateRequest = {
        status: 'sent' as const,
        external_message_id: 'msg-456',
        sent_at: new Date(),
      };

      const updatedLog = { ...mockDeliveryLog, ...updateRequest };
      mockDb.returning.mockResolvedValue([updatedLog]);

      const result = await notificationDeliveryService.updateDeliveryLog('delivery-123', updateRequest);

      expect(result).toEqual(updatedLog);
      expect(mockDb.update).toHaveBeenCalledWith(expect.objectContaining(updateRequest));
      expect(mockDb.where).toHaveBeenCalledWith('delivery_id', 'delivery-123');
    });

    it('should throw error if delivery log not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      await expect(notificationDeliveryService.updateDeliveryLog('non-existent', { status: 'sent' }))
        .rejects.toThrow(NotificationDeliveryServiceError);
    });
  });

  describe('getDeliveryLog', () => {
    it('should get delivery log by id', async () => {
      mockDb.first.mockResolvedValue(mockDeliveryLog);

      const result = await notificationDeliveryService.getDeliveryLog('delivery-123');

      expect(result).toEqual(mockDeliveryLog);
      expect(mockDb.select).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalledWith('delivery_id', 'delivery-123');
    });

    it('should return null if delivery log not found', async () => {
      mockDb.first.mockResolvedValue(null);

      const result = await notificationDeliveryService.getDeliveryLog('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('getDeliveryLogsByTicket', () => {
    it('should get delivery logs for ticket', async () => {
      const deliveryLogs = [mockDeliveryLog];
      mockDb.orderBy.mockResolvedValue(deliveryLogs);

      const result = await notificationDeliveryService.getDeliveryLogsByTicket('ticket-123');

      expect(result).toEqual(deliveryLogs);
      expect(mockDb.where).toHaveBeenCalledWith('ticket_id', 'ticket-123');
      expect(mockDb.orderBy).toHaveBeenCalledWith('created_at', 'desc');
    });
  });

  describe('getDeliveryLogsByUser', () => {
    it('should get delivery logs for user with pagination', async () => {
      const deliveryLogs = [mockDeliveryLog];
      const countResult = [{ count: '5' }];

      mockDb.orderBy.mockResolvedValue(deliveryLogs);
      mockDb.first.mockResolvedValue({ count: '5' });

      const result = await notificationDeliveryService.getDeliveryLogsByUser('user-123', 1, 10);

      expect(result).toEqual({
        data: deliveryLogs,
        total: 5,
        page: 1,
        limit: 10,
      });
      expect(mockDb.where).toHaveBeenCalledWith('user_id', 'user-123');
      expect(mockDb.limit).toHaveBeenCalledWith(10);
      expect(mockDb.offset).toHaveBeenCalledWith(0);
    });
  });

  describe('getFailedDeliveries', () => {
    it('should get failed deliveries within time range', async () => {
      const failedDeliveries = [{ ...mockDeliveryLog, status: 'failed' }];
      mockDb.orderBy.mockResolvedValue(failedDeliveries);

      const result = await notificationDeliveryService.getFailedDeliveries(24);

      expect(result).toEqual(failedDeliveries);
      expect(mockDb.where).toHaveBeenCalledWith('status', 'failed');
      expect(mockDb.andWhere).toHaveBeenCalled();
    });
  });

  describe('getPendingDeliveries', () => {
    it('should get pending deliveries older than specified minutes', async () => {
      const pendingDeliveries = [mockDeliveryLog];
      mockDb.orderBy.mockResolvedValue(pendingDeliveries);

      const result = await notificationDeliveryService.getPendingDeliveries(30);

      expect(result).toEqual(pendingDeliveries);
      expect(mockDb.where).toHaveBeenCalledWith('status', 'pending');
      expect(mockDb.andWhere).toHaveBeenCalled();
    });
  });

  describe('getDeliveryStats', () => {
    it('should get delivery statistics', async () => {
      const mockStats = [
        { status: 'sent', count: '10' },
        { status: 'failed', count: '2' },
        { status: 'pending', count: '1' },
      ];

      mockDb.orderBy.mockResolvedValue(mockStats);

      const result = await notificationDeliveryService.getDeliveryStats(7);

      expect(result).toEqual({
        totalDeliveries: 13,
        sent: 10,
        failed: 2,
        pending: 1,
        successRate: 76.92,
      });
      expect(mockDb.whereBetween).toHaveBeenCalled();
    });
  });

  describe('markAsRetried', () => {
    it('should increment retry count', async () => {
      const updatedLog = { ...mockDeliveryLog, retry_count: 1 };
      mockDb.returning.mockResolvedValue([updatedLog]);

      const result = await notificationDeliveryService.markAsRetried('delivery-123');

      expect(result).toEqual(updatedLog);
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalledWith('delivery_id', 'delivery-123');
    });
  });

  describe('cleanupOldLogs', () => {
    it('should cleanup old delivery logs', async () => {
      mockDb.where.mockResolvedValue(5); // 5 rows deleted

      const result = await notificationDeliveryService.cleanupOldLogs(90);

      expect(result).toBe(5);
      expect(mockDb.where).toHaveBeenCalled();
    });
  });

  describe('getDeliveryHealth', () => {
    it('should get delivery health metrics', async () => {
      const mockHealthData = [
        { delivery_method: 'email', status: 'sent', count: '8' },
        { delivery_method: 'email', status: 'failed', count: '2' },
        { delivery_method: 'sms', status: 'sent', count: '5' },
        { delivery_method: 'sms', status: 'failed', count: '1' },
      ];

      mockDb.orderBy.mockResolvedValue(mockHealthData);

      const result = await notificationDeliveryService.getDeliveryHealth(24);

      expect(result).toEqual({
        overall: {
          totalDeliveries: 16,
          successRate: 81.25,
          failureRate: 18.75,
        },
        byMethod: {
          email: {
            totalDeliveries: 10,
            successRate: 80,
            failureRate: 20,
          },
          sms: {
            totalDeliveries: 6,
            successRate: 83.33,
            failureRate: 16.67,
          },
        },
      });
    });
  });
});