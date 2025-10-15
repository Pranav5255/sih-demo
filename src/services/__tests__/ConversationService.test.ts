import { ConversationService } from '../ConversationService';
import { ConversationContext, EntityExtraction } from '@/types/ai';

// Mock Redis
jest.mock('redis', () => ({
  createClient: jest.fn(() => ({
    connect: jest.fn(),
    disconnect: jest.fn(),
    get: jest.fn(),
    setEx: jest.fn(),
    del: jest.fn(),
    expire: jest.fn(),
    ttl: jest.fn(),
    keys: jest.fn(),
    on: jest.fn(),
  })),
}));

// Mock environment variables
process.env['REDIS_HOST'] = 'localhost';
process.env['REDIS_PORT'] = '6379';
process.env['REDIS_DB'] = '0';
process.env['REDIS_TTL'] = '3600';

describe('ConversationService', () => {
  let conversationService: ConversationService;
  let mockRedis: any;

  beforeEach(() => {
    jest.clearAllMocks();
    
    const { createClient } = require('redis');
    mockRedis = createClient();
    conversationService = new ConversationService();
  });

  describe('startConversation', () => {
    it('should create a new conversation and return conversation ID', async () => {
      mockRedis.setEx.mockResolvedValue('OK');

      const userId = 'user-123';
      const conversationId = await conversationService.startConversation(userId);

      expect(conversationId).toBeDefined();
      expect(typeof conversationId).toBe('string');
      expect(mockRedis.setEx).toHaveBeenCalledWith(
        `conversation:${conversationId}`,
        3600,
        expect.stringContaining(userId)
      );
    });

    it('should handle Redis errors when starting conversation', async () => {
      mockRedis.setEx.mockRejectedValue(new Error('Redis error'));

      const userId = 'user-123';
      
      await expect(conversationService.startConversation(userId))
        .rejects.toThrow('Redis error');
    });
  });

  describe('addMessage', () => {
    const mockConversation: ConversationContext = {
      conversationId: 'conv-123',
      userId: 'user-123',
      messages: [],
      extractedEntities: {
        entities: [],
        assetIds: [],
        errorCodes: [],
      },
      startedAt: new Date('2023-01-01T00:00:00Z'),
      lastActivity: new Date('2023-01-01T00:00:00Z'),
    };

    it('should add user message to conversation', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));
      mockRedis.setEx.mockResolvedValue('OK');

      const message = await conversationService.addMessage(
        'conv-123',
        'user',
        'I need help with my password',
        'password_reset'
      );

      expect(message).toEqual({
        messageId: expect.any(String),
        sender: 'user',
        messageText: 'I need help with my password',
        intent: 'password_reset',
        timestamp: expect.any(Date),
      });

      expect(mockRedis.setEx).toHaveBeenCalledWith(
        'conversation:conv-123',
        3600,
        expect.stringContaining('password_reset')
      );
    });

    it('should add bot message to conversation', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));
      mockRedis.setEx.mockResolvedValue('OK');

      const message = await conversationService.addMessage(
        'conv-123',
        'bot',
        'I can help you reset your password. Please follow these steps...'
      );

      expect(message.sender).toBe('bot');
      expect(message.messageText).toContain('reset your password');
      expect(message.intent).toBeUndefined();
    });

    it('should update conversation intent when user message has intent', async () => {
      const conversationWithIntent = {
        ...mockConversation,
        currentIntent: 'old_intent',
      };

      mockRedis.get.mockResolvedValue(JSON.stringify(conversationWithIntent));
      mockRedis.setEx.mockResolvedValue('OK');

      await conversationService.addMessage(
        'conv-123',
        'user',
        'Actually, I need VPN help',
        'vpn_setup'
      );

      const savedData = mockRedis.setEx.mock.calls[0][2];
      const savedConversation = JSON.parse(savedData);
      expect(savedConversation.currentIntent).toBe('vpn_setup');
    });

    it('should merge entities when user message has entities', async () => {
      const entities: EntityExtraction = {
        entities: [
          { type: 'asset_id', value: 'LAPTOP-001', confidence: 0.9 },
        ],
        assetIds: ['LAPTOP-001'],
        errorCodes: ['ERROR_404'],
      };

      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));
      mockRedis.setEx.mockResolvedValue('OK');

      await conversationService.addMessage(
        'conv-123',
        'user',
        'My laptop LAPTOP-001 shows ERROR_404',
        'hardware_issue',
        entities
      );

      const savedData = mockRedis.setEx.mock.calls[0][2];
      const savedConversation = JSON.parse(savedData);
      
      expect(savedConversation.extractedEntities.assetIds).toContain('LAPTOP-001');
      expect(savedConversation.extractedEntities.errorCodes).toContain('ERROR_404');
    });

    it('should throw error when conversation not found', async () => {
      mockRedis.get.mockResolvedValue(null);

      await expect(conversationService.addMessage(
        'nonexistent-conv',
        'user',
        'Hello'
      )).rejects.toThrow('Conversation nonexistent-conv not found');
    });
  });

  describe('getConversation', () => {
    it('should retrieve and parse conversation from Redis', async () => {
      const mockConversation: ConversationContext = {
        conversationId: 'conv-123',
        userId: 'user-123',
        messages: [
          {
            messageId: 'msg-1',
            sender: 'user',
            messageText: 'Hello',
            timestamp: new Date('2023-01-01T10:00:00Z'),
          },
        ],
        extractedEntities: {
          entities: [],
          assetIds: [],
          errorCodes: [],
        },
        startedAt: new Date('2023-01-01T09:00:00Z'),
        lastActivity: new Date('2023-01-01T10:00:00Z'),
      };

      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));

      const result = await conversationService.getConversation('conv-123');

      expect(result).toEqual({
        ...mockConversation,
        startedAt: expect.any(Date),
        lastActivity: expect.any(Date),
        messages: [
          {
            ...mockConversation.messages[0],
            timestamp: expect.any(Date),
          },
        ],
      });

      expect(mockRedis.get).toHaveBeenCalledWith('conversation:conv-123');
    });

    it('should return null when conversation not found', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await conversationService.getConversation('nonexistent');

      expect(result).toBeNull();
    });

    it('should handle Redis errors gracefully', async () => {
      mockRedis.get.mockRejectedValue(new Error('Redis error'));

      const result = await conversationService.getConversation('conv-123');

      expect(result).toBeNull();
    });
  });

  describe('updateConversationIntent', () => {
    const mockConversation: ConversationContext = {
      conversationId: 'conv-123',
      userId: 'user-123',
      messages: [],
      extractedEntities: {
        entities: [],
        assetIds: [],
        errorCodes: [],
      },
      startedAt: new Date(),
      lastActivity: new Date(),
    };

    it('should update conversation intent', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));
      mockRedis.setEx.mockResolvedValue('OK');

      await conversationService.updateConversationIntent('conv-123', 'password_reset');

      const savedData = mockRedis.setEx.mock.calls[0][2];
      const savedConversation = JSON.parse(savedData);
      expect(savedConversation.currentIntent).toBe('password_reset');
    });

    it('should throw error when conversation not found', async () => {
      mockRedis.get.mockResolvedValue(null);

      await expect(conversationService.updateConversationIntent(
        'nonexistent',
        'password_reset'
      )).rejects.toThrow('Conversation nonexistent not found');
    });
  });

  describe('updateTicketDraft', () => {
    const mockConversation: ConversationContext = {
      conversationId: 'conv-123',
      userId: 'user-123',
      messages: [],
      extractedEntities: {
        entities: [],
        assetIds: [],
        errorCodes: [],
      },
      startedAt: new Date(),
      lastActivity: new Date(),
    };

    it('should update ticket draft', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));
      mockRedis.setEx.mockResolvedValue('OK');

      const ticketDraft = {
        subject: 'Password Reset Request',
        description: 'User needs password reset for email account',
        category: 'Access Management',
        priority: 'medium',
      };

      await conversationService.updateTicketDraft('conv-123', ticketDraft);

      const savedData = mockRedis.setEx.mock.calls[0][2];
      const savedConversation = JSON.parse(savedData);
      expect(savedConversation.ticketDraft).toEqual(ticketDraft);
    });
  });

  describe('getConversationHistory', () => {
    it('should return limited conversation history', async () => {
      const messages = Array.from({ length: 15 }, (_, i) => ({
        messageId: `msg-${i}`,
        sender: i % 2 === 0 ? 'user' : 'bot',
        messageText: `Message ${i}`,
        timestamp: new Date(),
      }));

      const mockConversation: ConversationContext = {
        conversationId: 'conv-123',
        userId: 'user-123',
        messages,
        extractedEntities: {
          entities: [],
          assetIds: [],
          errorCodes: [],
        },
        startedAt: new Date(),
        lastActivity: new Date(),
      };

      mockRedis.get.mockResolvedValue(JSON.stringify(mockConversation));

      const history = await conversationService.getConversationHistory('conv-123', 5);

      expect(history).toHaveLength(5);
      expect(history[0].messageId).toBe('msg-10'); // Last 5 messages
      expect(history[4].messageId).toBe('msg-14');
    });

    it('should return empty array when conversation not found', async () => {
      mockRedis.get.mockResolvedValue(null);

      const history = await conversationService.getConversationHistory('nonexistent');

      expect(history).toEqual([]);
    });
  });

  describe('getUserActiveConversations', () => {
    it('should return active conversations for user', async () => {
      const conversations = [
        {
          conversationId: 'conv-1',
          userId: 'user-123',
          messages: [],
          extractedEntities: { entities: [], assetIds: [], errorCodes: [] },
          startedAt: new Date(),
          lastActivity: new Date(),
        },
        {
          conversationId: 'conv-2',
          userId: 'user-456',
          messages: [],
          extractedEntities: { entities: [], assetIds: [], errorCodes: [] },
          startedAt: new Date(),
          lastActivity: new Date(),
        },
        {
          conversationId: 'conv-3',
          userId: 'user-123',
          messages: [],
          extractedEntities: { entities: [], assetIds: [], errorCodes: [] },
          startedAt: new Date(),
          lastActivity: new Date(),
        },
      ];

      mockRedis.keys.mockResolvedValue([
        'conversation:conv-1',
        'conversation:conv-2',
        'conversation:conv-3',
      ]);

      mockRedis.get
        .mockResolvedValueOnce(JSON.stringify(conversations[0]))
        .mockResolvedValueOnce(JSON.stringify(conversations[1]))
        .mockResolvedValueOnce(JSON.stringify(conversations[2]));

      const activeConversations = await conversationService.getUserActiveConversations('user-123');

      expect(activeConversations).toEqual(['conv-1', 'conv-3']);
    });
  });

  describe('endConversation', () => {
    it('should delete conversation from Redis', async () => {
      mockRedis.del.mockResolvedValue(1);

      await conversationService.endConversation('conv-123');

      expect(mockRedis.del).toHaveBeenCalledWith('conversation:conv-123');
    });
  });

  describe('extendConversationTTL', () => {
    it('should extend conversation TTL', async () => {
      mockRedis.expire.mockResolvedValue(1);

      await conversationService.extendConversationTTL('conv-123', 7200);

      expect(mockRedis.expire).toHaveBeenCalledWith('conversation:conv-123', 7200);
    });

    it('should use default TTL when not specified', async () => {
      mockRedis.expire.mockResolvedValue(1);

      await conversationService.extendConversationTTL('conv-123');

      expect(mockRedis.expire).toHaveBeenCalledWith('conversation:conv-123', 3600);
    });
  });

  describe('cleanupExpiredConversations', () => {
    it('should set TTL for keys without expiration', async () => {
      mockRedis.keys.mockResolvedValue([
        'conversation:conv-1',
        'conversation:conv-2',
      ]);

      mockRedis.ttl
        .mockResolvedValueOnce(-1) // No TTL set
        .mockResolvedValueOnce(1800); // Has TTL

      mockRedis.expire.mockResolvedValue(1);

      const cleanedCount = await conversationService.cleanupExpiredConversations();

      expect(mockRedis.expire).toHaveBeenCalledWith('conversation:conv-1', 3600);
      expect(mockRedis.expire).toHaveBeenCalledTimes(1);
      expect(cleanedCount).toBe(0);
    });
  });

  describe('connect and disconnect', () => {
    it('should connect to Redis', async () => {
      mockRedis.connect.mockResolvedValue(undefined);

      await conversationService.connect();

      expect(mockRedis.connect).toHaveBeenCalled();
    });

    it('should disconnect from Redis', async () => {
      mockRedis.disconnect.mockResolvedValue(undefined);

      await conversationService.disconnect();

      expect(mockRedis.disconnect).toHaveBeenCalled();
    });

    it('should handle connection errors', async () => {
      mockRedis.connect.mockRejectedValue(new Error('Connection failed'));

      await expect(conversationService.connect()).rejects.toThrow('Connection failed');
    });
  });
});