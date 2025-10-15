import { logger } from '../config/logger';
import { cacheService, CacheStats } from './CacheService';
import { redis } from '../config/redis';

export interface CacheHealthReport {
  isHealthy: boolean;
  stats: CacheStats;
  issues: string[];
  recommendations: string[];
  lastChecked: Date;
}

export interface CachePerformanceMetrics {
  hitRate: number;
  averageResponseTime: number;
  memoryUsage: string;
  keyCount: number;
  connectionStatus: 'connected' | 'disconnected' | 'error';
  uptime: number;
}

export class CacheMonitoringService {
  private static instance: CacheMonitoringService;
  private performanceHistory: Array<{ timestamp: Date; metrics: CachePerformanceMetrics }> = [];
  private maxHistorySize = 100;
  private monitoringInterval?: NodeJS.Timeout;

  private constructor() {}

  public static getInstance(): CacheMonitoringService {
    if (!CacheMonitoringService.instance) {
      CacheMonitoringService.instance = new CacheMonitoringService();
    }
    return CacheMonitoringService.instance;
  }

  /**
   * Perform comprehensive cache health check
   */
  async performHealthCheck(): Promise<CacheHealthReport> {
    const issues: string[] = [];
    const recommendations: string[] = [];
    let isHealthy = true;

    try {
      // Check Redis connection
      const isConnected = await cacheService.healthCheck();
      if (!isConnected) {
        issues.push('Redis connection is not available');
        isHealthy = false;
      }

      // Get cache statistics
      const stats = await cacheService.getStats();

      // Analyze hit rate
      if (stats.hitRate < 50) {
        issues.push(`Low cache hit rate: ${stats.hitRate}%`);
        recommendations.push('Consider adjusting TTL values or cache warming strategies');
        if (stats.hitRate < 20) {
          isHealthy = false;
        }
      }

      // Check memory usage (if available)
      if (stats.memoryUsage && stats.memoryUsage !== 'Unknown') {
        const memoryValue = this.parseMemoryUsage(stats.memoryUsage);
        if (memoryValue > 1000) { // More than 1GB
          issues.push(`High memory usage: ${stats.memoryUsage}`);
          recommendations.push('Consider implementing more aggressive cache eviction policies');
        }
      }

      // Check key count
      if (stats.totalKeys > 100000) {
        issues.push(`High number of cache keys: ${stats.totalKeys}`);
        recommendations.push('Review cache key patterns and implement cleanup strategies');
      }

      // Performance recommendations
      if (stats.hitRate > 80) {
        recommendations.push('Excellent cache performance - consider expanding caching to more data types');
      } else if (stats.hitRate > 60) {
        recommendations.push('Good cache performance - monitor for optimization opportunities');
      }

      return {
        isHealthy,
        stats,
        issues,
        recommendations,
        lastChecked: new Date()
      };
    } catch (error) {
      logger.error('Error performing cache health check', { error: (error as Error).message });
      return {
        isHealthy: false,
        stats: { hits: 0, misses: 0, hitRate: 0, totalKeys: 0, memoryUsage: 'Unknown' },
        issues: [`Health check failed: ${(error as Error).message}`],
        recommendations: ['Check Redis connection and service status'],
        lastChecked: new Date()
      };
    }
  }

  /**
   * Get current performance metrics
   */
  async getCurrentMetrics(): Promise<CachePerformanceMetrics> {
    try {
      const stats = await cacheService.getStats();
      const isConnected = await cacheService.healthCheck();
      
      return {
        hitRate: stats.hitRate,
        averageResponseTime: 0, // Would need to implement response time tracking
        memoryUsage: stats.memoryUsage,
        keyCount: stats.totalKeys,
        connectionStatus: isConnected ? 'connected' : 'disconnected',
        uptime: 0 // Would need to track service uptime
      };
    } catch (error) {
      logger.error('Error getting cache metrics', { error: (error as Error).message });
      return {
        hitRate: 0,
        averageResponseTime: 0,
        memoryUsage: 'Unknown',
        keyCount: 0,
        connectionStatus: 'error',
        uptime: 0
      };
    }
  }

  /**
   * Start continuous monitoring
   */
  startMonitoring(intervalMinutes: number = 5): void {
    if (this.monitoringInterval) {
      logger.warn('Cache monitoring is already running');
      return;
    }

    logger.info('Starting cache monitoring', { intervalMinutes });

    this.monitoringInterval = setInterval(async () => {
      try {
        const metrics = await this.getCurrentMetrics();
        this.recordMetrics(metrics);

        // Check for issues and log warnings
        if (metrics.connectionStatus !== 'connected') {
          logger.warn('Cache connection issue detected', { status: metrics.connectionStatus });
        }

        if (metrics.hitRate < 30) {
          logger.warn('Low cache hit rate detected', { hitRate: metrics.hitRate });
        }
      } catch (error) {
        logger.error('Error in cache monitoring', { error: (error as Error).message });
      }
    }, intervalMinutes * 60 * 1000);
  }

  /**
   * Stop continuous monitoring
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = undefined;
      logger.info('Cache monitoring stopped');
    }
  }

  /**
   * Get performance history
   */
  getPerformanceHistory(hours: number = 24): Array<{ timestamp: Date; metrics: CachePerformanceMetrics }> {
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.performanceHistory.filter(entry => entry.timestamp >= cutoffTime);
  }

