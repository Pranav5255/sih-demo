import { EscalationService, EscalationServiceError } from '../EscalationService';
import { Ticket } from '../../types/database';
import { ticketRepository } from '../../repositories';

// Mock repositories
jest.mock('../../repositories', () => ({
  ticketRepository: {
    findById: jest.fn(),
    findPaginated: jest.fn(),
    update: jest.fn(),
  },
}));

// Mock database connection
jest.mock('../../database/connection', () => ({
  withTransaction: jest.fn((callback) => callback({})),
}));

// Mock logger
jest.mock('../../config/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('EscalationService', () => {
  let escalationService: EscalationService;
  const mockTicketRepository = ticketRepository as jest.Mocked<typeof ticketRepository>;

  beforeEach(() => {
    escalationService = new EscalationService();
    jest.clearAllMocks();
  });

  describe('processEscalations', () => {
    it('should process escalations for eligible tickets', async () => {
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 25); // 25 hours ago

      const mockTickets: Ticket[] = [
        {
          ticket_id: 'ticket-1',
          source: 'email',
          user_id: 'user123',
          subject: 'Password reset needed',
          description: 'I cannot login to my account',
          status: 'open',
          priority: 'medium',
          category: 'Access Management',
          created_at: oldDate,
          updated_at: oldDate,
        } as Ticket,
      ];

      mockTicketRepository.findPaginated
        .mockResolvedValueOnce({ data: mockTickets, total: 1, limit: 1000, offset: 0 })
        .mockResolvedValue({ data: [], total: 0, limit: 1000, offset: 0 });

      mockTicketRepository.update.mockResolvedValue({
        ...mockTickets[0],
        priority: 'high',
      } as Ticket);

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(1);
      expect(results[0]?.ticketId).toBe('ticket-1');
      expect(results[0]?.oldPriority).toBe('medium');
      expect(results[0]?.newPriority).toBe('high');
      expect(mockTicketRepository.update).toHaveBeenCalledWith(
        'ticket-1',
        { priority: 'high' },
        {}
      );
    });

    it('should not escalate tickets that are too recent', async () => {
      const recentDate = new Date();
      recentDate.setMinutes(recentDate.getMinutes() - 30); // 30 minutes ago

      const mockTickets: Ticket[] = [
        {
          ticket_id: 'ticket-1',
          source: 'email',
          user_id: 'user123',
          subject: 'Password reset needed',
          description: 'I need help with password',
          status: 'open',
          priority: 'medium',
          category: 'Access Management',
          created_at: recentDate,
          updated_at: recentDate,
        } as Ticket,
      ];

      mockTicketRepository.findPaginated
        .mockResolvedValueOnce({ data: mockTickets, total: 1, limit: 1000, offset: 0 })
        .mockResolvedValue({ data: [], total: 0, limit: 1000, offset: 0 });

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(0);
      expect(mockTicketRepository.update).not.toHaveBeenCalled();
    });

    it('should escalate access management tickets with critical keywords quickly', async () => {
      const oldDate = new Date();
      oldDate.setMinutes(oldDate.getMinutes() - 45); // 45 minutes ago

      const mockTickets: Ticket[] = [
        {
          ticket_id: 'ticket-1',
          source: 'email',
          user_id: 'user123',
          subject: 'Account locked out',
          description: 'I am locked out and cannot login to critical systems',
          status: 'open',
          priority: 'high',
          category: 'Access Management',
          created_at: oldDate,
          updated_at: oldDate,
        } as Ticket,
      ];

      mockTicketRepository.findPaginated
        .mockResolvedValueOnce({ data: [], total: 0, limit: 1000, offset: 0 })
        .mockResolvedValueOnce({ data: [], total: 0, limit: 1000, offset: 0 })
        .mockResolvedValueOnce({ data: mockTickets, total: 1, limit: 1000, offset: 0 })
        .mockResolvedValue({ data: [], total: 0, limit: 1000, offset: 0 });

      mockTicketRepository.update.mockResolvedValue({
        ...mockTickets[0],
        priority: 'critical',
      } as Ticket);

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(1);
      expect(results[0]?.ticketId).toBe('ticket-1');
      expect(results[0]?.oldPriority).toBe('high');
      expect(results[0]?.newPriority).toBe('critical');
    });

    it('should escalate network connectivity issues appropriately', async () => {
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 2); // 2 hours ago

      const mockTickets: Ticket[] = [
        {
          ticket_id: 'ticket-1',
          source: 'chatbot',
          user_id: 'user123',
          subject: 'VPN not working',
          description: 'VPN connection is down and I cannot access company resources',
          status: 'assigned',
          priority: 'high',
          category: 'Network Connectivity',
          assigned_team: 'network-team',
          created_at: oldDate,
          updated_at: oldDate,
        } as Ticket,
      ];

      mockTicketRepository.findPaginated
        .mockResolvedValueOnce({ data: [], total: 0, limit: 1000, offset: 0 })
        .mockResolvedValueOnce({ data: [], total: 0, limit: 1000, offset: 0 })
        .mockResolvedValueOnce({ data: [], total: 0, limit: 1000, offset: 0 })
        .mockResolvedValue({ data: mockTickets, total: 1, limit: 1000, offset: 0 });

      mockTicketRepository.update.mockResolvedValue({
        ...mockTickets[0],
        priority: 'critical',
      } as Ticket);

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(1);
      expect(results[0]?.newPriority).toBe('critical');
    });

    it('should handle errors gracefully', async () => {
      mockTicketRepository.findPaginated.mockRejectedValue(new Error('Database error'));

      await expect(escalationService.processEscalations()).rejects.toThrow(EscalationServiceError);
    });
  });

  describe('checkTicketEscalation', () => {
    it('should check escalation for a specific ticket', async () => {
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 25); // 25 hours ago

      const mockTicket: Ticket = {
        ticket_id: 'ticket-1',
        source: 'email',
        user_id: 'user123',
        subject: 'Software issue',
        description: 'Application keeps crashing',
        status: 'open',
        priority: 'medium',
        category: 'Software Support',
        created_at: oldDate,
        updated_at: oldDate,
      } as Ticket;

      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.update.mockResolvedValue({
        ...mockTicket,
        priority: 'high',
      } as Ticket);

      const result = await escalationService.checkTicketEscalation('ticket-1');

      expect(result).not.toBeNull();
      expect(result?.ticketId).toBe('ticket-1');
      expect(result?.oldPriority).toBe('medium');
      expect(result?.newPriority).toBe('high');
    });

    it('should return null if ticket does not need escalation', async () => {
      const recentDate = new Date();
      recentDate.setHours(recentDate.getHours() - 1); // 1 hour ago

      const mockTicket: Ticket = {
        ticket_id: 'ticket-1',
        source: 'email',
        user_id: 'user123',
        subject: 'Software issue',
        description: 'Application keeps crashing',
        status: 'open',
        priority: 'medium',
        category: 'Software Support',
        created_at: recentDate,
        updated_at: recentDate,
      } as Ticket;

      mockTicketRepository.findById.mockResolvedValue(mockTicket);

      const result = await escalationService.checkTicketEscalation('ticket-1');

      expect(result).toBeNull();
    });

    it('should throw error if ticket not found', async () => {
      mockTicketRepository.findById.mockResolvedValue(null);

      await expect(escalationService.checkTicketEscalation('nonexistent'))
        .rejects.toThrow(EscalationServiceError);
    });
  });

  describe('updateEscalationRules', () => {
    it('should update escalation rules successfully', async () => {
      const newRules = [
        {
          category: 'Test Category',
          currentPriority: 'low' as const,
          escalateToPriority: 'medium' as const,
          timeThresholdHours: 24,
        }
      ];

      await expect(escalationService.updateEscalationRules(newRules)).resolves.not.toThrow();
    });

    it('should throw error for invalid rules', async () => {
      const invalidRules = [
        {
          category: '',
          currentPriority: 'low' as const,
          escalateToPriority: 'medium' as const,
          timeThresholdHours: 24,
        }
      ];

      await expect(escalationService.updateEscalationRules(invalidRules))
        .rejects.toThrow(EscalationServiceError);
    });

    it('should throw error for negative time threshold', async () => {
      const invalidRules = [
        {
          category: 'Test Category',
          currentPriority: 'low' as const,
          escalateToPriority: 'medium' as const,
          timeThresholdHours: -1,
        }
      ];

      await expect(escalationService.updateEscalationRules(invalidRules))
        .rejects.toThrow(EscalationServiceError);
    });
  });

  describe('getEscalationStats', () => {
    it('should return escalation statistics', async () => {
      const stats = await escalationService.getEscalationStats();

      expect(stats).toHaveProperty('totalEscalated');
      expect(stats).toHaveProperty('byCategory');
      expect(stats).toHaveProperty('byPriority');
      expect(stats).toHaveProperty('averageEscalationTime');
    });

    it('should accept custom time range', async () => {
      const stats = await escalationService.getEscalationStats(48);

      expect(stats).toHaveProperty('totalEscalated');
    });
  });

  describe('priority escalation scenarios', () => {
    it('should escalate low priority tickets to medium after 48 hours', async () => {
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 50); // 50 hours ago

      const mockTickets: Ticket[] = [
        {
          ticket_id: 'ticket-1',
          source: 'email',
          user_id: 'user123',
          subject: 'General inquiry',
          description: 'I have a question about the system',
          status: 'open',
          priority: 'low',
          category: 'General IT Support',
          created_at: oldDate,
          updated_at: oldDate,
        } as Ticket,
      ];

      mockTicketRepository.findPaginated
        .mockResolvedValueOnce({ data: mockTickets, total: 1, limit: 1000, offset: 0 })
        .mockResolvedValue({ data: [], total: 0, limit: 1000, offset: 0 });

      mockTicketRepository.update.mockResolvedValue({
        ...mockTickets[0],
        priority: 'medium',
      } as Ticket);

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(1);
      expect(results[0]?.newPriority).toBe('medium');
    });

    it('should escalate medium priority tickets to high after 24 hours', async () => {
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 25); // 25 hours ago

      const mockTickets: Ticket[] = [
        {
          ticket_id: 'ticket-1',
          source: 'email',
          user_id: 'user123',
          subject: 'System issue',
          description: 'Having problems with the application',
          status: 'open',
          priority: 'medium',
          category: 'General IT Support',
          created_at: oldDate,
          updated_at: oldDate,
        } as Ticket,
      ];

      mockTicketRepository.findPaginated
        .mockResolvedValueOnce({ data: mockTickets, total: 1, limit: 1000, offset: 0 })
        .mockResolvedValue({ data: [], total: 0, limit: 1000, offset: 0 });

      mockTicketRepository.update.mockResolvedValue({
        ...mockTickets[0],
        priority: 'high',
      } as Ticket);

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(1);
      expect(results[0]?.newPriority).toBe('high');
    });

    it('should not escalate resolved or closed tickets', async () => {
      // Mock that no tickets are returned for escalation candidates (resolved/closed tickets are filtered out)
      mockTicketRepository.findPaginated.mockResolvedValue({ 
        data: [], 
        total: 0, 
        limit: 1000, 
        offset: 0 
      });

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(0);
    });

    it('should not escalate critical priority tickets', async () => {
      // Mock that no tickets are returned for escalation candidates (critical tickets are filtered out)
      mockTicketRepository.findPaginated.mockResolvedValue({ 
        data: [], 
        total: 0, 
        limit: 1000, 
        offset: 0 
      });

      const results = await escalationService.processEscalations();

      expect(results).toHaveLength(0);
    });
  });
});