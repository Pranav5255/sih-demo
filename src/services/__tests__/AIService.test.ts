import { AIService } from '../AIService';
import { ConversationContext } from '@/types/ai';
import { OpenAI } from 'openai';

// Mock OpenAI
jest.mock('openai');
jest.mock('@langchain/openai');
jest.mock('langchain/chains');

const mockOpenAI = {
  chat: {
    completions: {
      create: jest.fn(),
    },
  },
};

const mockChatModel = {
  call: jest.fn(),
};

const mockLLMChain = {
  call: jest.fn(),
};

// Mock environment variables
process.env['OPENAI_API_KEY'] = 'test-api-key';
process.env['OPENAI_MODEL'] = 'gpt-4';
process.env['OPENAI_TEMPERATURE'] = '0.7';
process.env['OPENAI_MAX_TOKENS'] = '1000';

describe('AIService', () => {
  let aiService: AIService;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock OpenAI constructor
    (OpenAI as jest.MockedClass<typeof OpenAI>).mockImplementation(() => mockOpenAI as any);
    
    // Mock LangChain components
    const { ChatOpenAI } = require('@langchain/openai');
    const { LLMChain } = require('langchain/chains');
    
    ChatOpenAI.mockImplementation(() => mockChatModel);
    LLMChain.mockImplementation(() => mockLLMChain);

    aiService = new AIService();
  });

  describe('classifyIntent', () => {
    it('should classify password reset intent correctly', async () => {
      const mockResponse = {
        text: JSON.stringify({
          intent: 'password_reset',
          confidence: 0.95,
          category: 'Access Management',
          canSelfResolve: true,
        }),
      };

      mockLLMChain.call.mockResolvedValue(mockResponse);

      const result = await aiService.classifyIntent('I forgot my password and need to reset it');

      expect(result).toEqual({
        intent: 'password_reset',
        confidence: 0.95,
        category: 'Access Management',
        canSelfResolve: true,
      });

      expect(mockLLMChain.call).toHaveBeenCalledWith({
        message: 'I forgot my password and need to reset it',
      });
    });

    it('should handle VPN setup intent', async () => {
      const mockResponse = {
        text: JSON.stringify({
          intent: 'vpn_setup',
          confidence: 0.88,
          category: 'Network Connectivity',
          canSelfResolve: true,
        }),
      };

      mockLLMChain.call.mockResolvedValue(mockResponse);

      const result = await aiService.classifyIntent('How do I set up VPN on my laptop?');

      expect(result).toEqual({
        intent: 'vpn_setup',
        confidence: 0.88,
        category: 'Network Connectivity',
        canSelfResolve: true,
      });
    });

    it('should handle hardware issues that cannot self-resolve', async () => {
      const mockResponse = {
        text: JSON.stringify({
          intent: 'printer_malfunction',
          confidence: 0.92,
          category: 'Hardware Issues',
          canSelfResolve: false,
        }),
      };

      mockLLMChain.call.mockResolvedValue(mockResponse);

      const result = await aiService.classifyIntent('My printer is making strange noises and not printing');

      expect(result).toEqual({
        intent: 'printer_malfunction',
        confidence: 0.92,
        category: 'Hardware Issues',
        canSelfResolve: false,
      });
    });

    it('should return fallback classification on error', async () => {
      mockLLMChain.call.mockRejectedValue(new Error('API Error'));

      const result = await aiService.classifyIntent('Test message');

      expect(result).toEqual({
        intent: 'unknown',
        confidence: 0,
        category: 'General IT Support',
        canSelfResolve: false,
      });
    });

    it('should handle malformed JSON response', async () => {
      const mockResponse = {
        text: 'Invalid JSON response',
      };

      mockLLMChain.call.mockResolvedValue(mockResponse);

      const result = await aiService.classifyIntent('Test message');

      expect(result).toEqual({
        intent: 'unknown',
        confidence: 0,
        category: 'General IT Support',
        canSelfResolve: false,
      });
    });
  });

  describe('extractEntities', () => {
    it('should extract user details and asset IDs', async () => {
      const mockResponse = {
        text: JSON.stringify({
          entities: [
            { type: 'user_id', value: 'john.doe', confidence: 0.9 },
            { type: 'asset_id', value: 'LAPTOP-001', confidence: 0.85 },
          ],
          userDetails: {
            userId: 'john.doe',
            email: 'john.doe@powergrid.com',
            department: 'IT',
          },
          assetIds: ['LAPTOP-001'],
          errorCodes: [],
        }),
      };

      mockLLMChain.call.mockResolvedValue(mockResponse);

      const result = await aiService.extractEntities('My laptop LAPTOP-001 is not working, this is john.doe from IT department');

      expect(result).toEqual({
        entities: [
          { type: 'user_id', value: 'john.doe', confidence: 0.9 },
          { type: 'asset_id', value: 'LAPTOP-001', confidence: 0.85 },
        ],
        userDetails: {
          userId: 'john.doe',
          email: 'john.doe@powergrid.com',
          department: 'IT',
        },
        assetIds: ['LAPTOP-001'],
        errorCodes: [],
      });
    });

    it('should extract error codes', async () => {
      const mockResponse = {
        text: JSON.stringify({
          entities: [
            { type: 'error_code', value: 'ERROR_404', confidence: 0.95 },
          ],
          userDetails: {},
          assetIds: [],
          errorCodes: ['ERROR_404', 'Connection timeout'],
        }),
      };

      mockLLMChain.call.mockResolvedValue(mockResponse);

      const result = await aiService.extractEntities('I get ERROR_404 and Connection timeout when accessing the system');

      expect(result.errorCodes).toEqual(['ERROR_404', 'Connection timeout']);
      expect(result.entities).toHaveLength(1);
    });

    it('should return empty extraction on error', async () => {
      mockLLMChain.call.mockRejectedValue(new Error('API Error'));

      const result = await aiService.extractEntities('Test message');

      expect(result).toEqual({
        entities: [],
        assetIds: [],
        errorCodes: [],
      });
    });
  });

  describe('generateResponse', () => {
    const mockContext: ConversationContext = {
      conversationId: 'conv-123',
      userId: 'user-123',
      messages: [
        {
          messageId: 'msg-1',
          sender: 'user',
          messageText: 'I need help with my password',
          timestamp: new Date(),
        },
      ],
      extractedEntities: {
        entities: [],
        assetIds: [],
        errorCodes: [],
      },
      startedAt: new Date(),
      lastActivity: new Date(),
    };

    it('should generate helpful response for password reset', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                message: 'I can help you reset your password. Please follow these steps: 1. Go to the password reset portal...',
                intent: 'password_reset',
                confidence: 0.9,
                shouldCreateTicket: false,
                suggestedActions: ['Visit password reset portal', 'Contact IT if issues persist'],
                followUpQuestions: [],
              }),
            },
          },
        ],
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await aiService.generateResponse('password_reset', mockContext.extractedEntities, mockContext);

      expect(result.message).toContain('password reset');
      expect(result.shouldCreateTicket).toBe(false);
      expect(result.suggestedActions).toContain('Visit password reset portal');
    });

    it('should suggest ticket creation for complex issues', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                message: 'This seems like a complex hardware issue. Let me create a ticket for our technicians to help you.',
                intent: 'hardware_malfunction',
                confidence: 0.85,
                shouldCreateTicket: true,
                suggestedActions: ['Create support ticket'],
                followUpQuestions: ['What error messages do you see?', 'When did this issue start?'],
              }),
            },
          },
        ],
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await aiService.generateResponse('hardware_malfunction', mockContext.extractedEntities, mockContext);

      expect(result.shouldCreateTicket).toBe(true);
      expect(result.followUpQuestions).toHaveLength(2);
    });

    it('should return fallback response on error', async () => {
      mockOpenAI.chat.completions.create.mockRejectedValue(new Error('API Error'));

      const result = await aiService.generateResponse('test_intent', mockContext.extractedEntities, mockContext);

      expect(result.message).toContain('encountered an issue');
      expect(result.shouldCreateTicket).toBe(true);
      expect(result.confidence).toBe(0);
    });
  });

  describe('shouldCreateTicket', () => {
    const mockContext: ConversationContext = {
      conversationId: 'conv-123',
      userId: 'user-123',
      messages: [
        {
          messageId: 'msg-1',
          sender: 'user',
          messageText: 'My computer crashed and I lost all my work',
          timestamp: new Date(),
        },
        {
          messageId: 'msg-2',
          sender: 'bot',
          messageText: 'I understand that must be frustrating. Can you tell me what happened before the crash?',
          timestamp: new Date(),
        },
        {
          messageId: 'msg-3',
          sender: 'user',
          messageText: 'I was working on a presentation and suddenly got a blue screen',
          timestamp: new Date(),
        },
      ],
      extractedEntities: {
        entities: [],
        assetIds: [],
        errorCodes: ['BSOD'],
      },
      currentIntent: 'hardware_malfunction',
      startedAt: new Date(),
      lastActivity: new Date(),
    };

    it('should recommend ticket creation for complex technical issues', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                shouldCreate: true,
                reason: 'Hardware malfunction with data loss requires immediate technical intervention',
              }),
            },
          },
        ],
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await aiService.shouldCreateTicket(mockContext);

      expect(result).toBe(true);
    });

    it('should not recommend ticket for simple informational queries', async () => {
      const simpleContext = {
        ...mockContext,
        messages: [
          {
            messageId: 'msg-1',
            sender: 'user' as const,
            messageText: 'What are the office hours for IT support?',
            timestamp: new Date(),
          },
        ],
        currentIntent: 'information_request',
      };

      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                shouldCreate: false,
                reason: 'Simple informational query that can be answered directly',
              }),
            },
          },
        ],
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await aiService.shouldCreateTicket(simpleContext);

      expect(result).toBe(false);
    });

    it('should default to creating ticket on error', async () => {
      mockOpenAI.chat.completions.create.mockRejectedValue(new Error('API Error'));

      const result = await aiService.shouldCreateTicket(mockContext);

      expect(result).toBe(true);
    });
  });

  describe('generateTicketFromConversation', () => {
    const mockContext: ConversationContext = {
      conversationId: 'conv-123',
      userId: 'user-123',
      messages: [
        {
          messageId: 'msg-1',
          sender: 'user',
          messageText: 'My printer is not working',
          timestamp: new Date(),
        },
        {
          messageId: 'msg-2',
          sender: 'bot',
          messageText: 'What specific issue are you experiencing?',
          timestamp: new Date(),
        },
        {
          messageId: 'msg-3',
          sender: 'user',
          messageText: 'It makes loud noises and paper gets jammed frequently',
          timestamp: new Date(),
        },
      ],
      extractedEntities: {
        entities: [
          { type: 'asset_type', value: 'printer', confidence: 0.9 },
        ],
        assetIds: [],
        errorCodes: [],
      },
      currentIntent: 'printer_malfunction',
      startedAt: new Date(),
      lastActivity: new Date(),
    };

    it('should generate proper ticket from conversation', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                subject: 'Printer Malfunction - Loud Noises and Paper Jams',
                description: 'User reports printer making loud noises and frequent paper jams. Issue affects daily work productivity.',
                category: 'Hardware Issues',
                priority: 'medium',
              }),
            },
          },
        ],
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await aiService.generateTicketFromConversation(mockContext);

      expect(result).toEqual({
        userId: 'user-123',
        subject: 'Printer Malfunction - Loud Noises and Paper Jams',
        description: 'User reports printer making loud noises and frequent paper jams. Issue affects daily work productivity.',
        category: 'Hardware Issues',
        priority: 'medium',
        source: 'chatbot',
      });
    });

    it('should handle high priority issues correctly', async () => {
      const urgentContext = {
        ...mockContext,
        messages: [
          {
            messageId: 'msg-1',
            sender: 'user' as const,
            messageText: 'URGENT: Server is down, entire department cannot work',
            timestamp: new Date(),
          },
        ],
        currentIntent: 'server_outage',
      };

      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                subject: 'URGENT: Server Outage Affecting Entire Department',
                description: 'Critical server outage preventing entire department from working. Immediate attention required.',
                category: 'Network Connectivity',
                priority: 'critical',
              }),
            },
          },
        ],
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await aiService.generateTicketFromConversation(urgentContext);

      expect(result.priority).toBe('critical');
      expect(result.subject).toContain('URGENT');
    });

    it('should return fallback ticket on error', async () => {
      mockOpenAI.chat.completions.create.mockRejectedValue(new Error('API Error'));

      const result = await aiService.generateTicketFromConversation(mockContext);

      expect(result).toEqual({
        userId: 'user-123',
        subject: 'IT Support Request',
        description: 'user: My printer is not working\nbot: What specific issue are you experiencing?\nuser: It makes loud noises and paper gets jammed frequently',
        category: 'General IT Support',
        priority: 'medium',
        source: 'chatbot',
      });
    });
  });
});