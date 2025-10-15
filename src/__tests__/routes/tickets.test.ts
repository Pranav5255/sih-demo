import request from 'supertest';
import express from 'express';
import { Ticket, CreateTicketRequest, UpdateTicketRequest } from '../../types/database';
import { UserRole } from '../../types/auth';

// Mock the TicketService before importing the routes
const mockTicketService = {
  createTicket: jest.fn(),
  getTicket: jest.fn(),
  updateTicket: jest.fn(),
  deleteTicket: jest.fn(),
  getUserTickets: jest.fn(),
  updateTicketStatus: jest.fn(),
  assignTicket: jest.fn(),
  ticketExists: jest.fn(),
  searchTickets: jest.fn(),
  getTicketsWithFilters: jest.fn(),
  getTeamTickets: jest.fn(),
  findTicketByExternalId: jest.fn(),
  advancedSearch: jest.fn(),
  getTicketAuditTrail: jest.fn(),
  getTicketStats: jest.fn(),
};

jest.mock('../../services/TicketService', () => {
  return {
    TicketService: jest.fn().mockImplementation(() => mockTicketService)
  };
});

// Mock the logger
jest.mock('../../config/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

// Mock the validation middleware
jest.mock('../../validation/validator', () => ({
  validateRequest: () => (_req: any, _res: any, next: any) => next(),
}));

// Mock the auth middleware
jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    // Set a default authenticated user for tests
    req.user = {
      user_id: 'test-user-id',
      email: 'test@powergrid.com',
      role: UserRole.EMPLOYEE,
      team_id: 'test-team',
    };
    next();
  },
  AuthenticatedRequest: {},
}));

// Import routes after mocking
import ticketRoutes from '../../routes/tickets';

describe('Ticket Routes', () => {
  let app: express.Application;

  const mockTicket: Ticket = {
    ticket_id: 'test-ticket-id',
    source: 'chatbot',
    user_id: 'test-user-id',
    subject: 'Test Ticket',
    description: 'Test ticket description',
    status: 'open',
    priority: 'medium',
    category: 'Software Support',
    assigned_team: 'Application',
    created_at: new Date('2025-10-14T14:17:34.908Z'),
    updated_at: new Date('2025-10-14T14:17:34.908Z'),
  };

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/tickets', ticketRoutes);
    jest.clearAllMocks();
  });

  describe('POST /tickets', () => {
    const createTicketData: CreateTicketRequest = {
      source: 'chatbot',
      user_id: 'test-user-id',
      subject: 'Test Ticket',
      description: 'Test ticket description',
      priority: 'medium',
      category: 'Software Support',
    };

    it('should create a ticket successfully', async () => {
      mockTicketService.createTicket.mockResolvedValue(mockTicket);

      const response = await request(app)
        .post('/tickets')
        .send(createTicketData)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { 
          ticket: {
            ...mockTicket,
            created_at: mockTicket.created_at.toISOString(),
            updated_at: mockTicket.updated_at.toISOString(),
          }
        },
        message: 'Ticket created successfully',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        createTicketData,
        'test-user-id'
      );
    });

    it('should prevent regular users from creating tickets for other users', async () => {
      const otherUserTicketData = {
        ...createTicketData,
        user_id: 'other-user-id',
      };

      const response = await request(app)
        .post('/tickets')
        .send(otherUserTicketData)
        .expect(403);

      expect(response.body).toEqual({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Cannot create tickets for other users',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.createTicket).not.toHaveBeenCalled();
    });

    it('should handle ticket creation errors', async () => {
      const error = new Error('Database error');
      (error as any).statusCode = 500;
      (error as any).code = 'DB_ERROR';
      
      mockTicketService.createTicket.mockRejectedValue(error);

      const response = await request(app)
        .post('/tickets')
        .send(createTicketData)
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        error: 'DB_ERROR',
        message: 'Database error',
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /tickets/:id', () => {
    it('should retrieve a ticket successfully', async () => {
      mockTicketService.getTicket.mockResolvedValue(mockTicket);

      const response = await request(app)
        .get('/tickets/test-ticket-id')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          ticket: {
            ...mockTicket,
            created_at: mockTicket.created_at.toISOString(),
            updated_at: mockTicket.updated_at.toISOString(),
          }
        },
        message: 'Ticket retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.getTicket).toHaveBeenCalledWith('test-ticket-id');
    });

    it('should prevent access to other users tickets', async () => {
      const otherUserTicket = {
        ...mockTicket,
        user_id: 'other-user-id',
      };
      
      mockTicketService.getTicket.mockResolvedValue(otherUserTicket);

      const response = await request(app)
        .get('/tickets/test-ticket-id')
        .expect(403);

      expect(response.body).toEqual({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this ticket',
        timestamp: expect.any(String),
      });
    });

    it('should handle ticket not found', async () => {
      const error = new Error('Ticket not found');
      (error as any).statusCode = 404;
      (error as any).code = 'TICKET_NOT_FOUND';
      
      mockTicketService.getTicket.mockRejectedValue(error);

      const response = await request(app)
        .get('/tickets/non-existent-id')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: 'TICKET_NOT_FOUND',
        message: 'Ticket not found',
        timestamp: expect.any(String),
      });
    });
  });

  describe('PATCH /tickets/:id', () => {
    const updateData: UpdateTicketRequest = {
      subject: 'Updated Subject',
      priority: 'high',
    };

    it('should update a ticket successfully', async () => {
      const updatedTicket = { ...mockTicket, ...updateData };
      
      mockTicketService.getTicket.mockResolvedValue(mockTicket);
      mockTicketService.updateTicket.mockResolvedValue(updatedTicket);

      const response = await request(app)
        .patch('/tickets/test-ticket-id')
        .send(updateData)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          ticket: {
            ...updatedTicket,
            created_at: updatedTicket.created_at.toISOString(),
            updated_at: updatedTicket.updated_at.toISOString(),
          }
        },
        message: 'Ticket updated successfully',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.updateTicket).toHaveBeenCalledWith(
        'test-ticket-id',
        updateData,
        'test-user-id'
      );
    });

    it('should prevent updating other users tickets', async () => {
      const otherUserTicket = {
        ...mockTicket,
        user_id: 'other-user-id',
      };
      
      mockTicketService.getTicket.mockResolvedValue(otherUserTicket);

      const response = await request(app)
        .patch('/tickets/test-ticket-id')
        .send(updateData)
        .expect(403);

      expect(response.body).toEqual({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to update this ticket',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.updateTicket).not.toHaveBeenCalled();
    });
  });

  describe('GET /tickets/user/:userId', () => {
    const mockUserTicketsResult = {
      data: [{
        ...mockTicket,
        created_at: mockTicket.created_at.toISOString(),
        updated_at: mockTicket.updated_at.toISOString(),
      }],
      total: 1,
      limit: 20,
      offset: 0,
    };

    it('should retrieve user tickets successfully', async () => {
      mockTicketService.getUserTickets.mockResolvedValue(mockUserTicketsResult);

      const response = await request(app)
        .get('/tickets/user/test-user-id')
        .query({ status: 'open', limit: 10 })
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockUserTicketsResult,
        message: 'User tickets retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.getUserTickets).toHaveBeenCalledWith(
        'test-user-id',
        expect.objectContaining({ status: 'open', limit: '10' })
      );
    });

    it('should prevent access to other users tickets', async () => {
      const response = await request(app)
        .get('/tickets/user/other-user-id')
        .expect(403);

      expect(response.body).toEqual({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to other user tickets',
        timestamp: expect.any(String),
      });

      expect(mockTicketService.getUserTickets).not.toHaveBeenCalled();
    });
  });
});