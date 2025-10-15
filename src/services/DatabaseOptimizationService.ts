import { db } from '../config/database';
import { logger } from '../config/logger';

export interface QueryOptimizationReport {
  slowQueries: Array<{
    query: string;
    avgDuration: number;
    callCount: number;
    totalDuration: number;
  }>;
  indexRecommendations: Array<{
    table: string;
    columns: string[];
    reason: string;
    estimatedImpact: 'high' | 'medium' | 'low';
  }>;
  tableStats: Array<{
    tableName: string;
    rowCount: number;
    size: string;
    indexCount: number;
  }>;
  connectionPoolHealth: {
    status: 'healthy' | 'warning' | 'critical';
    recommendations: string[];
  };
}

export interface DatabaseHealthMetrics {
  connectionPool: {
    used: number;
    free: number;
    pendingAcquires: number;
    pendingCreates: number;
    utilization: number;
  };
  queryPerformance: {
    averageQueryTime: number;
    slowQueryCount: number;
    totalQueries: number;
  };
  databaseSize: string;
  activeConnections: number;
  cacheHitRatio?: number;
  lockWaits?: number;
}

export class DatabaseOptimizationService {
  private static instance: DatabaseOptimizationService;

  private constructor() {}

  public static getInstance(): DatabaseOptimizationService {
    if (!DatabaseOptimizationService.instance) {
      DatabaseOptimizationService.instance = new DatabaseOptimizationService();
    }
    return DatabaseOptimizationService.instance;
  }

  /**
   * Generate comprehensive optimization report
   */
  async generateOptimizationReport(): Promise<QueryOptimizationReport> {
    try {
      logger.info('Generating database optimization report');

      const [
        slowQueries,
        indexRecommendations,
        tableStats,
        connectionPoolHealth
      ] = await Promise.all([
        this.analyzeSlowQueries(),
        this.generateIndexRecommendations(),
        this.getTableStatistics(),
        this.analyzeConnectionPoolHealth()
      ]);

      const report: QueryOptimizationReport = {
        slowQueries,
        indexRecommendations,
        tableStats,
        connectionPoolHealth
      };

      logger.info('Database optimization report generated', {
        slowQueriesFound: slowQueries.length,
        indexRecommendations: indexRecommendations.length,
        tablesAnalyzed: tableStats.length
      });

      return report;
    } catch (error) {
      logger.error('Failed to generate optimization report', { 
        error: (error as Error).message 
      });
      throw error;
    }
  }

  /**
   * Get current database health metrics
   */
  async getHealthMetrics(): Promise<DatabaseHealthMetrics> {
    try {
      const performanceReport = await db.getPerformanceReport();
      const poolStats = performanceReport.connectionPool;
      const queryMetrics = performanceReport.queryMetrics;

      const utilization = poolStats.used / (poolStats.used + poolStats.free) * 100;

      const metrics: DatabaseHealthMetrics = {
        connectionPool: {
          ...poolStats,
          utilization: Math.round(utilization * 100) / 100
        },
        queryPerformance: {
          averageQueryTime: queryMetrics.averageDuration,
          slowQueryCount: queryMetrics.slowQueries,
          totalQueries: queryMetrics.totalQueries
        },
        databaseSize: performanceReport.databaseSize || 'Unknown',
        activeConnections: performanceReport.activeConnections || 0
      };

      // Get additional PostgreSQL-specific metrics
      if (db.knex.client.config.client === 'postgresql') {
        try {
          const additionalMetrics = await this.getPostgreSQLMetrics();
          metrics.cacheHitRatio = additionalMetrics.cacheHitRatio;
          metrics.lockWaits = additionalMetrics.lockWaits;
        } catch (error) {
          logger.warn('Could not retrieve PostgreSQL-specific metrics', { 
            error: (error as Error).message 
          });
        }
      }

      return metrics;
    } catch (error) {
      logger.error('Failed to get health metrics', { error: (error as Error).message });
      throw error;
    }
  }

  /**
   * Optimize database performance
   */
  async optimizeDatabase(): Promise<{
    optimizationsApplied: string[];
    warnings: string[];
    performance: {
      before: DatabaseHealthMetrics;
      after: DatabaseHealthMetrics;
    };
  }> {
    try {
      logger.info('Starting database optimization');

      const beforeMetrics = await this.getHealthMetrics();
      const optimizationsApplied: string[] = [];
      const warnings: string[] = [];

      // Update table statistics
      await db.optimizeDatabase();
      optimizationsApplied.push('Updated table statistics');

      // Analyze and optimize indexes
      const indexOptimizations = await this.optimizeIndexes();
      optimizationsApplied.push(...indexOptimizations.applied);
      warnings.push(...indexOptimizations.warnings);

      // Clean up old data if needed
      const cleanupResults = await this.performDataCleanup();
      optimizationsApplied.push(...cleanupResults.applied);
      warnings.push(...cleanupResults.warnings);

      const afterMetrics = await this.getHealthMetrics();

      logger.info('Database optimization completed', {
        optimizationsApplied: optimizationsApplied.length,
        warnings: warnings.length
      });

      return {
        optimizationsApplied,
        warnings,
        performance: {
          before: beforeMetrics,
          after: afterMetrics
        }
      };
    } catch (error) {
      logger.error('Database optimization failed', { error: (error as Error).message });
      throw error;
    }
  }

