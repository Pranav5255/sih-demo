import request from 'supertest';
import express from 'express';
import { ConversationContext, ConversationMessage, IntentClassification, EntityExtraction, AIResponse } from '../../types/ai';
import { Ticket } from '../../types/database';
import { UserRole } from '../../types/auth';

// Mock services
const mockConversationService = {
  startConversation: jest.fn(),
  addMessage: jest.fn(),
  getConversation: jest.fn(),
  getConversationHistory: jest.fn(),
  getUserActiveConversations: jest.fn(),
  endConversation: jest.fn(),
  extendConversationTTL: jest.fn(),
};

const mockAIService = {
  classifyIntent: jest.fn(),
  extractEntities: jest.fn(),
  generateResponse: jest.fn(),
  shouldCreateTicket: jest.fn(),
  generateTicketFromConversation: jest.fn(),
};

const mockTicketService = {
  createTicket: jest.fn(),
};

jest.mock('../../services/ConversationService', () => ({
  ConversationService: jest.fn().mockImplementation(() => mockConversationService)
}));

jest.mock('../../services/AIService', () => ({
  AIService: jest.fn().mockImplementation(() => mockAIService)
}));

jest.mock('../../services/TicketService', () => ({
  TicketService: jest.fn().mockImplementation(() => mockTicketService)
}));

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
import chatRoutes from '../../routes/chat';

