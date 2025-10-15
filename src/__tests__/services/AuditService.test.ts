import { AuditService, AuditServiceError } from '../../services/AuditService';
import { auditLogRepository } from '../../repositories';
import { AuditLog } from '../../types/database';

// Mock dependencies
jest.mock('../../repositories');

const mockAuditLogRepository = auditLogRepository as jest.Mocked<typeof auditLogRepository>;

describe('AuditService', () => {
  let auditService: AuditService;

  beforeEach(() => {
    auditService = new AuditService();
    jest.clearAllMocks();
  });

  const mockAuditLog: AuditLog = {
    audit_id: 'audit-123',
    ticket_id: 'ticket-123',
    user_id: 'user123',
    action: 'TICKET_CREATED',
    new_values: { subject: 'Test ticket', priority: 'medium' },
    notes: 'Ticket created',
    timestamp: new Date(),
  };

  describe('logTicketOperation', () => {
    it('should log ticket operation successfully', async () => {
      mockAuditLogRepository.logTicketAction.mockResolvedValue(mockAuditLog);

      const result = await auditService.logTicketOperation(
        'ticket-123',
        'user123',
        'TICKET_CREATED',
        undefined,
        { subject: 'Test ticket', priority: 'medium' },
        'Ticket created'
      );

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'TICKET_CREATED',
        undefined,
        { subject: 'Test ticket', priority: 'medium' },
        'Ticket created',
        undefined
      );
    });

    it('should throw error for invalid ticket ID', async () => {
      await expect(
        auditService.logTicketOperation('', 'user123', 'TICKET_CREATED')
      ).rejects.toThrow(
        new AuditServiceError('Invalid ticket ID provided', 'INVALID_TICKET_ID', 400)
      );
    });

    it('should throw error for invalid user ID', async () => {
      await expect(
        auditService.logTicketOperation('ticket-123', '', 'TICKET_CREATED')
      ).rejects.toThrow(
        new AuditServiceError('Invalid user ID provided', 'INVALID_USER_ID', 400)
      );
    });

    it('should throw error for invalid action', async () => {
      await expect(
        auditService.logTicketOperation('ticket-123', 'user123', '')
      ).rejects.toThrow(
        new AuditServiceError('Invalid action provided', 'INVALID_ACTION', 400)
      );
    });

    it('should handle repository errors', async () => {
      mockAuditLogRepository.logTicketAction.mockRejectedValue(new Error('Database error'));

      await expect(
        auditService.logTicketOperation('ticket-123', 'user123', 'TICKET_CREATED')
      ).rejects.toThrow(AuditServiceError);
    });
  });

  describe('getTicketAuditTrail', () => {
    it('should get ticket audit trail successfully', async () => {
      mockAuditLogRepository.getTicketAuditTrail.mockResolvedValue([mockAuditLog]);

      const result = await auditService.getTicketAuditTrail('ticket-123');

      expect(result).toEqual({
        data: [mockAuditLog],
        total: 1,
        limit: undefined,
        offset: undefined,
      });
      expect(mockAuditLogRepository.getTicketAuditTrail).toHaveBeenCalledWith('ticket-123', 50, 0);
    });

    it('should get ticket audit trail with pagination', async () => {
      mockAuditLogRepository.getTicketAuditTrail.mockResolvedValue([mockAuditLog]);

      const result = await auditService.getTicketAuditTrail('ticket-123', 10, 20);

      expect(result).toEqual({
        data: [mockAuditLog],
        total: 1,
        limit: 10,
        offset: 20,
      });
      expect(mockAuditLogRepository.getTicketAuditTrail).toHaveBeenCalledWith('ticket-123', 10, 20);
    });

    it('should throw error for invalid ticket ID', async () => {
      await expect(auditService.getTicketAuditTrail('')).rejects.toThrow(
        new AuditServiceError('Invalid ticket ID provided', 'INVALID_TICKET_ID', 400)
      );
    });

    it('should validate pagination parameters', async () => {
      await expect(auditService.getTicketAuditTrail('ticket-123', 0)).rejects.toThrow(
        new AuditServiceError('Limit must be between 1 and 100', 'INVALID_LIMIT', 400)
      );

      await expect(auditService.getTicketAuditTrail('ticket-123', 101)).rejects.toThrow(
        new AuditServiceError('Limit must be between 1 and 100', 'INVALID_LIMIT', 400)
      );

      await expect(auditService.getTicketAuditTrail('ticket-123', 10, -1)).rejects.toThrow(
        new AuditServiceError('Offset must be non-negative', 'INVALID_OFFSET', 400)
      );
    });
  });

  describe('getUserAuditLogs', () => {
    it('should get user audit logs successfully', async () => {
      mockAuditLogRepository.getUserAuditHistory.mockResolvedValue([mockAuditLog]);

      const result = await auditService.getUserAuditLogs('user123');

      expect(result).toEqual({
        data: [mockAuditLog],
        total: 1,
        limit: undefined,
        offset: undefined,
      });
      expect(mockAuditLogRepository.getUserAuditHistory).toHaveBeenCalledWith('user123', 50, 0);
    });

    it('should throw error for invalid user ID', async () => {
      await expect(auditService.getUserAuditLogs('')).rejects.toThrow(
        new AuditServiceError('Invalid user ID provided', 'INVALID_USER_ID', 400)
      );
    });
  });

  describe('getAuditStatistics', () => {
    const mockStats = {
      totalActions: 100,
      actionsByType: { TICKET_CREATED: 50, TICKET_UPDATED: 30, STATUS_CHANGED: 20 },
      actionsByUser: { user123: 60, user456: 40 },
    };

    it('should get audit statistics successfully', async () => {
      mockAuditLogRepository.getAuditStats.mockResolvedValue(mockStats);

      const result = await auditService.getAuditStatistics();

      expect(result).toEqual(mockStats);
      expect(mockAuditLogRepository.getAuditStats).toHaveBeenCalledWith(undefined, undefined);
    });

    it('should get audit statistics with date range', async () => {
      const startDate = new Date('2023-01-01');
      const endDate = new Date('2023-01-31');

      mockAuditLogRepository.getAuditStats.mockResolvedValue(mockStats);

      const result = await auditService.getAuditStatistics(startDate, endDate);

      expect(result).toEqual(mockStats);
      expect(mockAuditLogRepository.getAuditStats).toHaveBeenCalledWith(startDate, endDate);
    });

    it('should validate date range', async () => {
      const startDate = new Date('2023-01-31');
      const endDate = new Date('2023-01-01');

      await expect(auditService.getAuditStatistics(startDate, endDate)).rejects.toThrow(
        new AuditServiceError('Start date must be before end date', 'INVALID_DATE_RANGE', 400)
      );
    });
  });

  describe('searchAuditLogs', () => {
    it('should search audit logs successfully', async () => {
      mockAuditLogRepository.getAuditLogsByAction.mockResolvedValue([mockAuditLog]);

      const result = await auditService.searchAuditLogs('TICKET_CREATED');

      expect(result).toEqual({
        data: [mockAuditLog],
        total: 1,
        searchTerm: 'TICKET_CREATED',
      });
      expect(mockAuditLogRepository.getAuditLogsByAction).toHaveBeenCalledWith(
        'TICKET_CREATED',
        undefined,
        undefined
      );
    });

    it('should search audit logs with filters', async () => {
      const filters = {
        ticketId: 'ticket-123',
        userId: 'user123',
        action: 'TICKET_CREATED',
        startDate: new Date('2023-01-01'),
        endDate: new Date('2023-01-31'),
      };

      mockAuditLogRepository.getAuditLogsByAction.mockResolvedValue([mockAuditLog]);

      const result = await auditService.searchAuditLogs('TICKET_CREATED', filters, 10, 0);

      expect(result).toEqual({
        data: [mockAuditLog],
        total: 1,
        searchTerm: 'TICKET_CREATED',
      });
      expect(mockAuditLogRepository.getAuditLogsByAction).toHaveBeenCalledWith(
        'TICKET_CREATED',
        filters.startDate,
        filters.endDate
      );
    });

    it('should throw error for empty search term', async () => {
      await expect(auditService.searchAuditLogs('')).rejects.toThrow(
        new AuditServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        )
      );

      await expect(auditService.searchAuditLogs('   ')).rejects.toThrow(
        new AuditServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        )
      );
    });

    it('should validate date range in filters', async () => {
      const filters = {
        startDate: new Date('2023-01-31'),
        endDate: new Date('2023-01-01'),
      };

      await expect(auditService.searchAuditLogs('test', filters)).rejects.toThrow(
        new AuditServiceError('Start date must be before end date', 'INVALID_DATE_RANGE', 400)
      );
    });
  });

  describe('Helper methods', () => {
    beforeEach(() => {
      mockAuditLogRepository.logTicketAction.mockResolvedValue(mockAuditLog);
    });

    it('should log ticket created', async () => {
      const ticketData = { subject: 'Test ticket', priority: 'medium' };

      const result = await auditService.logTicketCreated('ticket-123', 'user123', ticketData);

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'TICKET_CREATED',
        undefined,
        ticketData,
        'Ticket created',
        undefined
      );
    });

    it('should log ticket updated', async () => {
      const oldValues = { subject: 'Old subject' };
      const newValues = { subject: 'New subject' };

      const result = await auditService.logTicketUpdated('ticket-123', 'user123', oldValues, newValues);

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'TICKET_UPDATED',
        oldValues,
        newValues,
        'Ticket updated',
        undefined
      );
    });

    it('should log ticket status changed', async () => {
      const result = await auditService.logTicketStatusChanged('ticket-123', 'user123', 'open', 'assigned');

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'STATUS_CHANGED',
        { status: 'open' },
        { status: 'assigned' },
        'Status changed from open to assigned',
        undefined
      );
    });

    it('should log ticket assigned', async () => {
      const result = await auditService.logTicketAssigned('ticket-123', 'user123', 'old-team', 'new-team');

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'TICKET_ASSIGNED',
        { assigned_team: 'old-team' },
        { assigned_team: 'new-team' },
        'Ticket assigned to team: new-team',
        undefined
      );
    });

    it('should log ticket assigned with undefined old team', async () => {
      const result = await auditService.logTicketAssigned('ticket-123', 'user123', undefined, 'new-team');

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'TICKET_ASSIGNED',
        { assigned_team: undefined },
        { assigned_team: 'new-team' },
        'Ticket assigned to team: new-team',
        undefined
      );
    });

    it('should log ticket deleted', async () => {
      const ticketData = { subject: 'Test ticket', status: 'open' };

      const result = await auditService.logTicketDeleted('ticket-123', 'user123', ticketData);

      expect(result).toEqual(mockAuditLog);
      expect(mockAuditLogRepository.logTicketAction).toHaveBeenCalledWith(
        'ticket-123',
        'user123',
        'TICKET_DELETED',
        ticketData,
        undefined,
        'Ticket deleted',
        undefined
      );
    });
  });
});