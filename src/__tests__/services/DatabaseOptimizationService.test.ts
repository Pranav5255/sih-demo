import { databaseOptimizationService } from '../../services/DatabaseOptimizationService';
import { db } from '../../config/database';

// Mock the database connection
jest.mock('../../config/database', () => ({
  db: {
    knex: {
      client: {
        config: {
          client: 'postgresql'
        }
      },
      raw: jest.fn(),
      from: jest.fn(() => ({
        count: jest.fn(() => ({
          first: jest.fn()
        }))
      }))
    },
    getPerformanceReport: jest.fn(),
    getQueryMetrics: jest.fn(),
    getConnectionPoolStats: jest.fn(),
    optimizeDatabase: jest.fn(),
  },
}));

describe('DatabaseOptimizationService', () => {
  const mockDb = db as jest.Mocked<typeof db>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getHealthMetrics', () => {
    it('should return comprehensive health metrics', async () => {
      const mockPerformanceReport = {
        connectionPool: {
          used: 5,
          free: 15,
          pendingAcquires: 0,
          pendingCreates: 0
        },
        queryMetrics: {
          averageDuration: 150,
          slowQueries: 2,
          totalQueries: 100
        },
        databaseSize: '50MB',
        activeConnections: 8
      };

      mockDb.getPerformanceReport.mockResolvedValue(mockPerformanceReport);

      // Mock PostgreSQL-specific queries
      mockDb.knex.raw
        .mockResolvedValueOnce({
          rows: [{ cache_hit_ratio: '95.5' }]
        })
        .mockResolvedValueOnce({
          rows: [{ lock_waits: '0' }]
        });

      const metrics = await databaseOptimizationService.getHealthMetrics();

      expect(metrics).toEqual({
        connectionPool: {
          used: 5,
          free: 15,
          pendingAcquires: 0,
          pendingCreates: 0,
          utilization: 25
        },
        queryPerformance: {
          averageQueryTime: 150,
          slowQueryCount: 2,
          totalQueries: 100
        },
        databaseSize: '50MB',
        activeConnections: 8,
        cacheHitRatio: 95.5,
        lockWaits: 0
      });
    });

    it('should handle errors gracefully', async () => {
      mockDb.getPerformanceReport.mockRejectedValue(new Error('Database error'));

      await expect(databaseOptimizationService.getHealthMetrics()).rejects.toThrow('Database error');
    });
  });

  describe('generateOptimizationReport', () => {
    it('should generate comprehensive optimization report', async () => {
      // Mock performance report
      mockDb.getPerformanceReport.mockResolvedValue({
        connectionPool: {
          used: 5,
          free: 15,
          pendingAcquires: 0,
          pendingCreates: 0
        },
        queryMetrics: {
          averageDuration: 150,
          slowQueries: 2,
          totalQueries: 100,
          slowestQuery: {
            query: 'SELECT * FROM tickets WHERE user_id = ?',
            duration: 2500,
            timestamp: new Date(),
            bindings: ['user-123']
          }
        }
      });

      mockDb.getQueryMetrics.mockReturnValue({
        totalQueries: 100,
        averageDuration: 150,
        slowQueries: 2,
        slowestQuery: {
          query: 'SELECT * FROM tickets WHERE user_id = ?',
          duration: 2500,
          timestamp: new Date(),
          bindings: ['user-123']
        }
      });

      mockDb.getConnectionPoolStats.mockReturnValue({
        used: 5,
        free: 15,
        pendingAcquires: 0,
        pendingCreates: 0
      });

      // Mock table statistics queries
      const mockTableQueries = [
        { count: '1000' }, // tickets count
        { rows: [{ size: '10MB' }] }, // tickets size
        { rows: [{ index_count: '5' }] }, // tickets indexes
      ];

      let queryCallCount = 0;
      mockDb.knex.raw.mockImplementation(() => {
        const result = mockTableQueries[queryCallCount % mockTableQueries.length];
        queryCallCount++;
        return Promise.resolve(result);
      });

      // Mock knex table queries
      const mockKnexTable = {
        count: jest.fn(() => ({
          first: jest.fn(() => Promise.resolve({ count: '1000' }))
        }))
      };
      (mockDb.knex as any).mockReturnValue(mockKnexTable);

      // Mock index existence check
      mockDb.knex.raw.mockResolvedValue({ rows: [] }); // No existing indexes

      const report = await databaseOptimizationService.generateOptimizationReport();

      expect(report).toHaveProperty('slowQueries');
      expect(report).toHaveProperty('indexRecommendations');
      expect(report).toHaveProperty('tableStats');
      expect(report).toHaveProperty('connectionPoolHealth');

      expect(report.connectionPoolHealth.status).toBe('healthy');
      expect(report.slowQueries.length).toBeGreaterThanOrEqual(0);
      expect(report.indexRecommendations.length).toBeGreaterThan(0);
    });
  });

  describe('optimizeDatabase', () => {
    it('should perform database optimization', async () => {
      const mockBeforeMetrics = {
        connectionPool: {
          used: 10,
          free: 10,
          pendingAcquires: 2,
          pendingCreates: 1,
          utilization: 50
        },
        queryPerformance: {
          averageQueryTime: 200,
          slowQueryCount: 5,
          totalQueries: 100
        },
        databaseSize: '100MB',
        activeConnections: 15
      };

      const mockAfterMetrics = {
        connectionPool: {
          used: 8,
          free: 12,
          pendingAcquires: 0,
          pendingCreates: 0,
          utilization: 40
        },
        queryPerformance: {
          averageQueryTime: 150,
          slowQueryCount: 2,
          totalQueries: 100
        },
        databaseSize: '95MB',
        activeConnections: 12
      };

      // Mock the getHealthMetrics calls
      jest.spyOn(databaseOptimizationService, 'getHealthMetrics')
        .mockResolvedValueOnce(mockBeforeMetrics)
        .mockResolvedValueOnce(mockAfterMetrics);

      mockDb.optimizeDatabase.mockResolvedValue(undefined);

      // Mock cleanup operations
      const mockKnexDelete = {
        where: jest.fn(() => ({
          del: jest.fn(() => Promise.resolve(10))
        })),
        whereNull: jest.fn(() => ({
          del: jest.fn(() => Promise.resolve(5))
        }))
      };

      (mockDb.knex as any).mockReturnValue(mockKnexDelete);

      const result = await databaseOptimizationService.optimizeDatabase();

      expect(result).toHaveProperty('optimizationsApplied');
      expect(result).toHaveProperty('warnings');
      expect(result).toHaveProperty('performance');
      expect(result.performance.before).toEqual(mockBeforeMetrics);
      expect(result.performance.after).toEqual(mockAfterMetrics);
      expect(result.optimizationsApplied.length).toBeGreaterThan(0);
    });

    it('should handle optimization errors gracefully', async () => {
      mockDb.optimizeDatabase.mockRejectedValue(new Error('Optimization failed'));

      await expect(databaseOptimizationService.optimizeDatabase()).rejects.toThrow('Optimization failed');
    });
  });

  describe('schedulePeriodicOptimization', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should schedule periodic optimization', () => {
      const intervalId = databaseOptimizationService.schedulePeriodicOptimization(1); // 1 hour

      expect(intervalId).toBeDefined();
      expect(typeof intervalId).toBe('object'); // NodeJS.Timeout

      clearInterval(intervalId);
    });

    it('should run optimization on schedule', async () => {
      mockDb.optimizeDatabase.mockResolvedValue(undefined);
      
      // Mock generateOptimizationReport
      jest.spyOn(databaseOptimizationService, 'generateOptimizationReport')
        .mockResolvedValue({
          slowQueries: [],
          indexRecommendations: [],
          tableStats: [],
          connectionPoolHealth: {
            status: 'healthy',
            recommendations: []
          }
        });

      const intervalId = databaseOptimizationService.schedulePeriodicOptimization(1);

      // Fast-forward time by 1 hour
      jest.advanceTimersByTime(60 * 60 * 1000);

      // Wait for async operations
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(mockDb.optimizeDatabase).toHaveBeenCalled();

      clearInterval(intervalId);
    });
  });
});