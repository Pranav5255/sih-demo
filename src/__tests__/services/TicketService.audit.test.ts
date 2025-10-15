import { TicketService, TicketServiceError } from '../../services/TicketService';
import { ticketRepository } from '../../repositories';
import { withTransaction } from '../../database/connection';
import { AuditService } from '../../services/AuditService';
import { Ticket, CreateTicketRequest, UpdateTicketRequest } from '../../types/database';

// Mock dependencies
jest.mock('../../repositories');
jest.mock('../../database/connection');
jest.mock('../../services/AuditService');

const mockTicketRepository = ticketRepository as jest.Mocked<typeof ticketRepository>;
const mockWithTransaction = withTransaction as jest.MockedFunction<typeof withTransaction>;
const MockAuditService = AuditService as jest.MockedClass<typeof AuditService>;

describe('TicketService - Audit Integration', () => {
  let ticketService: TicketService;
  let mockAuditService: jest.Mocked<AuditService>;

  beforeEach(() => {
    ticketService = new TicketService();
    mockAuditService = new MockAuditService() as jest.Mocked<AuditService>;
    (ticketService as any).auditService = mockAuditService;
    
    jest.clearAllMocks();
    
    // Mock withTransaction to execute callback immediately
    mockWithTransaction.mockImplementation(async (callback) => {
      return callback({} as any);
    });
  });

  const mockTicket: Ticket = {
    ticket_id: 'ticket-123',
    source: 'chatbot',
    user_id: 'user123',
    subject: 'Test ticket',
    description: 'Test description',
    status: 'open',
    priority: 'medium',
    category: 'Software Support',
    created_at: new Date(),
    updated_at: new Date(),
  };

  describe('createTicket with audit logging', () => {
    const validTicketData: CreateTicketRequest = {
      source: 'chatbot',
      user_id: 'user123',
      subject: 'Test ticket',
      description: 'Test description',
      category: 'Software Support',
      priority: 'medium',
    };

    it('should create ticket and log audit entry when userId provided', async () => {
      mockTicketRepository.createTicket.mockResolvedValue(mockTicket);
      mockAuditService.logTicketCreated.mockResolvedValue({} as any);

      const result = await ticketService.createTicket(validTicketData, 'admin123');

      expect(result).toEqual(mockTicket);
      expect(mockTicketRepository.createTicket).toHaveBeenCalledWith(
        expect.objectContaining(validTicketData),
        expect.any(Object)
      );
      expect(mockAuditService.logTicketCreated).toHaveBeenCalledWith(
        'ticket-123',
        'admin123',
        {
          source: 'chatbot',
          subject: 'Test ticket',
          description: 'Test description',
          priority: 'medium',
          category: 'Software Support',
          assigned_team: undefined,
        },
        expect.any(Object)
      );
    });

    it('should create ticket without audit logging when userId not provided', async () => {
      mockTicketRepository.createTicket.mockResolvedValue(mockTicket);

      const result = await ticketService.createTicket(validTicketData);

      expect(result).toEqual(mockTicket);
      expect(mockAuditService.logTicketCreated).not.toHaveBeenCalled();
    });

    it('should create ticket even if audit logging fails', async () => {
      mockTicketRepository.createTicket.mockResolvedValue(mockTicket);
      mockAuditService.logTicketCreated.mockRejectedValue(new Error('Audit error'));
      
      // Mock console.error to avoid noise in test output
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await ticketService.createTicket(validTicketData, 'admin123');

      expect(result).toEqual(mockTicket);
      expect(consoleSpy).toHaveBeenCalledWith('Failed to log ticket creation:', expect.any(Error));
      
      consoleSpy.mockRestore();
    });
  });

  describe('updateTicket with audit logging', () => {
    const updateData: UpdateTicketRequest = {
      subject: 'Updated subject',
      priority: 'high',
    };

    const updatedTicket: Ticket = {
      ...mockTicket,
      subject: 'Updated subject',
      priority: 'high',
    };

    it('should update ticket and log audit entry when userId provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.update.mockResolvedValue(updatedTicket);
      mockAuditService.logTicketUpdated.mockResolvedValue({} as any);

      const result = await ticketService.updateTicket('ticket-123', updateData, 'admin123');

      expect(result).toEqual(updatedTicket);
      expect(mockAuditService.logTicketUpdated).toHaveBeenCalledWith(
        'ticket-123',
        'admin123',
        {
          subject: 'Test ticket',
          priority: 'medium',
        },
        {
          subject: 'Updated subject',
          priority: 'high',
        },
        expect.any(Object)
      );
    });

    it('should update ticket without audit logging when userId not provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.update.mockResolvedValue(updatedTicket);

      const result = await ticketService.updateTicket('ticket-123', updateData);

      expect(result).toEqual(updatedTicket);
      expect(mockAuditService.logTicketUpdated).not.toHaveBeenCalled();
    });

    it('should update ticket even if audit logging fails', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.update.mockResolvedValue(updatedTicket);
      mockAuditService.logTicketUpdated.mockRejectedValue(new Error('Audit error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await ticketService.updateTicket('ticket-123', updateData, 'admin123');

      expect(result).toEqual(updatedTicket);
      expect(consoleSpy).toHaveBeenCalledWith('Failed to log ticket update:', expect.any(Error));
      
      consoleSpy.mockRestore();
    });
  });

  describe('deleteTicket with audit logging', () => {
    it('should delete ticket and log audit entry when userId provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.delete.mockResolvedValue(true);
      mockAuditService.logTicketDeleted.mockResolvedValue({} as any);

      const result = await ticketService.deleteTicket('ticket-123', 'admin123');

      expect(result).toBe(true);
      expect(mockAuditService.logTicketDeleted).toHaveBeenCalledWith(
        'ticket-123',
        'admin123',
        {
          source: 'chatbot',
          subject: 'Test ticket',
          description: 'Test description',
          status: 'open',
          priority: 'medium',
          category: 'Software Support',
          assigned_team: undefined,
        },
        expect.any(Object)
      );
    });

    it('should delete ticket without audit logging when userId not provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.delete.mockResolvedValue(true);

      const result = await ticketService.deleteTicket('ticket-123');

      expect(result).toBe(true);
      expect(mockAuditService.logTicketDeleted).not.toHaveBeenCalled();
    });

    it('should delete ticket even if audit logging fails', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.delete.mockResolvedValue(true);
      mockAuditService.logTicketDeleted.mockRejectedValue(new Error('Audit error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await ticketService.deleteTicket('ticket-123', 'admin123');

      expect(result).toBe(true);
      expect(consoleSpy).toHaveBeenCalledWith('Failed to log ticket deletion:', expect.any(Error));
      
      consoleSpy.mockRestore();
    });
  });

  describe('updateTicketStatus with audit logging', () => {
    const updatedTicket: Ticket = {
      ...mockTicket,
      status: 'assigned',
    };

    it('should update status and log audit entry when userId provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.updateStatus.mockResolvedValue(updatedTicket);
      mockAuditService.logTicketStatusChanged.mockResolvedValue({} as any);

      const result = await ticketService.updateTicketStatus('ticket-123', 'assigned', 'admin123');

      expect(result).toEqual(updatedTicket);
      expect(mockAuditService.logTicketStatusChanged).toHaveBeenCalledWith(
        'ticket-123',
        'admin123',
        'open',
        'assigned',
        expect.any(Object)
      );
    });

    it('should not log audit entry if status unchanged', async () => {
      const unchangedTicket: Ticket = { ...mockTicket, status: 'open' };
      
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.updateStatus.mockResolvedValue(unchangedTicket);

      const result = await ticketService.updateTicketStatus('ticket-123', 'open', 'admin123');

      expect(result).toEqual(unchangedTicket);
      expect(mockAuditService.logTicketStatusChanged).not.toHaveBeenCalled();
    });

    it('should update status without audit logging when userId not provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.updateStatus.mockResolvedValue(updatedTicket);

      const result = await ticketService.updateTicketStatus('ticket-123', 'assigned');

      expect(result).toEqual(updatedTicket);
      expect(mockAuditService.logTicketStatusChanged).not.toHaveBeenCalled();
    });

    it('should update status even if audit logging fails', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.updateStatus.mockResolvedValue(updatedTicket);
      mockAuditService.logTicketStatusChanged.mockRejectedValue(new Error('Audit error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await ticketService.updateTicketStatus('ticket-123', 'assigned', 'admin123');

      expect(result).toEqual(updatedTicket);
      expect(consoleSpy).toHaveBeenCalledWith('Failed to log status change:', expect.any(Error));
      
      consoleSpy.mockRestore();
    });
  });

  describe('assignTicket with audit logging', () => {
    const assignedTicket: Ticket = {
      ...mockTicket,
      assigned_team: 'new-team',
      status: 'assigned',
    };

    it('should assign ticket and log audit entry when userId provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.assignToTeam.mockResolvedValue(assignedTicket);
      mockAuditService.logTicketAssigned.mockResolvedValue({} as any);

      const result = await ticketService.assignTicket('ticket-123', 'new-team', 'admin123');

      expect(result).toEqual(assignedTicket);
      expect(mockAuditService.logTicketAssigned).toHaveBeenCalledWith(
        'ticket-123',
        'admin123',
        undefined,
        'new-team',
        expect.any(Object)
      );
    });

    it('should assign ticket without audit logging when userId not provided', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.assignToTeam.mockResolvedValue(assignedTicket);

      const result = await ticketService.assignTicket('ticket-123', 'new-team');

      expect(result).toEqual(assignedTicket);
      expect(mockAuditService.logTicketAssigned).not.toHaveBeenCalled();
    });

    it('should assign ticket even if audit logging fails', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.assignToTeam.mockResolvedValue(assignedTicket);
      mockAuditService.logTicketAssigned.mockRejectedValue(new Error('Audit error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await ticketService.assignTicket('ticket-123', 'new-team', 'admin123');

      expect(result).toEqual(assignedTicket);
      expect(consoleSpy).toHaveBeenCalledWith('Failed to log ticket assignment:', expect.any(Error));
      
      consoleSpy.mockRestore();
    });
  });

  describe('getTicketAuditTrail', () => {
    const mockAuditTrail = {
      data: [{
        audit_id: 'audit-123',
        ticket_id: 'ticket-123',
        user_id: 'user123',
        action: 'TICKET_CREATED',
        timestamp: new Date(),
      }],
      total: 1,
      limit: 10,
      offset: 0,
    };

    it('should get ticket audit trail successfully', async () => {
      mockAuditService.getTicketAuditTrail.mockResolvedValue(mockAuditTrail);

      const result = await ticketService.getTicketAuditTrail('ticket-123', 10, 0);

      expect(result).toEqual(mockAuditTrail);
      expect(mockAuditService.getTicketAuditTrail).toHaveBeenCalledWith('ticket-123', 10, 0);
    });

    it('should handle audit service errors', async () => {
      mockAuditService.getTicketAuditTrail.mockRejectedValue(new Error('Audit service error'));

      await expect(ticketService.getTicketAuditTrail('ticket-123')).rejects.toThrow(
        TicketServiceError
      );
    });
  });
});