import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';
import { Conversation, ConversationMessage, TABLE_NAMES } from '../types/database';

export class ConversationRepository extends BaseRepository<Conversation> {
  constructor() {
    super(TABLE_NAMES.CONVERSATIONS);
  }

  protected getIdColumn(): string {
    return 'conversation_id';
  }

  /**
   * Get active conversation for a user
   */
  async getActiveConversation(userId: string, trx?: Knex.Transaction): Promise<Conversation | null> {
    const result = await this.query(trx)
      .where('user_id', userId)
      .whereNull('ended_at')
      .orderBy('started_at', 'desc')
      .first();
    
    return result || null;
  }

  /**
   * End a conversation
   */
  async endConversation(conversationId: string, trx?: Knex.Transaction): Promise<Conversation | null> {
    return this.update(conversationId, { ended_at: new Date() }, trx);
  }

  /**
   * Get conversation with messages
   */
  async getConversationWithMessages(
    conversationId: string,
    trx?: Knex.Transaction
  ): Promise<(Conversation & { messages: ConversationMessage[] }) | null> {
    const conversation = await this.findById(conversationId, trx);
    if (!conversation) return null;

    const messages = await (trx || this.db)(TABLE_NAMES.CONVERSATION_MESSAGES)
      .where('conversation_id', conversationId)
      .orderBy('timestamp', 'asc');

    return {
      ...conversation,
      messages,
    };
  }

  /**
   * Get user's conversation history
   */
  async getUserConversations(
    userId: string,
    limit = 10,
    offset = 0,
    trx?: Knex.Transaction
  ): Promise<Conversation[]> {
    return this.query(trx)
      .where('user_id', userId)
      .orderBy('started_at', 'desc')
      .limit(limit)
      .offset(offset);
  }

  /**
   * Mark conversation as resolved by AI
   */
  async markResolvedByAI(conversationId: string, trx?: Knex.Transaction): Promise<Conversation | null> {
    return this.update(conversationId, { 
      resolved_by_ai: true,
      ended_at: new Date() 
    }, trx);
  }

  /**
   * Link conversation to ticket
   */
  async linkToTicket(
    conversationId: string,
    ticketId: string,
    trx?: Knex.Transaction
  ): Promise<Conversation | null> {
    return this.update(conversationId, { ticket_id: ticketId }, trx);
  }

  /**
   * Update conversation context
   */
  async updateContext(
    conversationId: string,
    context: Record<string, any>,
    trx?: Knex.Transaction
  ): Promise<Conversation | null> {
    return this.update(conversationId, { context }, trx);
  }
}

export class ConversationMessageRepository extends BaseRepository<ConversationMessage> {
  constructor() {
    super(TABLE_NAMES.CONVERSATION_MESSAGES);
  }

  protected getIdColumn(): string {
    return 'message_id';
  }

  /**
   * Add message to conversation
   */
  async addMessage(
    conversationId: string,
    sender: 'user' | 'bot',
    messageText: string,
    intent?: string,
    entities?: Record<string, any>,
    trx?: Knex.Transaction
  ): Promise<ConversationMessage> {
    const messageData: Partial<ConversationMessage> = {
      conversation_id: conversationId,
      sender,
      message_text: messageText,
    };
    
    if (intent !== undefined) {
      messageData.intent = intent;
    }
    
    if (entities !== undefined) {
      messageData.entities = entities;
    }
    
    return this.create(messageData, trx);
  }

  /**
   * Get messages for a conversation
   */
  async getConversationMessages(
    conversationId: string,
    limit?: number,
    trx?: Knex.Transaction
  ): Promise<ConversationMessage[]> {
    let query = this.query(trx)
      .where('conversation_id', conversationId)
      .orderBy('timestamp', 'asc');
    
    if (limit) {
      query = query.limit(limit);
    }
    
    return query;
  }

  /**
   * Get recent messages for context
   */
  async getRecentMessages(
    conversationId: string,
    count = 10,
    trx?: Knex.Transaction
  ): Promise<ConversationMessage[]> {
    return this.query(trx)
      .where('conversation_id', conversationId)
      .orderBy('timestamp', 'desc')
      .limit(count);
  }

  /**
   * Search messages by text
   */
  async searchMessages(
    searchTerm: string,
    conversationId?: string,
    trx?: Knex.Transaction
  ): Promise<ConversationMessage[]> {
    let query = this.query(trx)
      .where('message_text', 'ILIKE', `%${searchTerm}%`);
    
    if (conversationId) {
      query = query.where('conversation_id', conversationId);
    }
    
    return query.orderBy('timestamp', 'desc');
  }
}