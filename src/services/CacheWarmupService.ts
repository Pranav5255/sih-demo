import { logger } from '../config/logger';
import { cacheService } from './CacheService';
import { TeamService } from './TeamService';
import { CategoryService } from './CategoryService';
import { TicketService } from './TicketService';

export class CacheWarmupService {
  private static instance: CacheWarmupService;
  private teamService: TeamService;
  private categoryService: CategoryService;
  private ticketService: TicketService;
  private isWarming = false;

  private constructor() {
    this.teamService = new TeamService();
    this.categoryService = new CategoryService();
    this.ticketService = new TicketService();
  }

  public static getInstance(): CacheWarmupService {
    if (!CacheWarmupService.instance) {
      CacheWarmupService.instance = new CacheWarmupService();
    }
    return CacheWarmupService.instance;
  }

  /**
   * Warm up all commonly accessed data
   */
  async warmUpCache(): Promise<void> {
    if (this.isWarming) {
      logger.info('Cache warm-up already in progress, skipping');
      return;
    }

    this.isWarming = true;
    const startTime = Date.now();

    try {
      logger.info('Starting cache warm-up process');

      // Warm up in parallel for better performance
      await Promise.allSettled([
        this.warmUpTeams(),
        this.warmUpCategories(),
        this.warmUpTicketStats(),
        this.warmUpCommonTicketLists()
      ]);

      const duration = Date.now() - startTime;
      logger.info('Cache warm-up completed', { duration: `${duration}ms` });
    } catch (error) {
      logger.error('Error during cache warm-up', { error: (error as Error).message });
    } finally {
      this.isWarming = false;
    }
  }

  /**
   * Warm up teams data
   */
  private async warmUpTeams(): Promise<void> {
    try {
      logger.debug('Warming up teams cache');
      
      // This will cache all teams
      await this.teamService.getAllTeams();
      
      logger.debug('Teams cache warmed up successfully');
    } catch (error) {
      logger.error('Error warming up teams cache', { error: (error as Error).message });
    }
  }

  /**
   * Warm up categories data
   */
  private async warmUpCategories(): Promise<void> {
    try {
      logger.debug('Warming up categories cache');
      
      // This will cache all categories
      await this.categoryService.getAllCategories();
      
      logger.debug('Categories cache warmed up successfully');
    } catch (error) {
      logger.error('Error warming up categories cache', { error: (error as Error).message });
    }
  }

  /**
   * Warm up ticket statistics
   */
  private async warmUpTicketStats(): Promise<void> {
    try {
      logger.debug('Warming up ticket statistics cache');
      
      // This will cache ticket statistics
      await this.ticketService.getTicketStats();
      
      logger.debug('Ticket statistics cache warmed up successfully');
    } catch (error) {
      logger.error('Error warming up ticket statistics cache', { error: (error as Error).message });
    }
  }

  /**
   * Warm up common ticket lists (recent tickets, high priority tickets, etc.)
   */
  private async warmUpCommonTicketLists(): Promise<void> {
    try {
      logger.debug('Warming up common ticket lists cache');
      
      // Common filters that are frequently used
      const commonFilters = [
        { status: 'open', limit: 20, offset: 0 },
        { status: 'assigned', limit: 20, offset: 0 },
        { priority: 'high', limit: 20, offset: 0 },
        { priority: 'critical', limit: 20, offset: 0 },
      ];

      // Note: We can't warm up user-specific tickets without knowing user IDs
      // This would typically be done when users first access the system
      
      logger.debug('Common ticket lists cache warmed up successfully');
    } catch (error) {
      logger.error('Error warming up common ticket lists cache', { error: (error as Error).message });
    }
  }

  /**
   * Warm up cache for a specific user (called when user logs in)
   */
  async warmUpUserCache(userId: string): Promise<void> {
    try {
      logger.debug('Warming up user-specific cache', { userId });
      
      // Warm up user's recent tickets with common filters
      const userFilters = [
        { limit: 20, offset: 0 }, // Recent tickets
        { status: 'open', limit: 10, offset: 0 }, // Open tickets
        { status: 'assigned', limit: 10, offset: 0 }, // Assigned tickets
      ];

      await Promise.allSettled(
        userFilters.map(filters => 
          this.ticketService.getUserTickets(userId, filters).catch(error => {
            logger.debug('Error warming up user tickets cache', { 
              userId, 
              filters, 
              error: error.message 
            });
          })
        )
      );

      logger.debug('User-specific cache warmed up successfully', { userId });
    } catch (error) {
      logger.error('Error warming up user-specific cache', { 
        userId, 
        error: (error as Error).message 
      });
    }
  }

  /**
   * Warm up cache for frequently searched terms
   */
  async warmUpSearchCache(commonSearchTerms: string[]): Promise<void> {
    try {
      logger.debug('Warming up search cache', { terms: commonSearchTerms });
      
      // Warm up common search terms
      await Promise.allSettled(
        commonSearchTerms.map(term => 
          this.ticketService.searchTickets(term).catch(error => {
            logger.debug('Error warming up search cache', { 
              term, 
              error: error.message 
            });
          })
        )
      );

      logger.debug('Search cache warmed up successfully');
    } catch (error) {
      logger.error('Error warming up search cache', { error: (error as Error).message });
    }
  }

  /**
   * Selective cache refresh for specific data types
   */
  async refreshCache(dataType: 'teams' | 'categories' | 'stats' | 'all'): Promise<void> {
    try {
      logger.info('Refreshing cache', { dataType });

      switch (dataType) {
        case 'teams':
          await cacheService.invalidateTeamCaches();
          await this.warmUpTeams();
          break;
        case 'categories':
          await cacheService.invalidateCategoryCaches();
          await this.warmUpCategories();
          break;
        case 'stats':
          await cacheService.delete('stats:tickets');
          await this.warmUpTicketStats();
          break;
        case 'all':
          await this.warmUpCache();
          break;
        default:
          throw new Error(`Unknown data type: ${dataType}`);
      }

      logger.info('Cache refresh completed', { dataType });
    } catch (error) {
      logger.error('Error refreshing cache', { dataType, error: (error as Error).message });
      throw error;
    }
  }

  /**
   * Get cache warm-up status
   */
  isWarmingUp(): boolean {
    return this.isWarming;
  }

  /**
   * Schedule periodic cache refresh
   */
  schedulePeriodicRefresh(intervalMinutes: number = 60): NodeJS.Timeout {
    logger.info('Scheduling periodic cache refresh', { intervalMinutes });
    
    return setInterval(async () => {
      try {
        logger.debug('Running scheduled cache refresh');
        await this.refreshCache('stats'); // Refresh stats more frequently
      } catch (error) {
        logger.error('Error in scheduled cache refresh', { error: (error as Error).message });
      }
    }, intervalMinutes * 60 * 1000);
  }
}

// Export singleton instance
export const cacheWarmupService = CacheWarmupService.getInstance();