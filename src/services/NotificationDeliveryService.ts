import { knex } from '../config/database';
import { NotificationDeliveryLog, TABLE_NAMES } from '../types/database';
import { logInfo, logError } from '../config/logger';

export class NotificationDeliveryServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'NotificationDeliveryServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface CreateDeliveryLogRequest {
  ticket_id?: string;
  user_id: string;
  notification_type: 'ticket_created' | 'ticket_updated' | 'ticket_assigned' | 'ticket_resolved' | 'ticket_closed' | 'high_priority_alert';
  delivery_method: 'email' | 'sms';
  recipient: string;
  status?: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
}

export interface UpdateDeliveryLogRequest {
  status?: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
  external_message_id?: string;
  error_message?: string;
  retry_count?: number;
  sent_at?: Date;
  delivered_at?: Date;
  failed_at?: Date;
}

export interface DeliveryStats {
  total: number;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  bounced: number;
  successRate: number;
  averageDeliveryTime?: number;
}

export class NotificationDeliveryService {
  /**
   * Create a new delivery log entry
   */
  async createDeliveryLog(request: CreateDeliveryLogRequest): Promise<NotificationDeliveryLog> {
    try {
      logInfo('Creating notification delivery log', {
        ticketId: request.ticket_id,
        userId: request.user_id,
        notificationType: request.notification_type,
        deliveryMethod: request.delivery_method,
        recipient: request.recipient
      });

      const [deliveryLog] = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .insert({
          ticket_id: request.ticket_id,
          user_id: request.user_id,
          notification_type: request.notification_type,
          delivery_method: request.delivery_method,
          recipient: request.recipient,
          status: request.status || 'pending',
          retry_count: 0
        })
        .returning('*');

      logInfo('Notification delivery log created', {
        deliveryId: deliveryLog.delivery_id,
        ticketId: request.ticket_id,
        recipient: request.recipient
      });

      return deliveryLog;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to create notification delivery log',
        ticketId: request.ticket_id,
        userId: request.user_id,
        recipient: request.recipient
      });

