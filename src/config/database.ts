import knex, { Knex } from 'knex';
import { config } from './env';
import { logger } from './logger';
import knexConfig from '../knexfile';

interface QueryPerformanceMetrics {
  query: string;
  duration: number;
  timestamp: Date;
  bindings?: any[];
}

interface ConnectionPoolStats {
  used: number;
  free: number;
  pendingAcquires: number;
  pendingCreates: number;
}

class DatabaseConnection {
  private static instance: DatabaseConnection;
  private _knex: Knex | null = null;
  private queryMetrics: QueryPerformanceMetrics[] = [];
  private slowQueryThreshold: number = 1000; // 1 second
  private maxMetricsHistory: number = 1000;

  private constructor() {}

  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  public async connect(): Promise<Knex> {
    if (this._knex) {
      return this._knex;
    }

    try {
      const environment = config.app.env;
      const dbConfig = knexConfig[environment];

      if (!dbConfig) {
        throw new Error(`No database configuration found for environment: ${environment}`);
      }

      this._knex = knex(dbConfig);

      // Set up query monitoring and performance tracking
      this.setupQueryMonitoring();

      // Test the connection
      await this._knex.raw('SELECT 1');

      logger.info(`Database connected successfully`, { 
        environment,
        poolConfig: dbConfig.pool 
      });
      
      return this._knex;
    } catch (error) {
      logger.error('Database connection failed', { error: (error as Error).message });
      throw error;
    }
  }

  public get knex(): Knex {
    if (!this._knex) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this._knex;
  }

  public async disconnect(): Promise<void> {
    if (this._knex) {
      // Log final connection pool stats
      const poolStats = this.getConnectionPoolStats();
      logger.info('Database disconnecting', { finalPoolStats: poolStats });
      
      await this._knex.destroy();
      this._knex = null;
      logger.info('Database disconnected');
    }
  }

  public async healthCheck(): Promise<boolean> {
    try {
      if (!this._knex) {
        return false;
      }
      
      const startTime = Date.now();
      await this._knex.raw('SELECT 1');
      const duration = Date.now() - startTime;
      
      // Log health check performance
      if (duration > 100) {
        logger.warn('Slow database health check', { duration });
      }
      
      return true;
    } catch (error) {
      logger.error('Database health check failed', { error: (error as Error).message });
      return false;
    }
  }

  public async runMigrations(): Promise<void> {
    try {
      if (!this._knex) {
        throw new Error('Database not connected');
      }

      const [batchNo, log] = await this._knex.migrate.latest();

      if (log.length === 0) {
        logger.info('Database is already up to date');
      } else {
        logger.info(`Migration batch ${batchNo} completed`, { 
          migrationsRun: log.length,
          migrations: log 
        });
      }
    } catch (error) {
      logger.error('Migration failed', { error: (error as Error).message });
      throw error;
    }
  }

  public async rollbackMigration(): Promise<void> {
    try {
      if (!this._knex) {
        throw new Error('Database not connected');
      }

      const [batchNo, log] = await this._knex.migrate.rollback();

      if (log.length === 0) {
        logger.info('Already at the base migration');
      } else {
        logger.info(`Migration batch ${batchNo} rolled back`, { 
          migrationsRolledBack: log.length,
          migrations: log 
        });
      }
    } catch (error) {
      logger.error('Rollback failed', { error: (error as Error).message });
      throw error;
    }
  }

  public async seedDatabase(): Promise<void> {
    try {
      if (!this._knex) {
        throw new Error('Database not connected');
      }

      const [log] = await this._knex.seed.run();
      logger.info(`Database seeding completed`, { 
        seedFilesRun: log.length,
        seedFiles: log 
      });
    } catch (error) {
      logger.error('Seeding failed', { error: (error as Error).message });
      throw error;
    }
  }

  /**
   * Set up query monitoring and performance tracking
   */
  private setupQueryMonitoring(): void {
    if (!this._knex) return;

    // Monitor query performance
    this._knex.on('query', (queryData) => {
      const startTime = Date.now();
      
      queryData.response = queryData.response || Promise.resolve();
      queryData.response
        .then(() => {
          const duration = Date.now() - startTime;
          this.recordQueryMetrics(queryData.sql, duration, queryData.bindings);
        })
        .catch((error) => {
          const duration = Date.now() - startTime;
          this.recordQueryMetrics(queryData.sql, duration, queryData.bindings, error);
        });
    });

    // Monitor connection pool events
    this._knex.client.pool.on('acquireRequest', () => {
      logger.debug('Connection pool: acquire request');
    });

    this._knex.client.pool.on('acquireSuccess', () => {
      logger.debug('Connection pool: acquire success');
    });

    this._knex.client.pool.on('acquireFail', (error) => {
      logger.warn('Connection pool: acquire failed', { error: error.message });
    });

    this._knex.client.pool.on('createRequest', () => {
      logger.debug('Connection pool: create request');
    });

    this._knex.client.pool.on('createSuccess', () => {
      logger.debug('Connection pool: create success');
    });

    this._knex.client.pool.on('createFail', (error) => {
      logger.warn('Connection pool: create failed', { error: error.message });
    });

    this._knex.client.pool.on('destroySuccess', () => {
      logger.debug('Connection pool: destroy success');
    });

    this._knex.client.pool.on('poolDestroySuccess', () => {
      logger.info('Connection pool destroyed successfully');
    });
  }

