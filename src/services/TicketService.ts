// Remove unused imports
import { ticketRepository } from '../repositories';
import { withTransaction } from '../database/connection';
import { 
  Ticket, 
  CreateTicketRequest, 
  UpdateTicketRequest, 
  TicketFilters 
} from '../types/database';
import { IntentClassification } from '../types/ai';
import { 
  validate, 
  createTicketSchema, 
  updateTicketSchema, 
  ticketFiltersSchema 
} from '../validation';
import { AuditService } from './AuditService';
import { RoutingService } from './RoutingService';
import { TicketUpdateData } from './WebSocketService';
import { cacheService } from './CacheService';

export class TicketServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'TicketServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class TicketService {
  private auditService: AuditService;
  private routingService: RoutingService;
  private webSocketService?: any; // Will be injected to avoid circular dependency

  constructor() {
    this.auditService = new AuditService();
    this.routingService = new RoutingService();
  }

  /**
   * Set WebSocket service for real-time updates
   */
  setWebSocketService(webSocketService: any): void {
    this.webSocketService = webSocketService;
  }
  /**
   * Create a new ticket with validation, routing, and audit logging
   */
  async createTicket(
    ticketData: CreateTicketRequest, 
    userId?: string, 
    intentClassification?: IntentClassification
  ): Promise<Ticket> {
    try {
      // Validate input data
      const validatedData = validate(ticketData, createTicketSchema);

      // Apply intelligent routing
      const routing = await this.routingService.routeTicket(validatedData, intentClassification);
      const routedTicketData = {
        ...validatedData,
        category: routing.category,
        assigned_team: routing.assignedTeam,
        priority: routing.priority
      };

      // Create ticket within transaction
      return await withTransaction(async (trx) => {
        const ticket = await ticketRepository.createTicket(routedTicketData, trx);
        
        if (!ticket) {
          throw new TicketServiceError(
            'Failed to create ticket',
            'TICKET_CREATION_FAILED',
            500
          );
        }

        // Log ticket creation
        if (userId) {
          try {
            await this.auditService.logTicketCreated(
              ticket.ticket_id,
              userId,
              {
                source: ticket.source,
                subject: ticket.subject,
                description: ticket.description,
                priority: ticket.priority,
                category: ticket.category,
                assigned_team: ticket.assigned_team,
              },
              trx
            );
          } catch (auditError) {
            // Log audit error but don't fail the ticket creation
            console.error('Failed to log ticket creation:', auditError);
          }
        }

        // Cache the newly created ticket
        await cacheService.cacheTicket(ticket);

        return ticket;
      });
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to create ticket: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_CREATION_ERROR',
        500
      );
    }
  }

  /**
   * Get a ticket by ID with caching
   */
  async getTicket(ticketId: string): Promise<Ticket> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new TicketServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      // Try to get from cache first
      const cachedTicket = await cacheService.getCachedTicket(ticketId);
      if (cachedTicket) {
        return cachedTicket;
      }

      const ticket = await ticketRepository.findById(ticketId);
      
      if (!ticket) {
        throw new TicketServiceError(
          `Ticket with ID ${ticketId} not found`,
          'TICKET_NOT_FOUND',
          404
        );
      }

      // Cache the ticket for future requests
      await cacheService.cacheTicket(ticket);

      return ticket;
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to retrieve ticket: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Update a ticket with validation and audit logging
   */
  async updateTicket(ticketId: string, updateData: UpdateTicketRequest, userId?: string): Promise<Ticket> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new TicketServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      // Validate input data
      const validatedData = validate(updateData, updateTicketSchema);

      return await withTransaction(async (trx) => {
        // Check if ticket exists
        const existingTicket = await ticketRepository.findById(ticketId, trx);
        if (!existingTicket) {
          throw new TicketServiceError(
            `Ticket with ID ${ticketId} not found`,
            'TICKET_NOT_FOUND',
            404
          );
        }

        // Update ticket
        const updatedTicket = await ticketRepository.update(ticketId, validatedData, trx);
        
        if (!updatedTicket) {
          throw new TicketServiceError(
            'Failed to update ticket',
            'TICKET_UPDATE_FAILED',
            500
          );
        }

        // Log ticket update
        if (userId) {
          try {
            // Create old and new values objects for audit
            const oldValues: Record<string, any> = {};
            const newValues: Record<string, any> = {};
            
            Object.keys(validatedData).forEach(key => {
              if (key in existingTicket && key in updatedTicket) {
                oldValues[key] = (existingTicket as any)[key];
                newValues[key] = (updatedTicket as any)[key];
              }
            });

            await this.auditService.logTicketUpdated(
              ticketId,
              userId,
              oldValues,
              newValues,
              trx
            );
          } catch (auditError) {
            // Log audit error but don't fail the ticket update
            console.error('Failed to log ticket update:', auditError);
          }
        }

        // Invalidate caches and cache updated ticket
        await cacheService.invalidateTicketCaches(ticketId, userId);
        await cacheService.cacheTicket(updatedTicket);

        // Broadcast real-time update via WebSocket
        if (this.webSocketService && userId) {
          try {
            const updateData: TicketUpdateData = {
              ticketId,
              status: updatedTicket.status,
              priority: updatedTicket.priority,
              assignedTeam: updatedTicket.assigned_team,
              updatedBy: userId,
              timestamp: new Date(),
            };
            this.webSocketService.broadcastTicketUpdate(updateData);
          } catch (wsError) {
            // Log WebSocket error but don't fail the ticket update
            console.error('Failed to broadcast ticket update:', wsError);
          }
        }

        return updatedTicket;
      });
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to update ticket: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Delete a ticket with audit logging
   */
  async deleteTicket(ticketId: string, userId?: string): Promise<boolean> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new TicketServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      return await withTransaction(async (trx) => {
        // Check if ticket exists
        const existingTicket = await ticketRepository.findById(ticketId, trx);
        if (!existingTicket) {
          throw new TicketServiceError(
            `Ticket with ID ${ticketId} not found`,
            'TICKET_NOT_FOUND',
            404
          );
        }

        // Log ticket deletion before deleting
        if (userId) {
          try {
            await this.auditService.logTicketDeleted(
              ticketId,
              userId,
              {
                source: existingTicket.source,
                subject: existingTicket.subject,
                description: existingTicket.description,
                status: existingTicket.status,
                priority: existingTicket.priority,
                category: existingTicket.category,
                assigned_team: existingTicket.assigned_team,
              },
              trx
            );
          } catch (auditError) {
            // Log audit error but don't fail the ticket deletion
            console.error('Failed to log ticket deletion:', auditError);
          }
        }

        // Delete ticket
        const deleted = await ticketRepository.delete(ticketId, trx);
        
        if (!deleted) {
          throw new TicketServiceError(
            'Failed to delete ticket',
            'TICKET_DELETION_FAILED',
            500
          );
        }

        // Invalidate caches after deletion
        await cacheService.invalidateTicketCaches(ticketId, userId);

        return deleted;
      });
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to delete ticket: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_DELETION_ERROR',
        500
      );
    }
  }

  /**
   * Get tickets for a user with filtering and pagination (with caching)
   */
  async getUserTickets(
    userId: string, 
    filters?: TicketFilters
  ): Promise<{ data: Ticket[]; total: number; limit: number; offset: number }> {
    try {
      if (!userId || typeof userId !== 'string') {
        throw new TicketServiceError(
          'Invalid user ID provided',
          'INVALID_USER_ID',
          400
        );
      }

      // Validate filters if provided
      const validatedFilters = filters ? validate(filters, ticketFiltersSchema) : undefined;

      // Try to get from cache first
      const cachedResult = await cacheService.getCachedUserTickets(userId, validatedFilters);
      if (cachedResult) {
        return cachedResult;
      }

      const result = await ticketRepository.getUserTickets(userId, validatedFilters);
      
      // Cache the result
      await cacheService.cacheUserTickets(userId, result, validatedFilters);
      
      return result;
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to retrieve user tickets: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'USER_TICKETS_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Update ticket status with audit logging
   */
  async updateTicketStatus(
    ticketId: string, 
    status: 'open' | 'assigned' | 'resolved' | 'closed',
    userId?: string
  ): Promise<Ticket> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new TicketServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      const validStatuses = ['open', 'assigned', 'resolved', 'closed'];
      if (!validStatuses.includes(status)) {
        throw new TicketServiceError(
          `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
          'INVALID_STATUS',
          400
        );
      }

      return await withTransaction(async (trx) => {
        // Check if ticket exists
        const existingTicket = await ticketRepository.findById(ticketId, trx);
        if (!existingTicket) {
          throw new TicketServiceError(
            `Ticket with ID ${ticketId} not found`,
            'TICKET_NOT_FOUND',
            404
          );
        }

        // Update status
        const updatedTicket = await ticketRepository.updateStatus(ticketId, status, trx);
        
        if (!updatedTicket) {
          throw new TicketServiceError(
            'Failed to update ticket status',
            'STATUS_UPDATE_FAILED',
            500
          );
        }

        // Log status change
        if (userId && existingTicket.status !== status) {
          try {
            await this.auditService.logTicketStatusChanged(
              ticketId,
              userId,
              existingTicket.status,
              status,
              trx
            );
          } catch (auditError) {
            // Log audit error but don't fail the status update
            console.error('Failed to log status change:', auditError);
          }
        }

        // Invalidate caches and cache updated ticket
        await cacheService.invalidateTicketCaches(ticketId, existingTicket.user_id);
        await cacheService.cacheTicket(updatedTicket);

        // Broadcast real-time status update via WebSocket
        if (this.webSocketService && userId && existingTicket.status !== status) {
          try {
            const updateData: TicketUpdateData = {
              ticketId,
              status: updatedTicket.status,
              priority: updatedTicket.priority,
              assignedTeam: updatedTicket.assigned_team,
              updatedBy: userId,
              timestamp: new Date(),
            };
            this.webSocketService.broadcastTicketUpdate(updateData);
          } catch (wsError) {
            // Log WebSocket error but don't fail the status update
            console.error('Failed to broadcast status update:', wsError);
          }
        }

        return updatedTicket;
      });
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to update ticket status: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'STATUS_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Assign ticket to a team with audit logging
   */
  async assignTicket(ticketId: string, teamId: string, userId?: string): Promise<Ticket> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new TicketServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      if (!teamId || typeof teamId !== 'string') {
        throw new TicketServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      return await withTransaction(async (trx) => {
        // Check if ticket exists
        const existingTicket = await ticketRepository.findById(ticketId, trx);
        if (!existingTicket) {
          throw new TicketServiceError(
            `Ticket with ID ${ticketId} not found`,
            'TICKET_NOT_FOUND',
            404
          );
        }

        // Assign to team
        const assignedTicket = await ticketRepository.assignToTeam(ticketId, teamId, trx);
        
        if (!assignedTicket) {
          throw new TicketServiceError(
            'Failed to assign ticket to team',
            'TICKET_ASSIGNMENT_FAILED',
            500
          );
        }

        // Log ticket assignment
        if (userId) {
          try {
            await this.auditService.logTicketAssigned(
              ticketId,
              userId,
              existingTicket.assigned_team,
              teamId,
              trx
            );
          } catch (auditError) {
            // Log audit error but don't fail the assignment
            console.error('Failed to log ticket assignment:', auditError);
          }
        }

        // Invalidate caches and cache updated ticket
        await cacheService.invalidateTicketCaches(ticketId, existingTicket.user_id);
        await cacheService.cacheTicket(assignedTicket);

        return assignedTicket;
      });
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to assign ticket: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_ASSIGNMENT_ERROR',
        500
      );
    }
  }

  /**
   * Check if a ticket exists
   */
  async ticketExists(ticketId: string): Promise<boolean> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        return false;
      }

      return await ticketRepository.exists(ticketId);
    } catch (error) {
      throw new TicketServiceError(
        `Failed to check ticket existence: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_EXISTENCE_CHECK_ERROR',
        500
      );
    }
  }

  /**
   * Search tickets by text with filtering and pagination (with caching)
   */
  async searchTickets(
    searchTerm: string,
    filters?: TicketFilters
  ): Promise<{ data: Ticket[]; total: number; searchTerm: string }> {
    try {
      if (!searchTerm || typeof searchTerm !== 'string' || searchTerm.trim().length === 0) {
        throw new TicketServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        );
      }

      // Validate filters if provided
      const validatedFilters = filters ? validate(filters, ticketFiltersSchema) : undefined;

      const trimmedSearchTerm = searchTerm.trim();

      // Try to get from cache first
      const cachedResults = await cacheService.getCachedSearchResults(trimmedSearchTerm, validatedFilters);
      if (cachedResults) {
        return {
          data: cachedResults,
          total: cachedResults.length,
          searchTerm: trimmedSearchTerm,
        };
      }

      // Perform search
      const results = await ticketRepository.searchTickets(trimmedSearchTerm, validatedFilters);
      
      // Cache the search results
      await cacheService.cacheSearchResults(trimmedSearchTerm, validatedFilters || {}, results);
      
      return {
        data: results,
        total: results.length,
        searchTerm: trimmedSearchTerm,
      };
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to search tickets: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_SEARCH_ERROR',
        500
      );
    }
  }

  /**
   * Get tickets with advanced filtering and full-text search
   */
  async getTicketsWithFilters(
    filters: TicketFilters & { searchTerm?: string }
  ): Promise<{ data: Ticket[]; total: number; limit: number; offset: number }> {
    try {
      // Validate filters
      const { searchTerm, ...ticketFilters } = filters;
      const validatedFilters = validate(ticketFilters, ticketFiltersSchema);

      if (searchTerm && searchTerm.trim().length > 0) {
        // Use search functionality if search term is provided
        const searchResults = await this.searchTickets(searchTerm, validatedFilters);
        
        // Apply pagination to search results
        const limit = validatedFilters.limit || 20;
        const offset = validatedFilters.offset || 0;
        const paginatedData = searchResults.data.slice(offset, offset + limit);
        
        return {
          data: paginatedData,
          total: searchResults.total,
          limit,
          offset,
        };
      } else {
        // Use regular filtering without search
        return await ticketRepository.findPaginated(
          validatedFilters,
          validatedFilters.limit,
          validatedFilters.offset,
          'created_at',
          'desc'
        );
      }
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to retrieve tickets with filters: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'FILTERED_TICKETS_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get tickets assigned to a specific team with filtering
   */
  async getTeamTickets(
    teamId: string,
    filters?: Omit<TicketFilters, 'assigned_team'>
  ): Promise<Ticket[]> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        throw new TicketServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      // Validate filters if provided
      const validatedFilters = filters ? validate(filters, ticketFiltersSchema) : undefined;

      return await ticketRepository.getTeamTickets(teamId, validatedFilters);
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to retrieve team tickets: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_TICKETS_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Find tickets by external system ID
   */
  async findTicketByExternalId(
    externalSystem: 'glpi' | 'solman',
    externalId: string
  ): Promise<Ticket | null> {
    try {
      if (!externalSystem || !['glpi', 'solman'].includes(externalSystem)) {
        throw new TicketServiceError(
          'Invalid external system. Must be "glpi" or "solman"',
          'INVALID_EXTERNAL_SYSTEM',
          400
        );
      }

      if (!externalId || typeof externalId !== 'string') {
        throw new TicketServiceError(
          'Invalid external ID provided',
          'INVALID_EXTERNAL_ID',
          400
        );
      }

      return await ticketRepository.findByExternalId(externalSystem, externalId);
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to find ticket by external ID: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'EXTERNAL_TICKET_SEARCH_ERROR',
        500
      );
    }
  }

  /**
   * Advanced search with multiple criteria
   */
  async advancedSearch(
    criteria: {
      searchTerm?: string;
      exactPhrase?: string;
      excludeWords?: string[];
      userIds?: string[];
      categories?: string[];
      priorities?: string[];
      statuses?: string[];
      teams?: string[];
      dateRange?: { start: Date; end: Date };
    },
    pagination?: { limit: number; offset: number }
  ): Promise<{ data: Ticket[]; total: number; limit?: number; offset?: number }> {
    try {
      // Validate pagination
      if (pagination) {
        if (pagination.limit < 1 || pagination.limit > 100) {
          throw new TicketServiceError(
            'Limit must be between 1 and 100',
            'INVALID_PAGINATION_LIMIT',
            400
          );
        }
        if (pagination.offset < 0) {
          throw new TicketServiceError(
            'Offset must be non-negative',
            'INVALID_PAGINATION_OFFSET',
            400
          );
        }
      }

      // Validate arrays
      const arrayFields = ['userIds', 'categories', 'priorities', 'statuses', 'teams', 'excludeWords'];
      arrayFields.forEach(field => {
        const value = criteria[field as keyof typeof criteria];
        if (value && (!Array.isArray(value) || value.some(item => typeof item !== 'string'))) {
          throw new TicketServiceError(
            `${field} must be an array of strings`,
            'INVALID_SEARCH_CRITERIA',
            400
          );
        }
      });

      // Validate date range
      if (criteria.dateRange) {
        if (!(criteria.dateRange.start instanceof Date) || !(criteria.dateRange.end instanceof Date)) {
          throw new TicketServiceError(
            'Date range must contain valid Date objects',
            'INVALID_DATE_RANGE',
            400
          );
        }
        if (criteria.dateRange.start >= criteria.dateRange.end) {
          throw new TicketServiceError(
            'Start date must be before end date',
            'INVALID_DATE_RANGE',
            400
          );
        }
      }

      const result = await ticketRepository.advancedSearch(criteria, pagination);
      
      const response: { data: Ticket[]; total: number; limit?: number; offset?: number } = {
        ...result,
      };
      
      if (pagination?.limit !== undefined) {
        response.limit = pagination.limit;
      }
      
      if (pagination?.offset !== undefined) {
        response.offset = pagination.offset;
      }
      
      return response;
    } catch (error) {
      if (error instanceof TicketServiceError) {
        throw error;
      }
      
      throw new TicketServiceError(
        `Failed to perform advanced search: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ADVANCED_SEARCH_ERROR',
        500
      );
    }
  }

  /**
   * Get audit trail for a ticket
   */
  async getTicketAuditTrail(
    ticketId: string,
    limit?: number,
    offset?: number
  ): Promise<{ data: any[]; total: number; limit?: number; offset?: number }> {
    try {
      return await this.auditService.getTicketAuditTrail(ticketId, limit, offset);
    } catch (error) {
      throw new TicketServiceError(
        `Failed to retrieve ticket audit trail: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'AUDIT_TRAIL_ERROR',
        500
      );
    }
  }

  /**
   * Get ticket statistics (with caching)
   */
  async getTicketStats(): Promise<{
    total: number;
    open: number;
    assigned: number;
    resolved: number;
    closed: number;
    byPriority: Record<string, number>;
  }> {
    try {
      // Try to get from cache first
      const cachedStats = await cacheService.getCachedTicketStats();
      if (cachedStats) {
        return cachedStats;
      }

      const stats = await ticketRepository.getTicketStats();
      
      // Cache the statistics
      await cacheService.cacheTicketStats(stats);
      
      return stats;
    } catch (error) {
      throw new TicketServiceError(
        `Failed to retrieve ticket statistics: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TICKET_STATS_ERROR',
        500
      );
    }
  }

  /**
   * Bulk update multiple tickets
   */
  async bulkUpdateTickets(
    ticketIds: string[],
    updates: UpdateTicketRequest,
    userId?: string
  ): Promise<{ successful: string[]; failed: { ticketId: string; error: string }[] }> {
    try {
      if (!ticketIds || !Array.isArray(ticketIds) || ticketIds.length === 0) {
        throw new TicketServiceError(
          'Ticket IDs array is required and must not be empty',
          'INVALID_TICKET_IDS',
          400
        );
      }

      if (!updates || typeof updates !== 'object') {
        throw new TicketServiceError(
          'Updates object is required',
          'INVALID_UPDATES',
          400
        );
      }

      // Validate update data
      const validatedUpdates = validate(updates, updateTicketSchema);

      const results = {
        successful: [] as string[],
        failed: [] as { ticketId: string; error: string }[]
      };

      // Process each ticket individually to handle partial failures
      for (const ticketId of ticketIds) {
        try {
          await this.updateTicket(ticketId, validatedUpdates, userId);
          results.successful.push(ticketId);
        } catch (error) {
          results.failed.push({
            ticketId,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      return results;
    } catch (error: any) {
      throw new TicketServiceError(
        `Failed to perform bulk update: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'BULK_UPDATE_ERROR',
        500
      );
    }
  }


}