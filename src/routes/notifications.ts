import { Router } from 'express';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth';
import { Permission } from '../types/auth';
import { logInfo } from '../config/logger';
import application from '../index';
import { NotificationRequest } from '../services/MultiChannelNotificationService';

const router = Router();

/**
 * Send a test notification through multiple channels
 */
router.post('/test', 
  authenticate, 
  authorize(Permission.MANAGE_SYSTEM_CONFIG),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { userId, type, priority, title, message, ticketId } = req.body;
      
      if (!userId || !title || !message) {
        return res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'userId, title, and message are required',
          timestamp: new Date().toISOString(),
        });
      }

      const notificationService = application.getMultiChannelNotificationService();
      
      const notificationRequest: NotificationRequest = {
        userId,
        ticketId,
        type: type || 'system_announcement',
        priority: priority || 'medium',
        title,
        message,
        data: {
          testNotification: true,
          sentBy: req.user!.user_id,
        },
      };

      const result = await notificationService.sendNotification(notificationRequest);

      logInfo('Test notification sent', {
        admin_user: req.user!.user_id,
        target_user: userId,
        notification_id: result.notificationId,
        final_status: result.finalStatus,
      });

      return res.json({
        message: 'Test notification sent successfully',
        notificationId: result.notificationId,
        finalStatus: result.finalStatus,
        attempts: result.attempts.map(a => ({
          channel: a.channel,
          status: a.status,
          error: a.error,
        })),
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'NOTIFICATION_TEST_ERROR',
        message: 'Failed to send test notification',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Get notification delivery statistics
 */
router.get('/stats', 
  authenticate, 
  authorize(Permission.VIEW_AUDIT_LOGS),
  (req: AuthenticatedRequest, res) => {
    try {
      const notificationService = application.getMultiChannelNotificationService();
      const stats = notificationService.getDeliveryStats();

      return res.json({
        stats,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'NOTIFICATION_STATS_ERROR',
        message: 'Failed to get notification statistics',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Get notification delivery status by ID
 */
router.get('/delivery/:notificationId', 
  authenticate,
  (req: AuthenticatedRequest, res) => {
    try {
      const { notificationId } = req.params;
      
      if (!notificationId) {
        return res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'Notification ID is required',
          timestamp: new Date().toISOString(),
        });
      }

      const notificationService = application.getMultiChannelNotificationService();
      const deliveryStatus = notificationService.getDeliveryStatus(notificationId);

      if (!deliveryStatus) {
        return res.status(404).json({
          error: 'NOTIFICATION_NOT_FOUND',
          message: 'Notification not found',
          timestamp: new Date().toISOString(),
        });
      }

      // Users can only check their own notifications unless they're admin/manager
      if (deliveryStatus.userId !== req.user!.user_id && 
          req.user!.role !== 'admin' && 
          req.user!.role !== 'it_manager') {
        return res.status(403).json({
          error: 'ACCESS_DENIED',
          message: 'Cannot access other users notification status',
          timestamp: new Date().toISOString(),
        });
      }

      return res.json({
        deliveryStatus,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'NOTIFICATION_STATUS_ERROR',
        message: 'Failed to get notification status',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Retry failed notifications
 */
router.post('/retry', 
  authenticate, 
  authorize(Permission.MANAGE_SYSTEM_CONFIG),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { maxRetries = 3 } = req.body;

      const notificationService = application.getMultiChannelNotificationService();
      const retriedCount = await notificationService.retryFailedNotifications(maxRetries);

      logInfo('Notification retry initiated', {
        admin_user: req.user!.user_id,
        max_retries: maxRetries,
        retried_count: retriedCount,
      });

      return res.json({
        message: 'Notification retry completed',
        retriedCount,
        maxRetries,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'NOTIFICATION_RETRY_ERROR',
        message: 'Failed to retry notifications',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Health check for notification channels
 */
router.get('/health', 
  authenticate, 
  authorize(Permission.VIEW_AUDIT_LOGS),
  async (req: AuthenticatedRequest, res) => {
    try {
      const notificationService = application.getMultiChannelNotificationService();
      const health = await notificationService.healthCheck();

      return res.json({
        health,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'NOTIFICATION_HEALTH_ERROR',
        message: 'Failed to check notification health',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Clean up old notification data
 */
router.post('/cleanup', 
  authenticate, 
  authorize(Permission.MANAGE_SYSTEM_CONFIG),
  (req: AuthenticatedRequest, res) => {
    try {
      const { olderThanHours = 24 } = req.body;

      const notificationService = application.getMultiChannelNotificationService();
      const cleanedCount = notificationService.cleanupOldDeliveryData(olderThanHours);

      logInfo('Notification data cleanup completed', {
        admin_user: req.user!.user_id,
        older_than_hours: olderThanHours,
        cleaned_count: cleanedCount,
      });

      return res.json({
        message: 'Notification data cleanup completed',
        cleanedCount,
        olderThanHours,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'NOTIFICATION_CLEANUP_ERROR',
        message: 'Failed to cleanup notification data',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

export default router;