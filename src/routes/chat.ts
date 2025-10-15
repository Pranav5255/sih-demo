import { Router, Response } from 'express';
import { ConversationService } from '../services/ConversationService';
import { AIService } from '../services/AIService';
import { TicketService } from '../services/TicketService';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { validateRequest } from '../validation/validator';
import { logError, logInfo } from '../config/logger';
import Joi from 'joi';

const router = Router();
const conversationService = new ConversationService();
const aiService = new AIService();
const ticketService = new TicketService();

// Validation schemas
const chatMessageSchema = Joi.object({
  message: Joi.string().min(1).max(2000).required(),
  conversationId: Joi.string().uuid().optional(),
});

const conversationHistorySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(20),
});

/**
 * POST /chat
 * Handle user messages and provide AI responses
 */
router.post('/', authenticate, validateRequest({ body: chatMessageSchema }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { message, conversationId } = req.body;
    const userId = req.user!.user_id;

    logInfo('Processing chat message', {
      userId,
      conversationId,
      messageLength: message.length,
    });

    // Get or create conversation
    let currentConversationId = conversationId;
    if (!currentConversationId) {
      currentConversationId = await conversationService.startConversation(userId);
    }

    // Add user message to conversation
    await conversationService.addMessage(
      currentConversationId,
      'user',
      message
    );

    // Classify intent and extract entities
    const [intentClassification, entityExtraction] = await Promise.all([
      aiService.classifyIntent(message),
      aiService.extractEntities(message),
    ]);

    // Update conversation with extracted data
    await conversationService.addMessage(
      currentConversationId,
      'user',
      message,
      intentClassification.intent,
      entityExtraction
    );

    // Get conversation context
    const conversation = await conversationService.getConversation(currentConversationId);
    if (!conversation) {
      throw new Error('Failed to retrieve conversation context');
    }

    // Generate AI response
    const aiResponse = await aiService.generateResponse(
      intentClassification.intent,
      entityExtraction,
      conversation
    );

    // Add bot response to conversation
    await conversationService.addMessage(
      currentConversationId,
      'bot',
      aiResponse.message,
      aiResponse.intent
    );

    // Check if we should create a ticket
    let ticketId: string | undefined;
    if (aiResponse.shouldCreateTicket || await aiService.shouldCreateTicket(conversation)) {
      try {
        const ticketRequest = await aiService.generateTicketFromConversation(conversation);
        const ticket = await ticketService.createTicket(ticketRequest, userId, intentClassification);
        ticketId = ticket.ticket_id;

        // Add ticket creation message to conversation
        await conversationService.addMessage(
          currentConversationId,
          'bot',
          `I've created a support ticket for you (ID: ${ticketId}). Our support team will review your request and get back to you soon.`
        );

        logInfo('Ticket created from conversation', {
          ticketId,
          conversationId: currentConversationId,
          userId,
        });
      } catch (ticketError) {
        logError(ticketError as Error, {
          context: 'Ticket creation from chat',
          conversationId: currentConversationId,
          userId,
        });

        // Add error message to conversation
        await conversationService.addMessage(
          currentConversationId,
          'bot',
          'I encountered an issue creating your ticket. Please try again or contact support directly.'
        );
      }
    }

    // Extend conversation TTL
    await conversationService.extendConversationTTL(currentConversationId);

    res.json({
      success: true,
      data: {
        conversationId: currentConversationId,
        message: aiResponse.message,
        intent: aiResponse.intent,
        confidence: aiResponse.confidence,
        suggestedActions: aiResponse.suggestedActions,
        followUpQuestions: aiResponse.followUpQuestions,
        ticketId,
        canSelfResolve: intentClassification.canSelfResolve,
      },
      message: 'Message processed successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'POST /chat',
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to process chat message';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CHAT_PROCESSING_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /chat/conversations/:conversationId/history
 * Get conversation history
 */
router.get('/conversations/:conversationId/history', authenticate, validateRequest({
  query: conversationHistorySchema
}), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const conversationId = req.params['conversationId'];
    const limit = parseInt(req.query['limit'] as string) || 20;
    const userId = req.user!.user_id;

    if (!conversationId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_CONVERSATION_ID',
        message: 'Conversation ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Get conversation to verify ownership
    const conversation = await conversationService.getConversation(conversationId);
    if (!conversation) {
      res.status(404).json({
        success: false,
        error: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Check if user owns this conversation
    if (conversation.userId !== userId && req.user!.role !== 'admin' && req.user!.role !== 'it_manager') {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this conversation',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const history = await conversationService.getConversationHistory(conversationId, limit);

    logInfo('Conversation history retrieved', {
      conversationId,
      userId,
      messageCount: history.length,
    });

    res.json({
      success: true,
      data: {
        conversationId,
        messages: history,
        totalMessages: conversation.messages.length,
        startedAt: conversation.startedAt,
        lastActivity: conversation.lastActivity,
      },
      message: 'Conversation history retrieved successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'GET /chat/conversations/:conversationId/history',
      conversationId: req.params['conversationId'],
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve conversation history';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CONVERSATION_HISTORY_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /chat/conversations
 * Get user's active conversations
 */
router.get('/conversations', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.user_id;

    const activeConversations = await conversationService.getUserActiveConversations(userId);

    // Get conversation details for each active conversation
    const conversationDetails = await Promise.all(
      activeConversations.map(async (conversationId) => {
        const conversation = await conversationService.getConversation(conversationId);
        if (conversation) {
          return {
            conversationId: conversation.conversationId,
            startedAt: conversation.startedAt,
            lastActivity: conversation.lastActivity,
            messageCount: conversation.messages.length,
            currentIntent: conversation.currentIntent,
            lastMessage: conversation.messages[conversation.messages.length - 1]?.messageText || null,
          };
        }
        return null;
      })
    );

    const validConversations = conversationDetails.filter(conv => conv !== null);

    logInfo('Active conversations retrieved', {
      userId,
      conversationCount: validConversations.length,
    });

    res.json({
      success: true,
      data: {
        conversations: validConversations,
        total: validConversations.length,
      },
      message: 'Active conversations retrieved successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'GET /chat/conversations',
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve conversations';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CONVERSATIONS_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * DELETE /chat/conversations/:conversationId
 * End a conversation
 */
router.delete('/conversations/:conversationId', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const conversationId = req.params['conversationId'];
    const userId = req.user!.user_id;

    if (!conversationId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_CONVERSATION_ID',
        message: 'Conversation ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Get conversation to verify ownership
    const conversation = await conversationService.getConversation(conversationId);
    if (!conversation) {
      res.status(404).json({
        success: false,
        error: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Check if user owns this conversation
    if (conversation.userId !== userId && req.user!.role !== 'admin' && req.user!.role !== 'it_manager') {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this conversation',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    await conversationService.endConversation(conversationId);

    logInfo('Conversation ended', {
      conversationId,
      userId,
    });

    res.json({
      success: true,
      message: 'Conversation ended successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'DELETE /chat/conversations/:conversationId',
      conversationId: req.params['conversationId'],
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to end conversation';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CONVERSATION_END_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;