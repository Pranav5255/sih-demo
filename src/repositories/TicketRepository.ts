import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';
import { Ticket, CreateTicketRequest, TicketFilters, TABLE_NAMES } from '../types/database';

export class TicketRepository extends BaseRepository<Ticket> {
  constructor() {
    super(TABLE_NAMES.TICKETS);
  }

  protected getIdColumn(): string {
    return 'ticket_id';
  }

  /**
   * Create a new ticket
   */
  async createTicket(ticketData: CreateTicketRequest, trx?: Knex.Transaction): Promise<Ticket> {
    const data = {
      ...ticketData,
      status: 'open' as const,
      priority: ticketData.priority || 'medium' as const,
    };
    
    return this.create(data, trx);
  }

  /**
   * Get tickets for a specific user with filters
   */
  async getUserTickets(
    userId: string,
    filters?: TicketFilters,
    trx?: Knex.Transaction
  ): Promise<{ data: Ticket[]; total: number; limit: number; offset: number }> {
    const baseFilters = { user_id: userId };
    const combinedFilters = { ...baseFilters, ...filters };
    
    // Remove pagination params from filters
    const { limit = 20, offset = 0, created_after, created_before, ...dbFilters } = combinedFilters;
    
    let query = this.query(trx).where('user_id', userId);
    
    // Apply filters
    Object.entries(dbFilters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && key !== 'user_id') {
        query = query.where(key, value);
      }
    });
    
    // Apply date range filters
    if (created_after) {
      query = query.where('created_at', '>=', created_after);
    }
    if (created_before) {
      query = query.where('created_at', '<=', created_before);
    }
    
    // Get total count
    const totalQuery = query.clone();
    const totalResult = await totalQuery.count('* as count').first();
    const total = parseInt(totalResult?.count as string) || 0;
    
    // Get paginated data
    const data = await query
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);
    
    return {
      data,
      total,
      limit,
      offset,
    };
  }

  /**
   * Get tickets assigned to a specific team
   */
  async getTeamTickets(
    teamId: string,
    filters?: Omit<TicketFilters, 'assigned_team'>,
    trx?: Knex.Transaction
  ): Promise<Ticket[]> {
    const combinedFilters = { assigned_team: teamId, ...filters };
    const { limit, offset, created_after, created_before, ...dbFilters } = combinedFilters;
    
    let query = this.query(trx);
    
    // Apply filters
    Object.entries(dbFilters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        query = query.where(key, value);
      }
    });
    
    // Apply date range filters
    if (created_after) {
      query = query.where('created_at', '>=', created_after);
    }
    if (created_before) {
      query = query.where('created_at', '<=', created_before);
    }
    
    return query.orderBy('created_at', 'desc');
  }

  /**
   * Update ticket status
   */
  async updateStatus(
    ticketId: string,
    status: 'open' | 'assigned' | 'resolved' | 'closed',
    trx?: Knex.Transaction
  ): Promise<Ticket | null> {
    const updateData: Partial<Ticket> = { status };
    
    // Set resolved_at or closed_at timestamps
    if (status === 'resolved') {
      updateData.resolved_at = new Date();
    } else if (status === 'closed') {
      updateData.closed_at = new Date();
    }
    
    return this.update(ticketId, updateData, trx);
  }

  /**
   * Assign ticket to a team
   */
  async assignToTeam(
    ticketId: string,
    teamId: string,
    trx?: Knex.Transaction
  ): Promise<Ticket | null> {
    return this.update(ticketId, { 
      assigned_team: teamId,
      status: 'assigned' as const 
    }, trx);
  }

  /**
   * Find tickets by external system ID
   */
  async findByExternalId(
    externalSystem: 'glpi' | 'solman',
    externalId: string,
    trx?: Knex.Transaction
  ): Promise<Ticket | null> {
    const column = externalSystem === 'glpi' ? 'external_glpi_id' : 'external_solman_id';
    const result = await this.query(trx).where(column, externalId).first();
    return result || null;
  }

  /**
   * Search tickets by text (subject and description) with PostgreSQL full-text search
   */
  async searchTickets(
    searchTerm: string,
    filters?: TicketFilters,
    trx?: Knex.Transaction
  ): Promise<Ticket[]> {
    let query = this.query(trx);
    
    // Apply full-text search using PostgreSQL's text search capabilities
    // First try full-text search, fallback to ILIKE for broader matching
    const searchWords = searchTerm.split(/\s+/).filter(word => word.length > 0);
    
    if (searchWords.length > 0) {
      query = query.where(function() {
        // Full-text search using to_tsvector and plainto_tsquery
        this.whereRaw(
          "to_tsvector('english', subject || ' ' || description) @@ plainto_tsquery('english', ?)",
          [searchTerm]
        )
        // Fallback to ILIKE for partial matches
        .orWhere(function() {
          searchWords.forEach(word => {
            this.where('subject', 'ILIKE', `%${word}%`)
                .orWhere('description', 'ILIKE', `%${word}%`);
          });
        });
      });
    }
    
    // Apply additional filters
    if (filters) {
      const { limit, offset, created_after, created_before, ...dbFilters } = filters;
      
      Object.entries(dbFilters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          query = query.where(key, value);
        }
      });
      
      if (created_after) {
        query = query.where('created_at', '>=', created_after);
      }
      if (created_before) {
        query = query.where('created_at', '<=', created_before);
      }
      
      // Apply pagination if specified
      if (limit) {
        query = query.limit(limit);
      }
      if (offset) {
        query = query.offset(offset);
      }
    }
    
    // Order by relevance (full-text search rank) then by creation date
    return query.orderByRaw(
      "ts_rank(to_tsvector('english', subject || ' ' || description), plainto_tsquery('english', ?)) DESC, created_at DESC",
      [searchTerm]
    );
  }

  /**
   * Advanced search with multiple criteria and ranking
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
    pagination?: { limit: number; offset: number },
    trx?: Knex.Transaction
  ): Promise<{ data: Ticket[]; total: number }> {
    let query = this.query(trx);
    let countQuery = this.query(trx);
    
    // Apply search criteria
    if (criteria.searchTerm) {
      const searchCondition = function(this: any) {
        this.whereRaw(
          "to_tsvector('english', subject || ' ' || description) @@ plainto_tsquery('english', ?)",
          [criteria.searchTerm]
        );
      };
      query = query.where(searchCondition);
      countQuery = countQuery.where(searchCondition);
    }
    
    if (criteria.exactPhrase) {
      const phraseCondition = function(this: any) {
        this.where('subject', 'ILIKE', `%${criteria.exactPhrase}%`)
            .orWhere('description', 'ILIKE', `%${criteria.exactPhrase}%`);
      };
      query = query.where(phraseCondition);
      countQuery = countQuery.where(phraseCondition);
    }
    
    if (criteria.excludeWords && criteria.excludeWords.length > 0) {
      criteria.excludeWords.forEach(word => {
        const excludeCondition = function(this: any) {
          this.where('subject', 'NOT ILIKE', `%${word}%`)
              .where('description', 'NOT ILIKE', `%${word}%`);
        };
        query = query.where(excludeCondition);
        countQuery = countQuery.where(excludeCondition);
      });
    }
    
    // Apply filters
    if (criteria.userIds && criteria.userIds.length > 0) {
      query = query.whereIn('user_id', criteria.userIds);
      countQuery = countQuery.whereIn('user_id', criteria.userIds);
    }
    
    if (criteria.categories && criteria.categories.length > 0) {
      query = query.whereIn('category', criteria.categories);
      countQuery = countQuery.whereIn('category', criteria.categories);
    }
    
    if (criteria.priorities && criteria.priorities.length > 0) {
      query = query.whereIn('priority', criteria.priorities);
      countQuery = countQuery.whereIn('priority', criteria.priorities);
    }
    
    if (criteria.statuses && criteria.statuses.length > 0) {
      query = query.whereIn('status', criteria.statuses);
      countQuery = countQuery.whereIn('status', criteria.statuses);
    }
    
    if (criteria.teams && criteria.teams.length > 0) {
      query = query.whereIn('assigned_team', criteria.teams);
      countQuery = countQuery.whereIn('assigned_team', criteria.teams);
    }
    
    if (criteria.dateRange) {
      query = query.whereBetween('created_at', [criteria.dateRange.start, criteria.dateRange.end]);
      countQuery = countQuery.whereBetween('created_at', [criteria.dateRange.start, criteria.dateRange.end]);
    }
    
    // Get total count
    const totalResult = await countQuery.count('* as count').first();
    const total = parseInt(totalResult?.count as string) || 0;
    
    // Apply pagination and ordering
    if (criteria.searchTerm) {
      query = query.orderByRaw(
        "ts_rank(to_tsvector('english', subject || ' ' || description), plainto_tsquery('english', ?)) DESC, created_at DESC",
        [criteria.searchTerm]
      );
    } else {
      query = query.orderBy('created_at', 'desc');
    }
    
    if (pagination) {
      query = query.limit(pagination.limit).offset(pagination.offset);
    }
    
    const data = await query;
    
    return { data, total };
  }

  /**
   * Get ticket statistics
   */
  async getTicketStats(trx?: Knex.Transaction): Promise<{
    total: number;
    open: number;
    assigned: number;
    resolved: number;
    closed: number;
    byPriority: Record<string, number>;
  }> {
    const query = this.query(trx);
    
    const [totalResult, statusResults, priorityResults] = await Promise.all([
      query.clone().count('* as count').first(),
      query.clone().select('status').count('* as count').groupBy('status'),
      query.clone().select('priority').count('* as count').groupBy('priority'),
    ]);
    
    const total = parseInt(totalResult?.count as string) || 0;
    
    const statusCounts = statusResults.reduce((acc: Record<string, number>, row: any) => {
      acc[row.status] = parseInt(row.count as string);
      return acc;
    }, {} as Record<string, number>);
    
    const priorityCounts = priorityResults.reduce((acc: Record<string, number>, row: any) => {
      acc[row.priority] = parseInt(row.count as string);
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total,
      open: statusCounts.open || 0,
      assigned: statusCounts.assigned || 0,
      resolved: statusCounts.resolved || 0,
      closed: statusCounts.closed || 0,
      byPriority: priorityCounts,
    };
  }
}