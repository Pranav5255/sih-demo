import { Router, Request, Response } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth';
import { cacheService, cacheMonitoringService, databaseOptimizationService } from '../services';
import { logger } from '../config/logger';

const router = Router();

/**
 * Get cache performance statistics
 * GET /performance/cache
 */
router.get('/cache', authenticateToken, requireRole(['admin', 'manager']), async (req: Request, res: Response) => {
  try {
    const [stats, healthReport] = await Promise.all([
      cacheService.getStats(),
      cacheMonitoringService.performHealthCheck()
    ]);

    res.json({
      success: true,
      data: {
        stats,
        health: healthReport,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Failed to get cache performance stats', { error: (error as Error).message });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve cache performance statistics'
    });
  }
});

/**
 * Get cache performance history
 * GET /performance/cache/history
 */
router.get('/cache/history', authenticateToken, requireRole(['admin', 'manager']), async (req: Request, res: Response) => {
  try {
    const hours = parseInt(req.query.hours as string) || 24;
    const history = cacheMonitoringService.getPerformanceHistory(hours);

    res.json({
      success: true,
      data: {
        history,
        period: `${hours} hours`,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Failed to get cache performance history', { error: (error as Error).message });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve cache performance history'
    });
  }
});

/**
 * Get database performance metrics
 * GET /performance/database
 */
router.get('/database', authenticateToken, requireRole(['admin', 'manager']), async (req: Request, res: Response) => {
  try {
    const metrics = await databaseOptimizationService.getHealthMetrics();

    res.json({
      success: true,
      data: {
        metrics,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Failed to get database performance metrics', { error: (error as Error).message });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve database performance metrics'
    });
  }
});

/**
 * Get database optimization report
 * GET /performance/database/optimization-report
 */
router.get('/database/optimization-report', authenticateToken, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const report = await databaseOptimizationService.generateOptimizationReport();

    res.json({
      success: true,
      data: {
        report,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Failed to generate optimization report', { error: (error as Error).message });
    res.status(500).json({
      success: false,
      error: 'Failed to generate database optimization report'
    });
  }
});

/**
 * Trigger database optimization
 * POST /performance/database/optimize
 */
router.post('/database/optimize', authenticateToken, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    logger.info('Manual database optimization triggered', { userId: req.user?.userId });
    
    const result = await databaseOptimizationService.optimizeDatabase();

    res.json({
      success: true,
      data: {
        result,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Database optimization failed', { 
      error: (error as Error).message,
      userId: req.user?.userId 
    });
    res.status(500).json({
      success: false,
      error: 'Database optimization failed'
    });
  }
});

/**
 * Clear cache
 * POST /performance/cache/clear
 */
router.post('/cache/clear', authenticateToken, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { pattern } = req.body;
    
    logger.info('Manual cache clear triggered', { 
      userId: req.user?.userId,
      pattern: pattern || 'all'
    });

    let result: boolean;
    if (pattern) {
      const deletedCount = await cacheService.deletePattern(pattern);
      result = deletedCount > 0;
    } else {
      result = await cacheService.clearAll();
    }

    res.json({
      success: true,
      data: {
        cleared: result,
        pattern: pattern || 'all',
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Cache clear failed', { 
      error: (error as Error).message,
      userId: req.user?.userId 
    });
    res.status(500).json({
      success: false,
      error: 'Failed to clear cache'
    });
  }
});

/**
 * Warm up cache
 * POST /performance/cache/warmup
 */
router.post('/cache/warmup', authenticateToken, requireRole(['admin', 'manager']), async (req: Request, res: Response) => {
  try {
    const { dataType } = req.body;
    
    logger.info('Manual cache warmup triggered', { 
      userId: req.user?.userId,
      dataType: dataType || 'all'
    });

    const { cacheWarmupService } = await import('../services');
    
    if (dataType && ['teams', 'categories', 'stats'].includes(dataType)) {
      await cacheWarmupService.refreshCache(dataType);
    } else {
      await cacheWarmupService.warmUpCache();
    }

    res.json({
      success: true,
      data: {
        warmedUp: true,
        dataType: dataType || 'all',
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Cache warmup failed', { 
      error: (error as Error).message,
      userId: req.user?.userId 
    });
    res.status(500).json({
      success: false,
      error: 'Failed to warm up cache'
    });
  }
});

/**
 * Get comprehensive performance overview
 * GET /performance/overview
 */
router.get('/overview', authenticateToken, requireRole(['admin', 'manager']), async (req: Request, res: Response) => {
  try {
    const [cacheStats, cacheHealth, dbMetrics] = await Promise.all([
      cacheService.getStats(),
      cacheMonitoringService.performHealthCheck(),
      databaseOptimizationService.getHealthMetrics()
    ]);

    const overview = {
      cache: {
        stats: cacheStats,
        health: cacheHealth.isHealthy,
        issues: cacheHealth.issues,
        recommendations: cacheHealth.recommendations
      },
      database: {
        connectionPool: dbMetrics.connectionPool,
        queryPerformance: dbMetrics.queryPerformance,
        size: dbMetrics.databaseSize,
        activeConnections: dbMetrics.activeConnections,
        cacheHitRatio: dbMetrics.cacheHitRatio,
        lockWaits: dbMetrics.lockWaits
      },
      overall: {
        status: cacheHealth.isHealthy && dbMetrics.connectionPool.utilization < 80 ? 'healthy' : 'warning',
        timestamp: new Date().toISOString()
      }
    };

    res.json({
      success: true,
      data: overview
    });
  } catch (error) {
    logger.error('Failed to get performance overview', { error: (error as Error).message });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve performance overview'
    });
  }
});

export default router;