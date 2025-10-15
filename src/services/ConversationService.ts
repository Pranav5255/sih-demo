import { createClient, RedisClientType } from 'redis';
import { v4 as uuidv4 } from 'uuid';
import { 
  ConversationContext, 
  ConversationMessage, 
  EntityExtraction 
} from '@/types/ai';
import { logger } from '@/config/logger';

export class ConversationService {
  private redis: RedisClientType;
  private defaultTTL: number;

  constructor() {
    this.redis = createClient({
      socket: {
        host: process.env['REDIS_HOST'] || 'localhost',
        port: parseInt(process.env['REDIS_PORT'] || '6379'),
      },
      password: process.env['REDIS_PASSWORD'],
      database: parseInt(process.env['REDIS_DB'] || '0'),
    });

    this.defaultTTL = parseInt(process.env['REDIS_TTL'] || '3600'); // 1 hour default

    this.redis.on('error', (err) => {
      logger.error('Redis connection error', { error: err.message });
    });

    this.redis.on('connect', () => {
      logger.info('Connected to Redis for conversation management');
    });
  }

  async connect(): Promise<void> {
    try {
      await this.redis.connect();
      logger.info('ConversationService Redis connection established');
    } catch (error) {
      logger.error('Failed to connect to Redis', { error: (error as Error).message });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.redis.disconnect();
      logger.info('ConversationService Redis connection closed');
    } catch (error) {
      logger.error('Error disconnecting from Redis', { error: (error as Error).message });
    }
  }

  async startConversation(userId: string): Promise<string> {
    try {
      const conversationId = uuidv4();
      const now = new Date();

      const conversation: ConversationContext = {
        conversationId,
        userId,
        messages: [],
        extractedEntities: {
          entities: [],
          assetIds: [],
          errorCodes: [],
        },
        startedAt: now,
        lastActivity: now,
      };

      await this.saveConversation(conversation);
      
      logger.info('New conversation started', { conversationId, userId });
      return conversationId;
    } catch (error) {
      logger.error('Error starting conversation', { 
        error: (error as Error).message, 
        userId 
      });
      throw error;
    }
  }

  async addMessage(
    conversationId: string, 
    sender: 'user' | 'bot', 
    messageText: string,
    intent?: string,
    entities?: EntityExtraction
  ): Promise<ConversationMessage> {
    try {
      const conversation = await this.getConversation(conversationId);
      if (!conversation) {
        throw new Error(`Conversation ${conversationId} not found`);
      }

      const message: ConversationMessage = {
        messageId: uuidv4(),
        sender,
        messageText,
        intent,
        entities,
        timestamp: new Date(),
      };

      conversation.messages.push(message);
      conversation.lastActivity = new Date();

      // Update current intent if provided
      if (intent && sender === 'user') {
        conversation.currentIntent = intent;
      }

      // Merge entities if provided
      if (entities && sender === 'user') {
        this.mergeEntities(conversation.extractedEntities, entities);
      }

      await this.saveConversation(conversation);

      logger.info('Message added to conversation', { 
        conversationId, 
        messageId: message.messageId,
        sender,
        intent 
      });

      return message;
    } catch (error) {
      logger.error('Error adding message to conversation', { 
        error: (error as Error).message, 
        conversationId,
        sender 
      });
      throw error;
    }
  }

  async getConversation(conversationId: string): Promise<ConversationContext | null> {
    try {
      const key = this.getConversationKey(conversationId);
      const data = await this.redis.get(key);
      
      if (!data) {
        return null;
      }

      const conversation = JSON.parse(data) as ConversationContext;
      
      // Convert date strings back to Date objects
      conversation.startedAt = new Date(conversation.startedAt);
      conversation.lastActivity = new Date(conversation.lastActivity);
      conversation.messages = conversation.messages.map(msg => ({
        ...msg,
        timestamp: new Date(msg.timestamp),
      }));

      return conversation;
    } catch (error) {
      logger.error('Error retrieving conversation', { 
        error: (error as Error).message, 
        conversationId 
      });
      return null;
    }
  }

  async updateConversationIntent(conversationId: string, intent: string): Promise<void> {
    try {
      const conversation = await this.getConversation(conversationId);
      if (!conversation) {
        throw new Error(`Conversation ${conversationId} not found`);
      }

      conversation.currentIntent = intent;
      conversation.lastActivity = new Date();

      await this.saveConversation(conversation);

      logger.info('Conversation intent updated', { conversationId, intent });
    } catch (error) {
      logger.error('Error updating conversation intent', { 
        error: (error as Error).message, 
        conversationId,
        intent 
      });
      throw error;
    }
  }

