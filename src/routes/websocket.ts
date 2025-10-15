import { Router } from 'express';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth';
import { Permission, UserRole } from '../types/auth';
import { logInfo } from '../config/logger';
import application from '../index';

const router = Router();

/**
 * Get WebSocket connection status
 */
router.get('/status', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const webSocketService = application.getWebSocketService();
    const connectedUsersCount = webSocketService.getConnectedUsersCount();
    const userConnections = webSocketService.getUserConnections(req.user!.user_id);
    const isOnline = webSocketService.isUserOnline(req.user!.user_id);

    return res.json({
      status: 'ok',
      connectedUsers: connectedUsersCount,
      userConnections: userConnections.length,
      isOnline,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(500).json({
      error: 'WEBSOCKET_STATUS_ERROR',
      message: 'Failed to get WebSocket status',
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Send test message to user (admin only)
 */
router.post('/test-message', 
  authenticate, 
  authorize(Permission.MANAGE_SYSTEM_CONFIG),
  (req: AuthenticatedRequest, res) => {
    try {
      const { userId, event, data } = req.body;
      
      if (!userId || !event || !data) {
        return res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'userId, event, and data are required',
          timestamp: new Date().toISOString(),
        });
      }

      const webSocketService = application.getWebSocketService();
      webSocketService.sendMessageToUser(userId, event, data);

      logInfo('Test WebSocket message sent', {
        admin_user: req.user!.user_id,
        target_user: userId,
        event,
      });

      return res.json({
        message: 'Test message sent successfully',
        targetUser: userId,
        event,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'WEBSOCKET_MESSAGE_ERROR',
        message: 'Failed to send test message',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Broadcast system announcement (admin only)
 */
router.post('/announcement',
  authenticate,
  authorize(Permission.MANAGE_SYSTEM_CONFIG),
  (req: AuthenticatedRequest, res) => {
    try {
      const { message, priority = 'normal' } = req.body;
      
      if (!message) {
        return res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'Announcement message is required',
          timestamp: new Date().toISOString(),
        });
      }

      const webSocketService = application.getWebSocketService();
      const announcementData = {
        id: `announcement_${Date.now()}`,
        message,
        priority,
        timestamp: new Date().toISOString(),
        from: req.user!.email,
      };

      // Broadcast to all connected users
      webSocketService.sendMessageToRole(UserRole.ADMIN, 'system:announcement', announcementData);
      webSocketService.sendMessageToRole(UserRole.IT_MANAGER, 'system:announcement', announcementData);
      webSocketService.sendMessageToRole(UserRole.IT_TECHNICIAN, 'system:announcement', announcementData);
      webSocketService.sendMessageToRole(UserRole.EMPLOYEE, 'system:announcement', announcementData);

      logInfo('System announcement broadcasted', {
        admin_user: req.user!.user_id,
        message,
        priority,
      });

      return res.json({
        message: 'Announcement broadcasted successfully',
        announcement: announcementData,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'ANNOUNCEMENT_ERROR',
        message: 'Failed to broadcast announcement',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

/**
 * Get user online status
 */
router.get('/users/:userId/status', 
  authenticate,
  (req: AuthenticatedRequest, res) => {
    try {
      const { userId } = req.params;
      
      if (!userId) {
        return res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'User ID is required',
          timestamp: new Date().toISOString(),
        });
      }
      
      // Users can only check their own status unless they're admin/manager
      if (req.user!.user_id !== userId && 
          req.user!.role !== UserRole.ADMIN && 
          req.user!.role !== UserRole.IT_MANAGER) {
        return res.status(403).json({
          error: 'ACCESS_DENIED',
          message: 'Cannot check other users status',
          timestamp: new Date().toISOString(),
        });
      }

      const webSocketService = application.getWebSocketService();
      const isOnline = webSocketService.isUserOnline(userId);
      const connections = webSocketService.getUserConnections(userId);

      return res.json({
        userId,
        isOnline,
        connectionCount: connections.length,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(500).json({
        error: 'USER_STATUS_ERROR',
        message: 'Failed to get user status',
        timestamp: new Date().toISOString(),
      });
    }
  }
);

export default router;