      throw new NotificationDeliveryServiceError(
        'Failed to create delivery log',
        'CREATE_DELIVERY_LOG_ERROR',
        500
      );
    }
  }

  /**
   * Update a delivery log entry
   */
  async updateDeliveryLog(deliveryId: string, updates: UpdateDeliveryLogRequest): Promise<NotificationDeliveryLog> {
    try {
      logInfo('Updating notification delivery log', {
        deliveryId,
        updates: Object.keys(updates)
      });

      // Set appropriate timestamp based on status
      const updateData: any = { ...updates, updated_at: knex.fn.now() };
      
      if (updates.status === 'sent' && !updates.sent_at) {
        updateData.sent_at = knex.fn.now();
      } else if (updates.status === 'delivered' && !updates.delivered_at) {
        updateData.delivered_at = knex.fn.now();
      } else if ((updates.status === 'failed' || updates.status === 'bounced') && !updates.failed_at) {
        updateData.failed_at = knex.fn.now();
      }

      const [updatedLog] = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('delivery_id', deliveryId)
        .update(updateData)
        .returning('*');

      if (!updatedLog) {
        throw new NotificationDeliveryServiceError(
          'Delivery log not found',
          'DELIVERY_LOG_NOT_FOUND',
          404
        );
      }

      logInfo('Notification delivery log updated', {
        deliveryId,
        status: updatedLog.status,
        recipient: updatedLog.recipient
      });

      return updatedLog;
    } catch (error) {
      if (error instanceof NotificationDeliveryServiceError) {
        throw error;
      }

      logError(error as Error, {
        context: 'Failed to update notification delivery log',
        deliveryId
      });

      throw new NotificationDeliveryServiceError(
        'Failed to update delivery log',
        'UPDATE_DELIVERY_LOG_ERROR',
        500
      );
    }
  }

  /**
   * Get delivery log by ID
   */
  async getDeliveryLog(deliveryId: string): Promise<NotificationDeliveryLog | null> {
    try {
      const deliveryLog = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('delivery_id', deliveryId)
        .first();

      return deliveryLog || null;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve delivery log',
        deliveryId
      });

      throw new NotificationDeliveryServiceError(
        'Failed to retrieve delivery log',
        'GET_DELIVERY_LOG_ERROR',
        500
      );
    }
  }

  /**
   * Get delivery logs for a ticket
   */
  async getTicketDeliveryLogs(ticketId: string): Promise<NotificationDeliveryLog[]> {
    try {
      const deliveryLogs = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('ticket_id', ticketId)
        .orderBy('created_at', 'desc');

      logInfo('Retrieved ticket delivery logs', {
        ticketId,
        logCount: deliveryLogs.length
      });

      return deliveryLogs;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve ticket delivery logs',
        ticketId
      });

      throw new NotificationDeliveryServiceError(
        'Failed to retrieve ticket delivery logs',
        'GET_TICKET_DELIVERY_LOGS_ERROR',
        500
      );
    }
  }

  /**
   * Get delivery logs for a user
   */
  async getUserDeliveryLogs(userId: string, limit: number = 50): Promise<NotificationDeliveryLog[]> {
    try {
      const deliveryLogs = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('user_id', userId)
        .orderBy('created_at', 'desc')
        .limit(limit);

      logInfo('Retrieved user delivery logs', {
        userId,
        logCount: deliveryLogs.length
      });

      return deliveryLogs;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve user delivery logs',
        userId
      });

      throw new NotificationDeliveryServiceError(
        'Failed to retrieve user delivery logs',
        'GET_USER_DELIVERY_LOGS_ERROR',
        500
      );
    }
  }

  /**
   * Get failed delivery logs that need retry
   */
  async getFailedDeliveryLogs(maxRetryCount: number = 3): Promise<NotificationDeliveryLog[]> {
    try {
      const failedLogs = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('status', 'failed')
        .where('retry_count', '<', maxRetryCount)
        .orderBy('created_at', 'asc');

      logInfo('Retrieved failed delivery logs for retry', {
        failedCount: failedLogs.length,
        maxRetryCount
      });

      return failedLogs;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to retrieve failed delivery logs',
        maxRetryCount
      });

      throw new NotificationDeliveryServiceError(
        'Failed to retrieve failed delivery logs',
        'GET_FAILED_DELIVERY_LOGS_ERROR',
        500
      );
    }
  }

  /**
   * Increment retry count for a delivery log
   */
  async incrementRetryCount(deliveryId: string): Promise<NotificationDeliveryLog> {
    try {
      const [updatedLog] = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('delivery_id', deliveryId)
        .increment('retry_count', 1)
        .update('updated_at', knex.fn.now())
        .returning('*');

      if (!updatedLog) {
        throw new NotificationDeliveryServiceError(
          'Delivery log not found',
          'DELIVERY_LOG_NOT_FOUND',
          404
        );
      }

      logInfo('Incremented retry count for delivery log', {
        deliveryId,
        retryCount: updatedLog.retry_count
      });

      return updatedLog;
    } catch (error) {
      if (error instanceof NotificationDeliveryServiceError) {
        throw error;
      }

      logError(error as Error, {
        context: 'Failed to increment retry count',
        deliveryId
      });

      throw new NotificationDeliveryServiceError(
        'Failed to increment retry count',
        'INCREMENT_RETRY_COUNT_ERROR',
        500
      );
    }
  }

  /**
   * Get delivery statistics
   */
  async getDeliveryStats(
    startDate?: Date, 
    endDate?: Date, 
    notificationType?: string
  ): Promise<DeliveryStats> {
    try {
      let query = knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG);

      if (startDate) {
        query = query.where('created_at', '>=', startDate);
      }

      if (endDate) {
        query = query.where('created_at', '<=', endDate);
      }

      if (notificationType) {
        query = query.where('notification_type', notificationType);
      }

      const stats = await query
        .select('status')
        .count('* as count')
        .groupBy('status');

      const total = stats.reduce((sum, stat) => sum + parseInt(stat.count as string), 0);
      const statusCounts = stats.reduce((acc, stat) => {
        acc[stat.status] = parseInt(stat.count as string);
        return acc;
      }, {} as Record<string, number>);

      const delivered = (statusCounts.delivered || 0) + (statusCounts.sent || 0);
      const successRate = total > 0 ? (delivered / total) * 100 : 0;

      // Calculate average delivery time for delivered messages
      let averageDeliveryTime: number | undefined;
      
      if (statusCounts.delivered > 0) {
        const deliveryTimes = await query
          .clone()
          .where('status', 'delivered')
          .whereNotNull('sent_at')
          .whereNotNull('delivered_at')
          .select(
            knex.raw('EXTRACT(EPOCH FROM (delivered_at - sent_at)) as delivery_time_seconds')
          );

        if (deliveryTimes.length > 0) {
          const totalDeliveryTime = deliveryTimes.reduce(
            (sum, time) => sum + parseFloat(time.delivery_time_seconds), 
            0
          );
          averageDeliveryTime = totalDeliveryTime / deliveryTimes.length;
        }
      }

      const deliveryStats: DeliveryStats = {
        total,
        pending: statusCounts.pending || 0,
        sent: statusCounts.sent || 0,
        delivered: statusCounts.delivered || 0,
        failed: statusCounts.failed || 0,
        bounced: statusCounts.bounced || 0,
        successRate: Math.round(successRate * 100) / 100,
        averageDeliveryTime
      };

      logInfo('Generated delivery statistics', {
        ...deliveryStats,
        startDate,
        endDate,
        notificationType
      });

      return deliveryStats;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to generate delivery statistics',
        startDate,
        endDate,
        notificationType
      });

      throw new NotificationDeliveryServiceError(
        'Failed to generate delivery statistics',
        'GET_DELIVERY_STATS_ERROR',
        500
      );
    }
  }

  /**
   * Clean up old delivery logs
   */
  async cleanupOldLogs(daysToKeep: number = 90): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const deletedCount = await knex(TABLE_NAMES.NOTIFICATION_DELIVERY_LOG)
        .where('created_at', '<', cutoffDate)
        .del();

      logInfo('Cleaned up old delivery logs', {
        deletedCount,
        cutoffDate,
        daysToKeep
      });

      return deletedCount;
    } catch (error) {
      logError(error as Error, {
        context: 'Failed to cleanup old delivery logs',
        daysToKeep
      });

      throw new NotificationDeliveryServiceError(
        'Failed to cleanup old delivery logs',
        'CLEANUP_OLD_LOGS_ERROR',
        500
      );
    }
  }
}