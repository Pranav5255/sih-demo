import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';
import { AuditLog, TABLE_NAMES } from '../types/database';

export class AuditLogRepository extends BaseRepository<AuditLog> {
  constructor() {
    super(TABLE_NAMES.AUDIT_LOGS);
  }

  protected getIdColumn(): string {
    return 'audit_id';
  }

  /**
   * Log a ticket action
   */
  async logTicketAction(
    ticketId: string,
    userId: string,
    action: string,
    oldValues?: Record<string, any>,
    newValues?: Record<string, any>,
    notes?: string,
    trx?: Knex.Transaction
  ): Promise<AuditLog> {
    const auditData: Partial<AuditLog> = {
      ticket_id: ticketId,
      user_id: userId,
      action,
    };
    
    if (oldValues !== undefined) {
      auditData.old_values = oldValues;
    }
    
    if (newValues !== undefined) {
      auditData.new_values = newValues;
    }
    
    if (notes !== undefined) {
      auditData.notes = notes;
    }
    
    return this.create(auditData, trx);
  }

  /**
   * Get audit trail for a ticket
   */
  async getTicketAuditTrail(
    ticketId: string,
    limit = 50,
    offset = 0,
    trx?: Knex.Transaction
  ): Promise<AuditLog[]> {
    return this.query(trx)
      .where('ticket_id', ticketId)
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .offset(offset);
  }

  /**
   * Get user's audit history
   */
  async getUserAuditHistory(
    userId: string,
    limit = 100,
    offset = 0,
    trx?: Knex.Transaction
  ): Promise<AuditLog[]> {
    return this.query(trx)
      .where('user_id', userId)
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .offset(offset);
  }

  /**
   * Get audit logs by action type
   */
  async getAuditLogsByAction(
    action: string,
    startDate?: Date,
    endDate?: Date,
    trx?: Knex.Transaction
  ): Promise<AuditLog[]> {
    let query = this.query(trx).where('action', action);
    
    if (startDate) {
      query = query.where('timestamp', '>=', startDate);
    }
    
    if (endDate) {
      query = query.where('timestamp', '<=', endDate);
    }
    
    return query.orderBy('timestamp', 'desc');
  }

  /**
   * Get audit statistics
   */
  async getAuditStats(
    startDate?: Date,
    endDate?: Date,
    trx?: Knex.Transaction
  ): Promise<{
    totalActions: number;
    actionsByType: Record<string, number>;
    actionsByUser: Record<string, number>;
  }> {
    let query = this.query(trx);
    
    if (startDate) {
      query = query.where('timestamp', '>=', startDate);
    }
    
    if (endDate) {
      query = query.where('timestamp', '<=', endDate);
    }
    
    const [totalResult, actionResults, userResults] = await Promise.all([
      query.clone().count('* as count').first(),
      query.clone().select('action').count('* as count').groupBy('action'),
      query.clone().select('user_id').count('* as count').groupBy('user_id'),
    ]);
    
    const totalActions = parseInt(totalResult?.count as string) || 0;
    
    const actionsByType = actionResults.reduce((acc: Record<string, number>, row: any) => {
      acc[row.action] = parseInt(row.count as string);
      return acc;
    }, {} as Record<string, number>);
    
    const actionsByUser = userResults.reduce((acc: Record<string, number>, row: any) => {
      acc[row.user_id] = parseInt(row.count as string);
      return acc;
    }, {} as Record<string, number>);
    
    return {
      totalActions,
      actionsByType,
      actionsByUser,
    };
  }
}