  /**
   * Analyze slow queries from query metrics
   */
  private async analyzeSlowQueries(): Promise<QueryOptimizationReport['slowQueries']> {
    try {
      const queryMetrics = db.getQueryMetrics(60); // Last hour
      
      // For now, return the slowest query if available
      // In a real implementation, you'd aggregate similar queries
      const slowQueries: QueryOptimizationReport['slowQueries'] = [];
      
      if (queryMetrics.slowestQuery) {
        slowQueries.push({
          query: queryMetrics.slowestQuery.query,
          avgDuration: queryMetrics.slowestQuery.duration,
          callCount: 1, // Would need to track this properly
          totalDuration: queryMetrics.slowestQuery.duration
        });
      }

      return slowQueries;
    } catch (error) {
      logger.warn('Could not analyze slow queries', { error: (error as Error).message });
      return [];
    }
  }

  /**
   * Generate index recommendations based on query patterns
   */
  private async generateIndexRecommendations(): Promise<QueryOptimizationReport['indexRecommendations']> {
    try {
      const recommendations: QueryOptimizationReport['indexRecommendations'] = [];

      // Check for missing indexes on frequently queried columns
      const commonQueryPatterns = [
        {
          table: 'tickets',
          columns: ['user_id', 'status'],
          reason: 'Frequently filtered by user and status',
          estimatedImpact: 'high' as const
        },
        {
          table: 'tickets',
          columns: ['assigned_team', 'priority'],
          reason: 'Team dashboard queries filter by team and priority',
          estimatedImpact: 'medium' as const
        },
        {
          table: 'tickets',
          columns: ['created_at'],
          reason: 'Date range queries for reporting',
          estimatedImpact: 'medium' as const
        },
        {
          table: 'audit_logs',
          columns: ['ticket_id', 'created_at'],
          reason: 'Audit trail queries by ticket and date',
          estimatedImpact: 'medium' as const
        }
      ];

      // Check if these indexes already exist
      for (const pattern of commonQueryPatterns) {
        const indexExists = await this.checkIndexExists(pattern.table, pattern.columns);
        if (!indexExists) {
          recommendations.push(pattern);
        }
      }

      return recommendations;
    } catch (error) {
      logger.warn('Could not generate index recommendations', { 
        error: (error as Error).message 
      });
      return [];
    }
  }

  /**
   * Get table statistics
   */
  private async getTableStatistics(): Promise<QueryOptimizationReport['tableStats']> {
    try {
      const tables = ['tickets', 'conversations', 'teams', 'categories', 'audit_logs'];
      const stats: QueryOptimizationReport['tableStats'] = [];

      for (const tableName of tables) {
        try {
          const [rowCountResult, sizeResult, indexResult] = await Promise.all([
            db.knex(tableName).count('* as count').first(),
            db.knex.raw(`
              SELECT pg_size_pretty(pg_total_relation_size(?)) as size
            `, [tableName]),
            db.knex.raw(`
              SELECT count(*) as index_count
              FROM pg_indexes 
              WHERE tablename = ?
            `, [tableName])
          ]);

          stats.push({
            tableName,
            rowCount: parseInt(rowCountResult?.count as string || '0'),
            size: sizeResult.rows[0]?.size || 'Unknown',
            indexCount: parseInt(indexResult.rows[0]?.index_count || '0')
          });
        } catch (error) {
          logger.warn(`Could not get stats for table ${tableName}`, { 
            error: (error as Error).message 
          });
        }
      }

      return stats;
    } catch (error) {
      logger.warn('Could not get table statistics', { error: (error as Error).message });
      return [];
    }
  }

  /**
   * Analyze connection pool health
   */
  private async analyzeConnectionPoolHealth(): Promise<QueryOptimizationReport['connectionPoolHealth']> {
    try {
      const poolStats = db.getConnectionPoolStats();
      const recommendations: string[] = [];
      let status: 'healthy' | 'warning' | 'critical' = 'healthy';

      const utilization = poolStats.used / (poolStats.used + poolStats.free) * 100;

      if (utilization > 90) {
        status = 'critical';
        recommendations.push('Connection pool utilization is very high (>90%). Consider increasing max pool size.');
      } else if (utilization > 70) {
        status = 'warning';
        recommendations.push('Connection pool utilization is high (>70%). Monitor for potential bottlenecks.');
      }

      if (poolStats.pendingAcquires > 5) {
        status = status === 'critical' ? 'critical' : 'warning';
        recommendations.push('High number of pending connection acquires. Consider optimizing query performance.');
      }

      if (poolStats.pendingCreates > 2) {
        status = status === 'critical' ? 'critical' : 'warning';
        recommendations.push('Connections are being created frequently. Check for connection leaks.');
      }

      if (recommendations.length === 0) {
        recommendations.push('Connection pool is operating within healthy parameters.');
      }

      return { status, recommendations };
    } catch (error) {
      logger.warn('Could not analyze connection pool health', { 
        error: (error as Error).message 
      });
      return {
        status: 'warning',
        recommendations: ['Could not analyze connection pool health']
      };
    }
  }

