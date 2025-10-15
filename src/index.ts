import 'dotenv/config'; // ensures process.env variables are loaded
import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env';
import { db } from './config/database';
import { redis } from './config/redis';
import { logError, logInfo } from './config/logger';
import { WebSocketService } from './services/WebSocketService';
import { MultiChannelNotificationService } from './services/MultiChannelNotificationService';
import { ticketService } from './services';
import { cacheWarmupService, cacheMonitoringService, databaseOptimizationService } from './services';
import routes from './routes';

class Application {
  private app: express.Application;
  private httpServer: any;
  private webSocketService: WebSocketService;
  private multiChannelNotificationService: MultiChannelNotificationService;

  constructor() {
    this.app = express();
    this.httpServer = createServer(this.app);
    this.webSocketService = new WebSocketService(this.httpServer);
    this.multiChannelNotificationService = new MultiChannelNotificationService(this.webSocketService);
    
    // Set up service dependencies
    this.setupServiceDependencies();
    
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private async initializeCacheServices(): Promise<void> {
    try {
      logInfo('Initializing cache services...');

      // Start cache monitoring
      cacheMonitoringService.startMonitoring(5); // Monitor every 5 minutes
      logInfo('Cache monitoring started');

      // Warm up cache with commonly accessed data
      await cacheWarmupService.warmUpCache();
      logInfo('Cache warm-up completed');

      // Schedule periodic cache refresh
      cacheWarmupService.schedulePeriodicRefresh(60); // Refresh every hour
      logInfo('Periodic cache refresh scheduled');

      // Schedule periodic database optimization
      databaseOptimizationService.schedulePeriodicOptimization(24); // Optimize daily
      logInfo('Periodic database optimization scheduled');

    } catch (error) {
      logError(error as Error, { context: 'Cache services initialization' });
      // Don't fail startup if cache initialization fails
      logInfo('Cache services initialization failed, continuing without caching');
    }
  }

  private setupServiceDependencies(): void {
    // Inject WebSocket service into other services that need real-time updates
    ticketService.setWebSocketService(this.webSocketService);
    
    // Set up multi-channel notification service
    this.multiChannelNotificationService.setWebSocketService(this.webSocketService);
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet());

    // CORS configuration
    this.app.use(
      cors({
        origin: config.app.isDevelopment ? true : ['https://powergrid.com'],
        credentials: true,
      })
    );

    // Body parsing middleware
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Request logging
    this.app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        const duration = Date.now() - start;
        logInfo('HTTP Request', {
          method: req.method,
          url: req.url,
          statusCode: res.statusCode,
          duration: `${duration}ms`,
          userAgent: req.get('User-Agent'),
        });
      });
      next();
    });
  }

  private setupRoutes(): void {
    // Health check endpoint
    this.app.get('/health', async (_req, res) => {
      try {
        const dbHealth = await db.healthCheck();
        const redisHealth = await redis.healthCheck();

        const health = {
          status: 'ok',
          timestamp: new Date().toISOString(),
          services: {
            database: dbHealth ? 'healthy' : 'unhealthy',
            redis: redisHealth ? 'healthy' : 'unhealthy',
          },
          version: process.env['npm_package_version'] || '1.0.0',
          environment: config.app.env,
        };

        const overallHealth = dbHealth && redisHealth;
        res.status(overallHealth ? 200 : 503).json(health);
      } catch (error) {
        logError(error as Error, { endpoint: '/health' });
        res.status(503).json({
          status: 'error',
          message: 'Health check failed',
          timestamp: new Date().toISOString(),
        });
      }
    });

    // API version endpoint
    this.app.get(`/api/${config.app.apiVersion}`, (_req, res) => {
      res.json({
        message: 'POWERGRID Unified IT Ticketing System API',
        version: config.app.apiVersion,
        environment: config.app.env,
        timestamp: new Date().toISOString(),
      });
    });

    // Mount API routes
    this.app.use(`/api/${config.app.apiVersion}`, routes);

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.originalUrl} not found`,
        timestamp: new Date().toISOString(),
      });
    });
  }

  private setupErrorHandling(): void {
    // Global error handler
    this.app.use(
      (error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
        logError(error, {
          method: req.method,
          url: req.url,
          body: req.body,
          params: req.params,
          query: req.query,
        });

        if (res.headersSent) {
          return next(error);
        }

        const statusCode = (error as any).statusCode || 500;
        const message = config.app.isProduction ? 'Internal Server Error' : error.message;

        res.status(statusCode).json({
          error: 'Internal Server Error',
          message,
          timestamp: new Date().toISOString(),
          ...(config.app.isDevelopment && { stack: error.stack }),
        });
      }
    );
  }

  public async start(): Promise<void> {
    try {
      // Initialize database connection
      await db.connect();
      logInfo('Database connection established');

      // Run database migrations
      await db.runMigrations();
      logInfo('Database migrations completed');

      // Initialize Redis connection
      await redis.connect();
      logInfo('Redis connection established');

      // Initialize cache services
      await this.initializeCacheServices();

      // Start the server
      this.httpServer.listen(config.app.port, () => {
        logInfo(`🚀 Server running on port ${config.app.port}`, {
          environment: config.app.env,
          port: config.app.port,
          apiVersion: config.app.apiVersion,
          websocket: 'enabled',
        });
      });
    } catch (error) {
      logError(error as Error, { context: 'Application startup' });
      process.exit(1);
    }
  }

  public async shutdown(): Promise<void> {
    logInfo('Shutting down application...');

    try {
      // Stop cache monitoring
      cacheMonitoringService.stopMonitoring();
      
      await db.disconnect();
      await redis.disconnect();
      logInfo('Application shutdown complete');
    } catch (error) {
      logError(error as Error, { context: 'Application shutdown' });
    }
  }

  public getApp(): express.Application {
    return this.app;
  }

  public getWebSocketService(): WebSocketService {
    return this.webSocketService;
  }

  public getMultiChannelNotificationService(): MultiChannelNotificationService {
    return this.multiChannelNotificationService;
  }
}

// Create application instance
const application = new Application();

// Graceful shutdown handling
process.on('SIGTERM', async () => {
  logInfo('SIGTERM received, shutting down gracefully');
  await application.shutdown();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logInfo('SIGINT received, shutting down gracefully');
  await application.shutdown();
  process.exit(0);
});

// Handle uncaught exceptions
process.on('uncaughtException', error => {
  logError(error, { context: 'Uncaught Exception' });
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logError(new Error(`Unhandled Rejection: ${reason}`), {
    context: 'Unhandled Promise Rejection',
    promise: promise.toString(),
  });
  process.exit(1);
});

// Start the application
if (require.main === module) {
  application.start().catch(error => {
    logError(error, { context: 'Application startup failed' });
    process.exit(1);
  });
}

export default application;