describe('Chat Routes', () => {
  let app: express.Application;

  const mockConversation: ConversationContext = {
    conversationId: 'test-conversation-id',
    userId: 'test-user-id',
    messages: [],
    extractedEntities: {
      entities: [],
      assetIds: [],
      errorCodes: [],
    },
    startedAt: new Date('2025-10-14T14:00:00.000Z'),
    lastActivity: new Date('2025-10-14T14:05:00.000Z'),
  };

  const mockMessage: ConversationMessage = {
    messageId: 'test-message-id',
    sender: 'user',
    messageText: 'I need help with my password',
    timestamp: new Date('2025-10-14T14:05:00.000Z'),
  };

  const mockIntentClassification: IntentClassification = {
    intent: 'password_reset',
    confidence: 0.95,
    category: 'Access Management',
    canSelfResolve: true,
  };

  const mockEntityExtraction: EntityExtraction = {
    entities: [
      { type: 'issue_type', value: 'password', confidence: 0.9 }
    ],
    assetIds: [],
    errorCodes: [],
  };

  const mockAIResponse: AIResponse = {
    message: 'I can help you reset your password. Please follow these steps...',
    intent: 'password_reset',
    confidence: 0.95,
    shouldCreateTicket: false,
    suggestedActions: ['Reset password via self-service portal'],
    followUpQuestions: [],
  };

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/chat', chatRoutes);
    jest.clearAllMocks();
  });

  describe('POST /chat', () => {
    const chatRequest = {
      message: 'I need help with my password',
    };

    it('should process a new chat message successfully', async () => {
      mockConversationService.startConversation.mockResolvedValue('test-conversation-id');
      mockConversationService.addMessage.mockResolvedValue(mockMessage);
      mockConversationService.getConversation.mockResolvedValue(mockConversation);
      mockAIService.classifyIntent.mockResolvedValue(mockIntentClassification);
      mockAIService.extractEntities.mockResolvedValue(mockEntityExtraction);
      mockAIService.generateResponse.mockResolvedValue(mockAIResponse);
      mockAIService.shouldCreateTicket.mockResolvedValue(false);

      const response = await request(app)
        .post('/chat')
        .send(chatRequest)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: {
          conversationId: 'test-conversation-id',
          message: mockAIResponse.message,
          intent: mockAIResponse.intent,
          confidence: mockAIResponse.confidence,
          suggestedActions: mockAIResponse.suggestedActions,
          followUpQuestions: mockAIResponse.followUpQuestions,
          ticketId: undefined,
          canSelfResolve: mockIntentClassification.canSelfResolve,
        },
        message: 'Message processed successfully',
        timestamp: expect.any(String),
      });

      expect(mockConversationService.startConversation).toHaveBeenCalledWith('test-user-id');
      expect(mockAIService.classifyIntent).toHaveBeenCalledWith(chatRequest.message);
      expect(mockAIService.extractEntities).toHaveBeenCalledWith(chatRequest.message);
    });

    it('should process a message with existing conversation ID', async () => {
      const chatRequestWithConversation = {
        ...chatRequest,
        conversationId: 'existing-conversation-id',
      };

      mockConversationService.addMessage.mockResolvedValue(mockMessage);
      mockConversationService.getConversation.mockResolvedValue({
        ...mockConversation,
        conversationId: 'existing-conversation-id',
      });
      mockAIService.classifyIntent.mockResolvedValue(mockIntentClassification);
      mockAIService.extractEntities.mockResolvedValue(mockEntityExtraction);
      mockAIService.generateResponse.mockResolvedValue(mockAIResponse);
      mockAIService.shouldCreateTicket.mockResolvedValue(false);

      const response = await request(app)
        .post('/chat')
        .send(chatRequestWithConversation)
        .expect(200);

      expect(response.body.data.conversationId).toBe('existing-conversation-id');
      expect(mockConversationService.startConversation).not.toHaveBeenCalled();
    });

    it('should create a ticket when AI determines it is needed', async () => {
      const mockTicket: Ticket = {
        ticket_id: 'test-ticket-id',
        source: 'chatbot',
        user_id: 'test-user-id',
        subject: 'Password Reset Request',
        description: 'User needs help with password reset',
        status: 'open',
        priority: 'medium',
        category: 'Access Management',
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockConversationService.startConversation.mockResolvedValue('test-conversation-id');
      mockConversationService.addMessage.mockResolvedValue(mockMessage);
      mockConversationService.getConversation.mockResolvedValue(mockConversation);
      mockAIService.classifyIntent.mockResolvedValue(mockIntentClassification);
      mockAIService.extractEntities.mockResolvedValue(mockEntityExtraction);
      mockAIService.generateResponse.mockResolvedValue({
        ...mockAIResponse,
        shouldCreateTicket: true,
      });
      mockAIService.shouldCreateTicket.mockResolvedValue(true);
      mockAIService.generateTicketFromConversation.mockResolvedValue({
        user_id: 'test-user-id',
        subject: 'Password Reset Request',
        description: 'User needs help with password reset',
        category: 'Access Management',
        priority: 'medium',
        source: 'chatbot',
      });
      mockTicketService.createTicket.mockResolvedValue(mockTicket);

      const response = await request(app)
        .post('/chat')
        .send(chatRequest)
        .expect(200);

      expect(response.body.data.ticketId).toBe('test-ticket-id');
      expect(mockTicketService.createTicket).toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      mockConversationService.startConversation.mockRejectedValue(new Error('Service unavailable'));

      const response = await request(app)
        .post('/chat')
        .send(chatRequest)
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        error: 'CHAT_PROCESSING_ERROR',
        message: 'Service unavailable',
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /chat/conversations/:conversationId/history', () => {
    it('should retrieve conversation history successfully', async () => {
      const mockHistory = [mockMessage];
      
      mockConversationService.getConversation.mockResolvedValue(mockConversation);
      mockConversationService.getConversationHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/chat/conversations/test-conversation-id/history')
        .query({ limit: 10 })
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: {
          conversationId: 'test-conversation-id',
          messages: [{
            ...mockMessage,
            timestamp: mockMessage.timestamp.toISOString(),
          }],
          totalMessages: mockConversation.messages.length,
          startedAt: mockConversation.startedAt.toISOString(),
          lastActivity: mockConversation.lastActivity.toISOString(),
        },
        message: 'Conversation history retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockConversationService.getConversationHistory).toHaveBeenCalledWith('test-conversation-id', 10);
    });

    it('should return 404 for non-existent conversation', async () => {
      mockConversationService.getConversation.mockResolvedValue(null);

      const response = await request(app)
        .get('/chat/conversations/non-existent-id/history')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found',
        timestamp: expect.any(String),
      });
    });

    it('should deny access to other users conversations', async () => {
      const otherUserConversation = {
        ...mockConversation,
        userId: 'other-user-id',
      };

      mockConversationService.getConversation.mockResolvedValue(otherUserConversation);

      const response = await request(app)
        .get('/chat/conversations/test-conversation-id/history')
        .expect(403);

      expect(response.body).toEqual({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this conversation',
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /chat/conversations', () => {
    it('should retrieve user active conversations', async () => {
      const mockActiveConversations = ['conv-1', 'conv-2'];


      mockConversationService.getUserActiveConversations.mockResolvedValue(mockActiveConversations);
      mockConversationService.getConversation
        .mockResolvedValueOnce({
          ...mockConversation,
          conversationId: 'conv-1',
          messages: new Array(5).fill(mockMessage),
          currentIntent: 'password_reset',
        })
        .mockResolvedValueOnce({
          ...mockConversation,
          conversationId: 'conv-2',
          startedAt: new Date('2025-10-14T13:00:00.000Z'),
          lastActivity: new Date('2025-10-14T13:10:00.000Z'),
          messages: [
            { ...mockMessage, messageText: 'VPN is not connecting' },
            mockMessage,
            mockMessage,
          ],
          currentIntent: 'vpn_issue',
        });

      const response = await request(app)
        .get('/chat/conversations')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.conversations).toHaveLength(2);
      expect(response.body.data.total).toBe(2);
    });

    it('should handle empty conversations list', async () => {
      mockConversationService.getUserActiveConversations.mockResolvedValue([]);

      const response = await request(app)
        .get('/chat/conversations')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: {
          conversations: [],
          total: 0,
        },
        message: 'Active conversations retrieved successfully',
        timestamp: expect.any(String),
      });
    });
  });

  describe('DELETE /chat/conversations/:conversationId', () => {
    it('should end conversation successfully', async () => {
      mockConversationService.getConversation.mockResolvedValue(mockConversation);
      mockConversationService.endConversation.mockResolvedValue(undefined);

      const response = await request(app)
        .delete('/chat/conversations/test-conversation-id')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        message: 'Conversation ended successfully',
        timestamp: expect.any(String),
      });

      expect(mockConversationService.endConversation).toHaveBeenCalledWith('test-conversation-id');
    });

    it('should return 404 for non-existent conversation', async () => {
      mockConversationService.getConversation.mockResolvedValue(null);

      const response = await request(app)
        .delete('/chat/conversations/non-existent-id')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found',
        timestamp: expect.any(String),
      });
    });

    it('should deny access to other users conversations', async () => {
      const otherUserConversation = {
        ...mockConversation,
        userId: 'other-user-id',
      };

      mockConversationService.getConversation.mockResolvedValue(otherUserConversation);

      const response = await request(app)
        .delete('/chat/conversations/test-conversation-id')
        .expect(403);

      expect(response.body).toEqual({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this conversation',
        timestamp: expect.any(String),
      });
    });
  });
});