import { auditLogRepository } from '../repositories';
import { AuditLog } from '../types/database';
import { Knex } from 'knex';

export class AuditServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'AuditServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class AuditService {
  /**
   * Log a ticket operation
   */
  async logTicketOperation(
    ticketId: string,
    userId: string,
    action: string,
    oldValues?: Record<string, any>,
    newValues?: Record<string, any>,
    notes?: string,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new AuditServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      if (!userId || typeof userId !== 'string') {
        throw new AuditServiceError(
          'Invalid user ID provided',
          'INVALID_USER_ID',
          400
        );
      }

      if (!action || typeof action !== 'string') {
        throw new AuditServiceError(
          'Invalid action provided',
          'INVALID_ACTION',
          400
        );
      }

      const auditLog = await auditLogRepository.logTicketAction(
        ticketId,
        userId,
        action,
        oldValues,
        newValues,
        notes,
        trx
      );

      return auditLog;
    } catch (error) {
      if (error instanceof AuditServiceError) {
        throw error;
      }
      
      throw new AuditServiceError(
        `Failed to log ticket operation: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'AUDIT_LOG_ERROR',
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
  ): Promise<{ data: AuditLog[]; total: number; limit?: number; offset?: number }> {
    try {
      if (!ticketId || typeof ticketId !== 'string') {
        throw new AuditServiceError(
          'Invalid ticket ID provided',
          'INVALID_TICKET_ID',
          400
        );
      }

      // Validate pagination parameters
      if (limit !== undefined && (limit < 1 || limit > 100)) {
        throw new AuditServiceError(
          'Limit must be between 1 and 100',
          'INVALID_LIMIT',
          400
        );
      }

      if (offset !== undefined && offset < 0) {
        throw new AuditServiceError(
          'Offset must be non-negative',
          'INVALID_OFFSET',
          400
        );
      }

      const result = await auditLogRepository.getTicketAuditTrail(
        ticketId,
        limit || 50,
        offset || 0
      );

      // For now, return the data directly since the repository doesn't return total count
      // This could be enhanced later to include total count
      const response: { data: AuditLog[]; total: number; limit?: number; offset?: number } = {
        data: result,
        total: result.length,
      };
      
      if (limit !== undefined) {
        response.limit = limit;
      }
      
      if (offset !== undefined) {
        response.offset = offset;
      }
      
      return response;
    } catch (error) {
      if (error instanceof AuditServiceError) {
        throw error;
      }
      
      throw new AuditServiceError(
        `Failed to retrieve audit trail: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'AUDIT_TRAIL_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get audit logs for a user
   */
  async getUserAuditLogs(
    userId: string,
    limit?: number,
    offset?: number
  ): Promise<{ data: AuditLog[]; total: number; limit?: number; offset?: number }> {
    try {
      if (!userId || typeof userId !== 'string') {
        throw new AuditServiceError(
          'Invalid user ID provided',
          'INVALID_USER_ID',
          400
        );
      }

      // Validate pagination parameters
      if (limit !== undefined && (limit < 1 || limit > 100)) {
        throw new AuditServiceError(
          'Limit must be between 1 and 100',
          'INVALID_LIMIT',
          400
        );
      }

      if (offset !== undefined && offset < 0) {
        throw new AuditServiceError(
          'Offset must be non-negative',
          'INVALID_OFFSET',
          400
        );
      }

      const result = await auditLogRepository.getUserAuditHistory(
        userId,
        limit || 50,
        offset || 0
      );

      // For now, return the data directly since the repository doesn't return total count
      const response: { data: AuditLog[]; total: number; limit?: number; offset?: number } = {
        data: result,
        total: result.length,
      };
      
      if (limit !== undefined) {
        response.limit = limit;
      }
      
      if (offset !== undefined) {
        response.offset = offset;
      }
      
      return response;
    } catch (error) {
      if (error instanceof AuditServiceError) {
        throw error;
      }
      
      throw new AuditServiceError(
        `Failed to retrieve user audit logs: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'USER_AUDIT_LOGS_ERROR',
        500
      );
    }
  }

  /**
   * Get audit statistics
   */
  async getAuditStatistics(
    startDate?: Date,
    endDate?: Date
  ): Promise<{
    totalActions: number;
    actionsByType: Record<string, number>;
    actionsByUser: Record<string, number>;
  }> {
    try {
      // Validate date range
      if (startDate && endDate && startDate >= endDate) {
        throw new AuditServiceError(
          'Start date must be before end date',
          'INVALID_DATE_RANGE',
          400
        );
      }

      const stats = await auditLogRepository.getAuditStats(startDate, endDate);
      
      return stats;
    } catch (error) {
      if (error instanceof AuditServiceError) {
        throw error;
      }
      
      throw new AuditServiceError(
        `Failed to retrieve audit statistics: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'AUDIT_STATISTICS_ERROR',
        500
      );
    }
  }

  /**
   * Search audit logs by action or notes
   */
  async searchAuditLogs(
    searchTerm: string,
    filters?: {
      ticketId?: string;
      userId?: string;
      action?: string;
      startDate?: Date;
      endDate?: Date;
    },
    limit?: number,
    offset?: number
  ): Promise<{ data: AuditLog[]; total: number; searchTerm: string }> {
    try {
      if (!searchTerm || typeof searchTerm !== 'string' || searchTerm.trim().length === 0) {
        throw new AuditServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        );
      }

      // Validate pagination parameters
      if (limit !== undefined && (limit < 1 || limit > 100)) {
        throw new AuditServiceError(
          'Limit must be between 1 and 100',
          'INVALID_LIMIT',
          400
        );
      }

      if (offset !== undefined && offset < 0) {
        throw new AuditServiceError(
          'Offset must be non-negative',
          'INVALID_OFFSET',
          400
        );
      }

      // Validate date range
      if (filters?.startDate && filters?.endDate && filters.startDate >= filters.endDate) {
        throw new AuditServiceError(
          'Start date must be before end date',
          'INVALID_DATE_RANGE',
          400
        );
      }

      // For now, use a simple search by action since searchAuditLogs doesn't exist
      // This could be enhanced later with full-text search
      const results = await auditLogRepository.getAuditLogsByAction(
        searchTerm.trim(),
        filters?.startDate,
        filters?.endDate
      );

      // Apply additional filters if provided
      let filteredResults = results;
      if (filters?.ticketId) {
        filteredResults = filteredResults.filter(log => log.ticket_id === filters.ticketId);
      }
      if (filters?.userId) {
        filteredResults = filteredResults.filter(log => log.user_id === filters.userId);
      }

      // Apply pagination
      const startIndex = offset || 0;
      const endIndex = startIndex + (limit || 50);
      const paginatedResults = filteredResults.slice(startIndex, endIndex);

      return {
        data: paginatedResults,
        total: paginatedResults.length,
        searchTerm: searchTerm.trim(),
      };
    } catch (error) {
      if (error instanceof AuditServiceError) {
        throw error;
      }
      
      throw new AuditServiceError(
        `Failed to search audit logs: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'AUDIT_SEARCH_ERROR',
        500
      );
    }
  }

  /**
   * Helper method to create audit log for ticket creation
   */
  async logTicketCreated(
    ticketId: string,
    userId: string,
    ticketData: Record<string, any>,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    return this.logTicketOperation(
      ticketId,
      userId,
      'TICKET_CREATED',
      undefined,
      ticketData,
      'Ticket created',
      trx
    );
  }

  /**
   * Helper method to create audit log for ticket updates
   */
  async logTicketUpdated(
    ticketId: string,
    userId: string,
    oldValues: Record<string, any>,
    newValues: Record<string, any>,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    return this.logTicketOperation(
      ticketId,
      userId,
      'TICKET_UPDATED',
      oldValues,
      newValues,
      'Ticket updated',
      trx
    );
  }

  /**
   * Helper method to create audit log for ticket status changes
   */
  async logTicketStatusChanged(
    ticketId: string,
    userId: string,
    oldStatus: string,
    newStatus: string,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    return this.logTicketOperation(
      ticketId,
      userId,
      'STATUS_CHANGED',
      { status: oldStatus },
      { status: newStatus },
      `Status changed from ${oldStatus} to ${newStatus}`,
      trx
    );
  }

  /**
   * Helper method to create audit log for ticket assignment
   */
  async logTicketAssigned(
    ticketId: string,
    userId: string,
    oldTeam: string | undefined,
    newTeam: string,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    return this.logTicketOperation(
      ticketId,
      userId,
      'TICKET_ASSIGNED',
      { assigned_team: oldTeam },
      { assigned_team: newTeam },
      `Ticket assigned to team: ${newTeam}`,
      trx
    );
  }

  /**
   * Helper method to create audit log for ticket deletion
   */
  async logTicketDeleted(
    ticketId: string,
    userId: string,
    ticketData: Record<string, any>,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    return this.logTicketOperation(
      ticketId,
      userId,
      'TICKET_DELETED',
      ticketData,
      undefined,
      'Ticket deleted',
      trx
    );
  }
}