import { Router, Response } from 'express';
import { TicketService } from '../services/TicketService';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { validateRequest } from '../validation/validator';
import { 
  createTicketSchema, 
  updateTicketSchema, 
  ticketFiltersSchema
} from '../validation/schemas';
import { logError, logInfo } from '../config/logger';
import { CreateTicketRequest, UpdateTicketRequest, TicketFilters } from '../types/database';

const router = Router();
const ticketService = new TicketService();

/**
 * POST /tickets
 * Create a new ticket
 */
router.post('/', authenticate, validateRequest({ body: createTicketSchema }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const ticketData: CreateTicketRequest = req.body;
    const userId = req.user!.user_id;

    // Ensure the user_id in the ticket matches the authenticated user (unless admin/manager)
    if (req.user!.role !== 'admin' && req.user!.role !== 'it_manager' && ticketData.user_id !== userId) {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Cannot create tickets for other users',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const ticket = await ticketService.createTicket(ticketData, userId);

    logInfo('Ticket created successfully', {
      ticket_id: ticket.ticket_id,
      user_id: userId,
      subject: ticket.subject,
      category: ticket.category,
      priority: ticket.priority,
    });

    res.status(201).json({
      success: true,
      data: { ticket },
      message: 'Ticket created successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /tickets',
      user_id: req.user?.user_id,
      body: req.body 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to create ticket';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TICKET_CREATION_ERROR',
      message,
      timestamp: new Date().toISOString(),
      ...(error.details && { details: error.details }),
    });
  }
});

/**
 * GET /tickets/:id
 * Get a specific ticket by ID
 */
