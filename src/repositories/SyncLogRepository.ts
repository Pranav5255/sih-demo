import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';
import { SyncLog, TABLE_NAMES } from '../types/database';

export class SyncLogRepository extends BaseRepository<SyncLog> {
  constructor() {
    super(TABLE_NAMES.SYNC_LOGS);
  }

  protected getIdColumn(): string {
    return 'sync_id';
  }

  /**
   * Log a sync operation
   */
  async logSyncOperation(
    ticketId: string,
    externalSystem: 'glpi' | 'solman',
    operation: 'create' | 'update' | 'sync',
    externalId?: string,
    trx?: Knex.Transaction
  ): Promise<SyncLog> {
    const syncData: Partial<SyncLog> = {
      ticket_id: ticketId,
      external_system: externalSystem,
      operation,
      status: 'pending',
      retry_count: 0,
    };
    
    if (externalId !== undefined) {
      syncData.external_id = externalId;
    }
    
    return this.create(syncData, trx);
  }

  /**
   * Update sync status
   */
  async updateSyncStatus(
    syncId: string,
    status: 'pending' | 'success' | 'failed' | 'retry',
    errorMessage?: string,
    externalId?: string,
    trx?: Knex.Transaction
  ): Promise<SyncLog | null> {
    const updateData: Partial<SyncLog> = {
      status,
      last_attempt: new Date(),
    };
    
    if (errorMessage) {
      updateData.error_message = errorMessage;
    }
    
    if (externalId) {
      updateData.external_id = externalId;
    }
    
    // Set next retry time for failed operations
    if (status === 'failed') {
      const currentLog = await this.findById(syncId, trx);
      if (currentLog) {
        const retryCount = currentLog.retry_count + 1;
        updateData.retry_count = retryCount;
        
        // Exponential backoff: 1min, 5min, 15min, 1hour
        const retryDelays = [1, 5, 15, 60]; // minutes
        const delayMinutes = retryDelays[Math.min(retryCount - 1, retryDelays.length - 1)] || 60;
        updateData.next_retry = new Date(Date.now() + delayMinutes * 60 * 1000);
      }
    }
    
    return this.update(syncId, updateData, trx);
  }

  /**
   * Get pending sync operations
   */
  async getPendingSyncs(
    externalSystem?: 'glpi' | 'solman',
    trx?: Knex.Transaction
  ): Promise<SyncLog[]> {
    let query = this.query(trx).where('status', 'pending');
    
    if (externalSystem) {
      query = query.where('external_system', externalSystem);
    }
    
    return query.orderBy('created_at', 'asc');
  }

  /**
   * Get failed syncs ready for retry
   */
  async getRetryableSyncs(
    externalSystem?: 'glpi' | 'solman',
    trx?: Knex.Transaction
  ): Promise<SyncLog[]> {
    let query = this.query(trx)
      .where('status', 'failed')
      .where('retry_count', '<', 3)
      .where('next_retry', '<=', new Date());
    
    if (externalSystem) {
      query = query.where('external_system', externalSystem);
    }
    
    return query.orderBy('next_retry', 'asc');
  }

  /**
   * Get sync history for a ticket
   */
  async getTicketSyncHistory(
    ticketId: string,
    limit = 20,
    trx?: Knex.Transaction
  ): Promise<SyncLog[]> {
    return this.query(trx)
      .where('ticket_id', ticketId)
      .orderBy('created_at', 'desc')
      .limit(limit);
  }

  /**
   * Get sync statistics
   */
  async getSyncStats(
    startDate?: Date,
    endDate?: Date,
    trx?: Knex.Transaction
  ): Promise<{
    totalSyncs: number;
    successfulSyncs: number;
    failedSyncs: number;
    pendingSyncs: number;
    bySystem: Record<string, { total: number; success: number; failed: number }>;
  }> {
    let query = this.query(trx);
    
    if (startDate) {
      query = query.where('created_at', '>=', startDate);
    }
    
    if (endDate) {
      query = query.where('created_at', '<=', endDate);
    }
    
    const [totalResult, statusResults, systemResults] = await Promise.all([
      query.clone().count('* as count').first(),
      query.clone().select('status').count('* as count').groupBy('status'),
      query.clone().select('external_system', 'status').count('* as count').groupBy('external_system', 'status'),
    ]);
    
    const totalSyncs = parseInt(totalResult?.count as string) || 0;
    
    const statusCounts = statusResults.reduce((acc: Record<string, number>, row: any) => {
      acc[row.status] = parseInt(row.count as string);
      return acc;
    }, {} as Record<string, number>);
    
    const bySystem = systemResults.reduce((acc: Record<string, any>, row: any) => {
      const system = row.external_system;
      const status = row.status;
      const count = parseInt(row.count as string);
      
      if (!acc[system]) {
        acc[system] = { total: 0, success: 0, failed: 0 };
      }
      
      acc[system].total += count;
      if (status === 'success') {
        acc[system].success += count;
      } else if (status === 'failed') {
        acc[system].failed += count;
      }
      
      return acc;
    }, {} as Record<string, { total: number; success: number; failed: number }>);
    
    return {
      totalSyncs,
      successfulSyncs: statusCounts.success || 0,
      failedSyncs: statusCounts.failed || 0,
      pendingSyncs: statusCounts.pending || 0,
      bySystem,
    };
  }

  /**
   * Clean up old sync logs
   */
  async cleanupOldLogs(
    olderThanDays = 30,
    keepFailedLogs = true,
    trx?: Knex.Transaction
  ): Promise<number> {
    const cutoffDate = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    
    let query = this.query(trx).where('created_at', '<', cutoffDate);
    
    if (keepFailedLogs) {
      query = query.where('status', '!=', 'failed');
    }
    
    return query.del();
  }
}