  /**
   * Get cache key analysis
   */
  async analyzeCacheKeys(): Promise<{
    keyPatterns: Record<string, number>;
    totalKeys: number;
    recommendations: string[];
  }> {
    try {
      const client = redis.client;
      const keys = await client.keys('powergrid:*');
      const keyPatterns: Record<string, number> = {};

      // Analyze key patterns
      keys.forEach(key => {
        const pattern = key.split(':').slice(0, 3).join(':'); // Group by first 3 parts
        keyPatterns[pattern] = (keyPatterns[pattern] || 0) + 1;
      });

      const recommendations: string[] = [];

      // Generate recommendations based on key patterns
      Object.entries(keyPatterns).forEach(([pattern, count]) => {
        if (count > 1000) {
          recommendations.push(`High key count for pattern "${pattern}": ${count} keys`);
        }
      });

      if (keys.length > 10000) {
        recommendations.push('Consider implementing key expiration policies');
      }

      return {
        keyPatterns,
        totalKeys: keys.length,
        recommendations
      };
    } catch (error) {
      logger.error('Error analyzing cache keys', { error: (error as Error).message });
      return {
        keyPatterns: {},
        totalKeys: 0,
        recommendations: ['Unable to analyze cache keys due to connection issues']
      };
    }
  }

  /**
   * Generate cache optimization report
   */
  async generateOptimizationReport(): Promise<{
    healthReport: CacheHealthReport;
    keyAnalysis: Awaited<ReturnType<typeof this.analyzeCacheKeys>>;
    performanceTrends: {
      hitRateTrend: 'improving' | 'declining' | 'stable';
      memoryTrend: 'increasing' | 'decreasing' | 'stable';
    };
    actionItems: string[];
  }> {
    try {
      const [healthReport, keyAnalysis] = await Promise.all([
        this.performHealthCheck(),
        this.analyzeCacheKeys()
      ]);

      const performanceTrends = this.analyzePerformanceTrends();
      const actionItems = this.generateActionItems(healthReport, keyAnalysis, performanceTrends);

      return {
        healthReport,
        keyAnalysis,
        performanceTrends,
        actionItems
      };
    } catch (error) {
      logger.error('Error generating optimization report', { error: (error as Error).message });
      throw error;
    }
  }

  /**
   * Clear cache monitoring history
   */
  clearHistory(): void {
    this.performanceHistory = [];
    logger.info('Cache monitoring history cleared');
  }

  /**
   * Record performance metrics
   */
  private recordMetrics(metrics: CachePerformanceMetrics): void {
    this.performanceHistory.push({
      timestamp: new Date(),
      metrics
    });

    // Keep only recent history
    if (this.performanceHistory.length > this.maxHistorySize) {
      this.performanceHistory = this.performanceHistory.slice(-this.maxHistorySize);
    }
  }

  /**
   * Parse memory usage string to numeric value in MB
   */
  private parseMemoryUsage(memoryUsage: string): number {
    const match = memoryUsage.match(/^([\d.]+)([KMGT]?)B?$/i);
    if (!match) return 0;

    const value = parseFloat(match[1]);
    const unit = match[2].toUpperCase();

    switch (unit) {
      case 'K': return value / 1024;
      case 'M': return value;
      case 'G': return value * 1024;
      case 'T': return value * 1024 * 1024;
      default: return value / (1024 * 1024); // Assume bytes
    }
  }

  /**
   * Analyze performance trends
   */
  private analyzePerformanceTrends(): {
    hitRateTrend: 'improving' | 'declining' | 'stable';
    memoryTrend: 'increasing' | 'decreasing' | 'stable';
  } {
    if (this.performanceHistory.length < 10) {
      return { hitRateTrend: 'stable', memoryTrend: 'stable' };
    }

    const recent = this.performanceHistory.slice(-5);
    const older = this.performanceHistory.slice(-10, -5);

    const recentAvgHitRate = recent.reduce((sum, entry) => sum + entry.metrics.hitRate, 0) / recent.length;
    const olderAvgHitRate = older.reduce((sum, entry) => sum + entry.metrics.hitRate, 0) / older.length;

    const hitRateDiff = recentAvgHitRate - olderAvgHitRate;
    let hitRateTrend: 'improving' | 'declining' | 'stable' = 'stable';
    
    if (hitRateDiff > 5) hitRateTrend = 'improving';
    else if (hitRateDiff < -5) hitRateTrend = 'declining';

    return {
      hitRateTrend,
      memoryTrend: 'stable' // Would need memory usage tracking over time
    };
  }

  /**
   * Generate actionable items based on analysis
   */
  private generateActionItems(
    healthReport: CacheHealthReport,
    keyAnalysis: Awaited<ReturnType<typeof this.analyzeCacheKeys>>,
    performanceTrends: ReturnType<typeof this.analyzePerformanceTrends>
  ): string[] {
    const actionItems: string[] = [];

    // Health-based actions
    if (!healthReport.isHealthy) {
      actionItems.push('URGENT: Address cache health issues immediately');
    }

    if (healthReport.stats.hitRate < 50) {
      actionItems.push('Optimize cache hit rate by reviewing TTL settings and cache warming');
    }

    // Key analysis actions
    if (keyAnalysis.totalKeys > 50000) {
      actionItems.push('Implement cache key cleanup and expiration policies');
    }

    // Trend-based actions
    if (performanceTrends.hitRateTrend === 'declining') {
      actionItems.push('Investigate declining cache hit rate and adjust caching strategy');
    }

    // General recommendations
    actionItems.push(...healthReport.recommendations);
    actionItems.push(...keyAnalysis.recommendations);

    return [...new Set(actionItems)]; // Remove duplicates
  }
}

// Export singleton instance
export const cacheMonitoringService = CacheMonitoringService.getInstance();