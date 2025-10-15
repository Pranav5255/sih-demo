import { TicketService, TicketServiceError } from '../../services/TicketService';
import { ticketRepository } from '../../repositories';
import { withTransaction } from '../../database/connection';
import { Ticket, CreateTicketRequest, UpdateTicketRequest } from '../../types/database';

// Mock dependencies
jest.mock('../../repositories');
jest.mock('../../database/connection');

const mockTicketRepository = ticketRepository as jest.Mocked<typeof ticketRepository>;
const mockWithTransaction = withTransaction as jest.MockedFunction<typeof withTransaction>;

describe('TicketService', () => {
  let ticketService: TicketService;

  beforeEach(() => {
    ticketService = new TicketService();
    jest.clearAllMocks();
    
    // Mock withTransaction to execute callback immediately
    mockWithTransaction.mockImplementation(async (callback) => {
      return callback({} as any);
    });
  });

  describe('createTicket', () => {
    const validTicketData: CreateTicketRequest = {
      source: 'chatbot',
      user_id: 'user123',
      subject: 'Test ticket',
      description: 'Test description',
      category: 'Software Support',
      priority: 'medium',
    };

    const mockCreatedTicket: Ticket = {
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

    it('should create a ticket successfully', async () => {
      mockTicketRepository.createTicket.mockResolvedValue(mockCreatedTicket);

      const result = await ticketService.createTicket(validTicketData);

      expect(result).toEqual(mockCreatedTicket);
      expect(mockTicketRepository.createTicket).toHaveBeenCalledWith(
        expect.objectContaining(validTicketData),
        expect.any(Object)
      );
    });

    it('should throw error for invalid input data', async () => {
      const invalidData = {
        ...validTicketData,
        source: 'invalid_source' as any,
      };

      await expect(ticketService.createTicket(invalidData)).rejects.toThrow(
        TicketServiceError
      );
    });

    it('should throw error when repository fails', async () => {
      mockTicketRepository.createTicket.mockResolvedValue(null as any);

      await expect(ticketService.createTicket(validTicketData)).rejects.toThrow(
        new TicketServiceError('Failed to create ticket', 'TICKET_CREATION_FAILED', 500)
      );
    });

    it('should handle repository errors', async () => {
      mockTicketRepository.createTicket.mockRejectedValue(new Error('Database error'));

      await expect(ticketService.createTicket(validTicketData)).rejects.toThrow(
        TicketServiceError
      );
    });

    it('should validate required fields', async () => {
      const incompleteData = {
        source: 'chatbot',
        user_id: 'user123',
        // missing subject, description, category
      } as CreateTicketRequest;

      await expect(ticketService.createTicket(incompleteData)).rejects.toThrow(
        TicketServiceError
      );
    });
  });

  describe('getTicket', () => {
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

    it('should retrieve a ticket successfully', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);

      const result = await ticketService.getTicket('ticket-123');

      expect(result).toEqual(mockTicket);
      expect(mockTicketRepository.findById).toHaveBeenCalledWith('ticket-123');
    });

    it('should throw error for invalid ticket ID', async () => {
      await expect(ticketService.getTicket('')).rejects.toThrow(
        new TicketServiceError('Invalid ticket ID provided', 'INVALID_TICKET_ID', 400)
      );

      await expect(ticketService.getTicket(null as any)).rejects.toThrow(
        new TicketServiceError('Invalid ticket ID provided', 'INVALID_TICKET_ID', 400)
      );
    });

    it('should throw error when ticket not found', async () => {
      mockTicketRepository.findById.mockResolvedValue(null);

      await expect(ticketService.getTicket('nonexistent')).rejects.toThrow(
        new TicketServiceError('Ticket with ID nonexistent not found', 'TICKET_NOT_FOUND', 404)
      );
    });

    it('should handle repository errors', async () => {
      mockTicketRepository.findById.mockRejectedValue(new Error('Database error'));

      await expect(ticketService.getTicket('ticket-123')).rejects.toThrow(
        TicketServiceError
      );
    });
  });

  describe('updateTicket', () => {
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

    const updateData: UpdateTicketRequest = {
      subject: 'Updated subject',
      priority: 'high',
    };

    const updatedTicket: Ticket = {
      ...mockTicket,
      subject: 'Updated subject',
      priority: 'high',
    };

    it('should update a ticket successfully', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.update.mockResolvedValue(updatedTicket);

      const result = await ticketService.updateTicket('ticket-123', updateData);

      expect(result).toEqual(updatedTicket);
      expect(mockTicketRepository.findById).toHaveBeenCalledWith('ticket-123', expect.any(Object));
      expect(mockTicketRepository.update).toHaveBeenCalledWith(
        'ticket-123',
        updateData,
        expect.any(Object)
      );
    });

    it('should throw error for invalid ticket ID', async () => {
      await expect(ticketService.updateTicket('', updateData)).rejects.toThrow(
        new TicketServiceError('Invalid ticket ID provided', 'INVALID_TICKET_ID', 400)
      );
    });

    it('should throw error when ticket not found', async () => {
      mockTicketRepository.findById.mockResolvedValue(null);

      await expect(ticketService.updateTicket('nonexistent', updateData)).rejects.toThrow(
        new TicketServiceError('Ticket with ID nonexistent not found', 'TICKET_NOT_FOUND', 404)
      );
    });

    it('should throw error when update fails', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.update.mockResolvedValue(null);

      await expect(ticketService.updateTicket('ticket-123', updateData)).rejects.toThrow(
        new TicketServiceError('Failed to update ticket', 'TICKET_UPDATE_FAILED', 500)
      );
    });

    it('should validate update data', async () => {
      const invalidUpdateData = {
        status: 'invalid_status' as any,
      };

      await expect(ticketService.updateTicket('ticket-123', invalidUpdateData)).rejects.toThrow(
        TicketServiceError
      );
    });
  });

  describe('deleteTicket', () => {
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

    it('should delete a ticket successfully', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.delete.mockResolvedValue(true);

      const result = await ticketService.deleteTicket('ticket-123');

      expect(result).toBe(true);
      expect(mockTicketRepository.findById).toHaveBeenCalledWith('ticket-123', expect.any(Object));
      expect(mockTicketRepository.delete).toHaveBeenCalledWith('ticket-123', expect.any(Object));
    });

    it('should throw error for invalid ticket ID', async () => {
      await expect(ticketService.deleteTicket('')).rejects.toThrow(
        new TicketServiceError('Invalid ticket ID provided', 'INVALID_TICKET_ID', 400)
      );
    });

    it('should throw error when ticket not found', async () => {
      mockTicketRepository.findById.mockResolvedValue(null);

      await expect(ticketService.deleteTicket('nonexistent')).rejects.toThrow(
        new TicketServiceError('Ticket with ID nonexistent not found', 'TICKET_NOT_FOUND', 404)
      );
    });

    it('should throw error when deletion fails', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.delete.mockResolvedValue(false);

      await expect(ticketService.deleteTicket('ticket-123')).rejects.toThrow(
        new TicketServiceError('Failed to delete ticket', 'TICKET_DELETION_FAILED', 500)
      );
    });
  });

  describe('getUserTickets', () => {
    const mockTickets: Ticket[] = [
      {
        ticket_id: 'ticket-1',
        source: 'chatbot',
        user_id: 'user123',
        subject: 'Test ticket 1',
        description: 'Test description 1',
        status: 'open',
        priority: 'medium',
        category: 'Software Support',
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        ticket_id: 'ticket-2',
        source: 'email',
        user_id: 'user123',
        subject: 'Test ticket 2',
        description: 'Test description 2',
        status: 'assigned',
        priority: 'high',
        category: 'Hardware Issues',
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];

    const mockResult = {
      data: mockTickets,
      total: 2,
      limit: 20,
      offset: 0,
    };

    it('should retrieve user tickets successfully', async () => {
      mockTicketRepository.getUserTickets.mockResolvedValue(mockResult);

      const result = await ticketService.getUserTickets('user123');

      expect(result).toEqual(mockResult);
      expect(mockTicketRepository.getUserTickets).toHaveBeenCalledWith('user123', undefined);
    });

    it('should retrieve user tickets with filters', async () => {
      const filters = {
        status: 'open' as const,
        priority: 'high' as const,
        limit: 10,
        offset: 0,
      };

      mockTicketRepository.getUserTickets.mockResolvedValue(mockResult);

      const result = await ticketService.getUserTickets('user123', filters);

      expect(result).toEqual(mockResult);
      expect(mockTicketRepository.getUserTickets).toHaveBeenCalledWith('user123', filters);
    });

    it('should throw error for invalid user ID', async () => {
      await expect(ticketService.getUserTickets('')).rejects.toThrow(
        new TicketServiceError('Invalid user ID provided', 'INVALID_USER_ID', 400)
      );
    });

    it('should validate filters', async () => {
      const invalidFilters = {
        status: 'invalid_status' as any,
      };

      await expect(ticketService.getUserTickets('user123', invalidFilters)).rejects.toThrow(
        TicketServiceError
      );
    });
  });

  describe('updateTicketStatus', () => {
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

    const updatedTicket: Ticket = {
      ...mockTicket,
      status: 'assigned',
    };

    it('should update ticket status successfully', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.updateStatus.mockResolvedValue(updatedTicket);

      const result = await ticketService.updateTicketStatus('ticket-123', 'assigned');

      expect(result).toEqual(updatedTicket);
      expect(mockTicketRepository.updateStatus).toHaveBeenCalledWith(
        'ticket-123',
        'assigned',
        expect.any(Object)
      );
    });

    it('should throw error for invalid status', async () => {
      await expect(
        ticketService.updateTicketStatus('ticket-123', 'invalid_status' as any)
      ).rejects.toThrow(
        new TicketServiceError(
          'Invalid status. Must be one of: open, assigned, resolved, closed',
          'INVALID_STATUS',
          400
        )
      );
    });

    it('should throw error when ticket not found', async () => {
      mockTicketRepository.findById.mockResolvedValue(null);

      await expect(ticketService.updateTicketStatus('nonexistent', 'assigned')).rejects.toThrow(
        new TicketServiceError('Ticket with ID nonexistent not found', 'TICKET_NOT_FOUND', 404)
      );
    });
  });

  describe('assignTicket', () => {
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

    const assignedTicket: Ticket = {
      ...mockTicket,
      assigned_team: 'team-123',
      status: 'assigned',
    };

    it('should assign ticket to team successfully', async () => {
      mockTicketRepository.findById.mockResolvedValue(mockTicket);
      mockTicketRepository.assignToTeam.mockResolvedValue(assignedTicket);

      const result = await ticketService.assignTicket('ticket-123', 'team-123');

      expect(result).toEqual(assignedTicket);
      expect(mockTicketRepository.assignToTeam).toHaveBeenCalledWith(
        'ticket-123',
        'team-123',
        expect.any(Object)
      );
    });

    it('should throw error for invalid team ID', async () => {
      await expect(ticketService.assignTicket('ticket-123', '')).rejects.toThrow(
        new TicketServiceError('Invalid team ID provided', 'INVALID_TEAM_ID', 400)
      );
    });

    it('should throw error when ticket not found', async () => {
      mockTicketRepository.findById.mockResolvedValue(null);

      await expect(ticketService.assignTicket('nonexistent', 'team-123')).rejects.toThrow(
        new TicketServiceError('Ticket with ID nonexistent not found', 'TICKET_NOT_FOUND', 404)
      );
    });
  });

  describe('ticketExists', () => {
    it('should return true when ticket exists', async () => {
      mockTicketRepository.exists.mockResolvedValue(true);

      const result = await ticketService.ticketExists('ticket-123');

      expect(result).toBe(true);
      expect(mockTicketRepository.exists).toHaveBeenCalledWith('ticket-123');
    });

    it('should return false when ticket does not exist', async () => {
      mockTicketRepository.exists.mockResolvedValue(false);

      const result = await ticketService.ticketExists('nonexistent');

      expect(result).toBe(false);
    });

    it('should return false for invalid ticket ID', async () => {
      const result = await ticketService.ticketExists('');

      expect(result).toBe(false);
      expect(mockTicketRepository.exists).not.toHaveBeenCalled();
    });
  });

  describe('getTicketStats', () => {
    const mockStats = {
      total: 100,
      open: 30,
      assigned: 40,
      resolved: 20,
      closed: 10,
      byPriority: {
        low: 20,
        medium: 50,
        high: 25,
        critical: 5,
      },
    };

    it('should retrieve ticket statistics successfully', async () => {
      mockTicketRepository.getTicketStats.mockResolvedValue(mockStats);

      const result = await ticketService.getTicketStats();

      expect(result).toEqual(mockStats);
      expect(mockTicketRepository.getTicketStats).toHaveBeenCalled();
    });

    it('should handle repository errors', async () => {
      mockTicketRepository.getTicketStats.mockRejectedValue(new Error('Database error'));

      await expect(ticketService.getTicketStats()).rejects.toThrow(TicketServiceError);
    });
  });
});