  async updateTicketDraft(
    conversationId: string, 
    ticketDraft: {
      subject: string;
      description: string;
      category: string;
      priority: string;
    }
  ): Promise<void> {
    try {
      const conversation = await this.getConversation(conversationId);
      if (!conversation) {
        throw new Error(`Conversation ${conversationId} not found`);
      }

      conversation.ticketDraft = ticketDraft;
      conversation.lastActivity = new Date();

      await this.saveConversation(conversation);

      logger.info('Ticket draft updated', { conversationId, subject: ticketDraft.subject });
    } catch (error) {
      logger.error('Error updating ticket draft', { 
        error: (error as Error).message, 
        conversationId 
      });
      throw error;
    }
  }

  async getConversationHistory(conversationId: string, limit: number = 10): Promise<ConversationMessage[]> {
    try {
      const conversation = await this.getConversation(conversationId);
      if (!conversation) {
        return [];
      }

      // Return the last N messages
      return conversation.messages.slice(-limit);
    } catch (error) {
      logger.error('Error retrieving conversation history', { 
        error: (error as Error).message, 
        conversationId,
        limit 
      });
      return [];
    }
  }

  async getUserActiveConversations(userId: string): Promise<string[]> {
    try {
      const pattern = `conversation:*`;
      const keys = await this.redis.keys(pattern);
      const activeConversations: string[] = [];

      for (const key of keys) {
        const data = await this.redis.get(key);
        if (data) {
          const conversation = JSON.parse(data) as ConversationContext;
          if (conversation.userId === userId) {
            activeConversations.push(conversation.conversationId);
          }
        }
      }

      return activeConversations;
    } catch (error) {
      logger.error('Error retrieving user active conversations', { 
        error: (error as Error).message, 
        userId 
      });
      return [];
    }
  }

  async endConversation(conversationId: string): Promise<void> {
    try {
      const key = this.getConversationKey(conversationId);
      await this.redis.del(key);

      logger.info('Conversation ended', { conversationId });
    } catch (error) {
      logger.error('Error ending conversation', { 
        error: (error as Error).message, 
        conversationId 
      });
      throw error;
    }
  }

  async extendConversationTTL(conversationId: string, ttlSeconds?: number): Promise<void> {
    try {
      const key = this.getConversationKey(conversationId);
      const ttl = ttlSeconds || this.defaultTTL;
      
      await this.redis.expire(key, ttl);

      logger.debug('Conversation TTL extended', { conversationId, ttl });
    } catch (error) {
      logger.error('Error extending conversation TTL', { 
        error: (error as Error).message, 
        conversationId 
      });
    }
  }

  async cleanupExpiredConversations(): Promise<number> {
    try {
      const pattern = `conversation:*`;
      const keys = await this.redis.keys(pattern);
      let cleanedCount = 0;

      for (const key of keys) {
        const ttl = await this.redis.ttl(key);
        if (ttl === -1) {
          // Key exists but has no TTL, set default TTL
          await this.redis.expire(key, this.defaultTTL);
        } else if (ttl === -2) {
          // Key doesn't exist (already expired)
          cleanedCount++;
        }
      }

      if (cleanedCount > 0) {
        logger.info('Cleaned up expired conversations', { count: cleanedCount });
      }

      return cleanedCount;
    } catch (error) {
      logger.error('Error cleaning up expired conversations', { 
        error: (error as Error).message 
      });
      return 0;
    }
  }

  private async saveConversation(conversation: ConversationContext): Promise<void> {
    const key = this.getConversationKey(conversation.conversationId);
    const data = JSON.stringify(conversation);
    
    await this.redis.setEx(key, this.defaultTTL, data);
  }

  private getConversationKey(conversationId: string): string {
    return `conversation:${conversationId}`;
  }

  private mergeEntities(target: EntityExtraction, source: EntityExtraction): void {
    // Merge entities arrays
    target.entities.push(...source.entities);

    // Merge user details (source takes precedence)
    if (source.userDetails) {
      target.userDetails = { ...target.userDetails, ...source.userDetails };
    }

    // Merge asset IDs
    if (source.assetIds) {
      target.assetIds = [...new Set([...target.assetIds, ...source.assetIds])];
    }

    // Merge error codes
    if (source.errorCodes) {
      target.errorCodes = [...new Set([...target.errorCodes, ...source.errorCodes])];
    }
  }
}