  /**
   * Get PostgreSQL-specific metrics
   */
  private async getPostgreSQLMetrics(): Promise<{
    cacheHitRatio: number;
    lockWaits: number;
  }> {
    const [cacheResult, lockResult] = await Promise.all([
      db.knex.raw(`
        SELECT 
          round(
            (sum(heap_blks_hit) / (sum(heap_blks_hit) + sum(heap_blks_read))) * 100, 
            2
          ) as cache_hit_ratio
        FROM pg_statio_user_tables
      `),
      db.knex.raw(`
        SELECT count(*) as lock_waits
        FROM pg_stat_activity 
        WHERE wait_event_type = 'Lock'
      `)
    ]);

    return {
      cacheHitRatio: parseFloat(cacheResult.rows[0]?.cache_hit_ratio || '0'),
      lockWaits: parseInt(lockResult.rows[0]?.lock_waits || '0')
    };
  }

  /**
   * Check if an index exists on specified columns
   */
  private async checkIndexExists(tableName: string, columns: string[]): Promise<boolean> {
    try {
      const result = await db.knex.raw(`
        SELECT indexname 
        FROM pg_indexes 
        WHERE tablename = ? 
        AND indexdef LIKE ?
      `, [tableName, `%${columns.join('%')}%`]);

      return result.rows.length > 0;
    } catch (error) {
      logger.warn(`Could not check index existence for ${tableName}`, { 
        error: (error as Error).message 
      });
      return false;
    }
  }

  /**
   * Optimize indexes based on recommendations
   */
  private async optimizeIndexes(): Promise<{
    applied: string[];
    warnings: string[];
  }> {
    const applied: string[] = [];
    const warnings: string[] = [];

    try {
      // This would implement actual index creation based on recommendations
      // For now, we'll just log what would be done
      const recommendations = await this.generateIndexRecommendations();
      
      for (const rec of recommendations) {
        if (rec.estimatedImpact === 'high') {
          // In a real implementation, you might create the index here
          warnings.push(`High-impact index recommended for ${rec.table}(${rec.columns.join(', ')}): ${rec.reason}`);
        }
      }

      return { applied, warnings };
    } catch (error) {
      warnings.push(`Index optimization failed: ${(error as Error).message}`);
      return { applied, warnings };
    }
  }

  /**
   * Perform data cleanup operations
   */
  private async performDataCleanup(): Promise<{
    applied: string[];
    warnings: string[];
  }> {
    const applied: string[] = [];
    const warnings: string[] = [];

    try {
      // Clean up old audit logs (older than 1 year)
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

      const deletedAuditLogs = await db.knex('audit_logs')
        .where('created_at', '<', oneYearAgo)
        .del();

      if (deletedAuditLogs > 0) {
        applied.push(`Cleaned up ${deletedAuditLogs} old audit log entries`);
      }

      // Clean up old conversation data (older than 6 months)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const deletedConversations = await db.knex('conversations')
        .where('started_at', '<', sixMonthsAgo)
        .whereNull('ticket_id') // Only delete conversations that didn't result in tickets
        .del();

      if (deletedConversations > 0) {
        applied.push(`Cleaned up ${deletedConversations} old conversation records`);
      }

      return { applied, warnings };
    } catch (error) {
      warnings.push(`Data cleanup failed: ${(error as Error).message}`);
      return { applied, warnings };
    }
  }

  /**
   * Schedule periodic optimization
   */
  schedulePeriodicOptimization(intervalHours: number = 24): NodeJS.Timeout {
    logger.info('Scheduling periodic database optimization', { intervalHours });
    
    return setInterval(async () => {
      try {
        logger.info('Running scheduled database optimization');
        await db.optimizeDatabase();
        
        // Generate and log optimization report
        const report = await this.generateOptimizationReport();
        if (report.slowQueries.length > 0 || report.connectionPoolHealth.status !== 'healthy') {
          logger.warn('Database optimization issues detected', {
            slowQueries: report.slowQueries.length,
            poolStatus: report.connectionPoolHealth.status
          });
        }
      } catch (error) {
        logger.error('Scheduled database optimization failed', { 
          error: (error as Error).message 
        });
      }
    }, intervalHours * 60 * 60 * 1000);
  }
}

// Export singleton instance
export const databaseOptimizationService = DatabaseOptimizationService.getInstance();