router.get('/:id', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const ticketId = req.params['id'];
    if (!ticketId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TICKET_ID',
        message: 'Ticket ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }
    const ticket = await ticketService.getTicket(ticketId);

    // Check if user has access to this ticket
    const userId = req.user!.user_id;
    const userRole = req.user!.role;
    
    // Admins and IT managers can access all tickets
    // Regular users can only access their own tickets
    if (userRole !== 'admin' && userRole !== 'it_manager' && ticket.user_id !== userId) {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this ticket',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    logInfo('Ticket retrieved successfully', {
      ticket_id: ticketId,
      user_id: userId,
      ticket_owner: ticket.user_id,
    });

    res.json({
      success: true,
      data: { ticket },
      message: 'Ticket retrieved successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'GET /tickets/:id',
      ticket_id: req.params['id'],
      user_id: req.user?.user_id 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve ticket';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TICKET_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * PATCH /tickets/:id
 * Update a specific ticket
 */
router.patch('/:id', authenticate, validateRequest({ 
  body: updateTicketSchema 
}), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const ticketId = req.params['id'];
    if (!ticketId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TICKET_ID',
        message: 'Ticket ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }
    const updateData: UpdateTicketRequest = req.body;
    const userId = req.user!.user_id;

    // First check if ticket exists and user has access
    const existingTicket = await ticketService.getTicket(ticketId);
    const userRole = req.user!.role;
    
    // Check access permissions
    if (userRole !== 'admin' && userRole !== 'it_manager' && existingTicket.user_id !== userId) {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to update this ticket',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const updatedTicket = await ticketService.updateTicket(ticketId, updateData, userId);

    logInfo('Ticket updated successfully', {
      ticket_id: ticketId,
      user_id: userId,
      updated_fields: Object.keys(updateData),
    });

    res.json({
      success: true,
      data: { ticket: updatedTicket },
      message: 'Ticket updated successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'PATCH /tickets/:id',
      ticket_id: req.params['id'],
      user_id: req.user?.user_id,
      body: req.body 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to update ticket';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TICKET_UPDATE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /tickets/search
 * Search tickets with full-text search
 */
router.get('/search', authenticate, validateRequest({ 
  query: ticketFiltersSchema 
}), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.user_id;
    const userRole = req.user!.role;
    const filters: TicketFilters = req.query as any;

    // Regular users can only search their own tickets
    if (userRole !== 'admin' && userRole !== 'it_manager') {
      filters.user_id = userId;
    }

    const result = await ticketService.searchTickets(filters);

    logInfo('Tickets searched successfully', {
      user_id: userId,
      search_query: filters.search,
      total_results: result.total,
      filters: filters,
    });

    res.json({
      success: true,
      data: result,
      message: 'Tickets searched successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'GET /tickets/search',
      user_id: req.user?.user_id,
      query: req.query 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to search tickets';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TICKET_SEARCH_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * PATCH /tickets/bulk
 * Bulk update tickets
 */
router.patch('/bulk', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { ticket_ids, updates } = req.body;
    const userId = req.user!.user_id;
    const userRole = req.user!.role;

    if (!ticket_ids || !Array.isArray(ticket_ids) || ticket_ids.length === 0) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TICKET_IDS',
        message: 'ticket_ids must be a non-empty array',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (!updates || typeof updates !== 'object') {
      res.status(400).json({
        success: false,
        error: 'INVALID_UPDATES',
        message: 'updates object is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Check access permissions for all tickets
    for (const ticketId of ticket_ids) {
      const ticket = await ticketService.getTicket(ticketId);
      if (userRole !== 'admin' && userRole !== 'it_manager' && ticket.user_id !== userId) {
        res.status(403).json({
          success: false,
          error: 'ACCESS_DENIED',
          message: `Access denied to ticket ${ticketId}`,
          timestamp: new Date().toISOString(),
        });
        return;
      }
    }

    const results = await ticketService.bulkUpdateTickets(ticket_ids, updates, userId);

    logInfo('Bulk update completed successfully', {
      user_id: userId,
      ticket_count: ticket_ids.length,
      updated_fields: Object.keys(updates),
      successful_updates: results.successful.length,
      failed_updates: results.failed.length,
    });

    res.json({
      success: true,
      data: { results },
      message: `Bulk update completed: ${results.successful.length} successful, ${results.failed.length} failed`,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'PATCH /tickets/bulk',
      user_id: req.user?.user_id,
      body: req.body 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to perform bulk update';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'BULK_UPDATE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /tickets/user/:userId
 * Get tickets for a specific user with filtering and pagination
 */
router.get('/user/:userId', authenticate, validateRequest({ 
  query: ticketFiltersSchema 
}), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const requestedUserId = req.params['userId'];
    if (!requestedUserId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_USER_ID',
        message: 'User ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }
    const currentUserId = req.user!.user_id;
    const userRole = req.user!.role;
    
    // Check if user can access the requested user's tickets
    if (userRole !== 'admin' && userRole !== 'it_manager' && requestedUserId !== currentUserId) {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to other user tickets',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const filters: TicketFilters = req.query as any;
    const result = await ticketService.getUserTickets(requestedUserId, filters);

    logInfo('User tickets retrieved successfully', {
      requested_user_id: requestedUserId,
      current_user_id: currentUserId,
      total_tickets: result.total,
      filters: filters,
    });

    res.json({
      success: true,
      data: result,
      message: 'User tickets retrieved successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'GET /tickets/user/:userId',
      requested_user_id: req.params['userId'],
      current_user_id: req.user?.user_id,
      query: req.query 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve user tickets';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'USER_TICKETS_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /tickets/:id/comments
 * Get comments for a specific ticket
 */
router.get('/:id/comments', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const ticketId = req.params['id'];
    if (!ticketId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TICKET_ID',
        message: 'Ticket ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Check if user has access to this ticket
    const ticket = await ticketService.getTicket(ticketId);
    const userId = req.user!.user_id;
    const userRole = req.user!.role;
    
    if (userRole !== 'admin' && userRole !== 'it_manager' && ticket.user_id !== userId) {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this ticket',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Mock comments for now - in production this would come from database
    const mockComments = [
      {
        comment_id: '1',
        ticket_id: ticketId,
        user_id: 'tech@powergrid.com',
        comment_text: 'I have reviewed the issue and will begin diagnosis shortly.',
        is_internal: false,
        created_at: new Date(Date.now() - 3600000).toISOString(),
        updated_at: new Date(Date.now() - 3600000).toISOString(),
      },
      {
        comment_id: '2',
        ticket_id: ticketId,
        user_id: 'admin@powergrid.com',
        comment_text: 'Internal note: This appears to be related to the recent hardware upgrade.',
        is_internal: true,
        created_at: new Date(Date.now() - 1800000).toISOString(),
        updated_at: new Date(Date.now() - 1800000).toISOString(),
      },
    ];

    res.json({
      success: true,
      data: { comments: mockComments },
      message: 'Comments retrieved successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'GET /tickets/:id/comments',
      ticket_id: req.params['id'],
      user_id: req.user?.user_id 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve comments';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'COMMENTS_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /tickets/:id/comments
 * Add a comment to a specific ticket
 */
router.post('/:id/comments', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const ticketId = req.params['id'];
    if (!ticketId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TICKET_ID',
        message: 'Ticket ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const { comment_text, is_internal = false } = req.body;
    
    if (!comment_text || typeof comment_text !== 'string' || comment_text.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: 'INVALID_COMMENT',
        message: 'Comment text is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Check if user has access to this ticket
    const ticket = await ticketService.getTicket(ticketId);
    const userId = req.user!.user_id;
    const userRole = req.user!.role;
    
    if (userRole !== 'admin' && userRole !== 'it_manager' && ticket.user_id !== userId) {
      res.status(403).json({
        success: false,
        error: 'ACCESS_DENIED',
        message: 'Access denied to this ticket',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Mock comment creation - in production this would save to database
    const newComment = {
      comment_id: Date.now().toString(),
      ticket_id: ticketId,
      user_id: userId,
      comment_text: comment_text.trim(),
      is_internal: Boolean(is_internal),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    logInfo('Comment added successfully', {
      ticket_id: ticketId,
      user_id: userId,
      is_internal: is_internal,
      comment_length: comment_text.length,
    });

    res.status(201).json({
      success: true,
      data: { comment: newComment },
      message: 'Comment added successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /tickets/:id/comments',
      ticket_id: req.params['id'],
      user_id: req.user?.user_id,
      body: req.body 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to add comment';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'COMMENT_CREATION_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;