  /**
   * Record query performance metrics
   */
  private recordQueryMetrics(
    query: string, 
    duration: number, 
    bindings?: any[], 
    error?: Error
  ): void {
    const metric: QueryPerformanceMetrics = {
      query: query.substring(0, 200), // Truncate long queries
      duration,
      timestamp: new Date(),
      bindings: bindings?.slice(0, 10) // Limit bindings for logging
    };

    // Log slow queries
    if (duration > this.slowQueryThreshold) {
      logger.warn('Slow query detected', {
        query: metric.query,
        duration,
        bindings: metric.bindings
      });
    }

    // Log query errors
    if (error) {
      logger.error('Query error', {
        query: metric.query,
        duration,
        error: error.message,
        bindings: metric.bindings
      });
    }

    // Store metrics for analysis
    this.queryMetrics.push(metric);
    
    // Keep only recent metrics
    if (this.queryMetrics.length > this.maxMetricsHistory) {
      this.queryMetrics = this.queryMetrics.slice(-this.maxMetricsHistory);
    }
  }

  /**
   * Get connection pool statistics
   */
  public getConnectionPoolStats(): ConnectionPoolStats {
    if (!this._knex) {
      return { used: 0, free: 0, pendingAcquires: 0, pendingCreates: 0 };
    }

    const pool = this._knex.client.pool;
    return {
      used: pool.numUsed(),
      free: pool.numFree(),
      pendingAcquires: pool.numPendingAcquires(),
      pendingCreates: pool.numPendingCreates()
    };
  }

  /**
   * Get query performance metrics
   */
  public getQueryMetrics(minutes: number = 60): {
    totalQueries: number;
    averageDuration: number;
    slowQueries: number;
    slowestQuery: QueryPerformanceMetrics | null;
  } {
    const cutoffTime = new Date(Date.now() - minutes * 60 * 1000);
    const recentMetrics = this.queryMetrics.filter(m => m.timestamp >= cutoffTime);

    if (recentMetrics.length === 0) {
      return {
        totalQueries: 0,
        averageDuration: 0,
        slowQueries: 0,
        slowestQuery: null
      };
    }

    const totalDuration = recentMetrics.reduce((sum, m) => sum + m.duration, 0);
    const slowQueries = recentMetrics.filter(m => m.duration > this.slowQueryThreshold);
    const slowestQuery = recentMetrics.reduce((slowest, current) => 
      current.duration > slowest.duration ? current : slowest
    );

    return {
      totalQueries: recentMetrics.length,
      averageDuration: Math.round(totalDuration / recentMetrics.length),
      slowQueries: slowQueries.length,
      slowestQuery
    };
  }

  /**
   * Optimize database performance
   */
  public async optimizeDatabase(): Promise<void> {
    if (!this._knex) {
      throw new Error('Database not connected');
    }

    try {
      logger.info('Starting database optimization...');

      // Update table statistics
      await this._knex.raw('ANALYZE');
      logger.info('Table statistics updated');

      // Vacuum analyze for PostgreSQL
      if (this._knex.client.config.client === 'postgresql') {
        await this._knex.raw('VACUUM ANALYZE');
        logger.info('Database vacuumed and analyzed');
      }

      logger.info('Database optimization completed');
    } catch (error) {
      logger.error('Database optimization failed', { error: (error as Error).message });
      throw error;
    }
  }

  /**
   * Get database performance report
   */
  public async getPerformanceReport(): Promise<{
    connectionPool: ConnectionPoolStats;
    queryMetrics: ReturnType<typeof this.getQueryMetrics>;
    databaseSize?: string;
    activeConnections?: number;
  }> {
    const report: any = {
      connectionPool: this.getConnectionPoolStats(),
      queryMetrics: this.getQueryMetrics()
    };

    if (this._knex) {
      try {
        // Get database size (PostgreSQL specific)
        if (this._knex.client.config.client === 'postgresql') {
          const sizeResult = await this._knex.raw(`
            SELECT pg_size_pretty(pg_database_size(current_database())) as size
          `);
          report.databaseSize = sizeResult.rows[0]?.size;

          // Get active connections
          const connectionsResult = await this._knex.raw(`
            SELECT count(*) as active_connections 
            FROM pg_stat_activity 
            WHERE state = 'active'
          `);
          report.activeConnections = parseInt(connectionsResult.rows[0]?.active_connections || '0');
        }
      } catch (error) {
        logger.warn('Could not retrieve additional database metrics', { 
          error: (error as Error).message 
        });
      }
    }

    return report;
  }

  /**
   * Set slow query threshold
   */
  public setSlowQueryThreshold(milliseconds: number): void {
    this.slowQueryThreshold = milliseconds;
    logger.info('Slow query threshold updated', { threshold: milliseconds });
  }

  /**
   * Clear query metrics history
   */
  public clearQueryMetrics(): void {
    this.queryMetrics = [];
    logger.info('Query metrics history cleared');
  }
}

// Export singleton instance
export const db = DatabaseConnection.getInstance();

// Export the knex instance getter for direct use
export const getKnex = (): Knex => db.knex;
