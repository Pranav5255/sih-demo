import { redis } from '../config/redis';
import { logger } from '../config/logger';
import { Ticket, Team, Category } from '../types/database';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string;
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  totalKeys: number;
  memoryUsage: string;
}

export class CacheService {
  private static instance: CacheService;
  private defaultTTL: number = 900; // 15 minutes
  private stats = {
    hits: 0,
    misses: 0
  };

  private constructor() {}

  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  /**
   * Generic cache get method
   */
  async get<T>(key: string, options?: CacheOptions): Promise<T | null> {
    try {
      const prefixedKey = this.getPrefixedKey(key, options?.prefix);
      const cached = await redis.get(prefixedKey);
      
      if (cached) {
        this.stats.hits++;
        logger.debug('Cache hit', { key: prefixedKey });
        return JSON.parse(cached) as T;
      }
      
      this.stats.misses++;
      logger.debug('Cache miss', { key: prefixedKey });
      return null;
    } catch (error) {
      logger.error('Cache get error', { key, error: (error as Error).message });
      return null;
    }
  }

  /**
   * Generic cache set method
   */
  async set<T>(key: string, value: T, options?: CacheOptions): Promise<boolean> {
    try {
      const prefixedKey = this.getPrefixedKey(key, options?.prefix);
      const ttl = options?.ttl || this.defaultTTL;
      const serialized = JSON.stringify(value);
      
      await redis.set(prefixedKey, serialized, ttl);
      logger.debug('Cache set', { key: prefixedKey, ttl });
      return true;
    } catch (error) {
      logger.error('Cache set error', { key, error: (error as Error).message });
      return false;
    }
  }

  /**
   * Delete cache entry
   */
  async delete(key: string, options?: CacheOptions): Promise<boolean> {
    try {
      const prefixedKey = this.getPrefixedKey(key, options?.prefix);
      const result = await redis.del(prefixedKey);
      logger.debug('Cache delete', { key: prefixedKey, deleted: result > 0 });
      return result > 0;
    } catch (error) {
      logger.error('Cache delete error', { key, error: (error as Error).message });
      return false;
    }
  }

  /**
   * Delete multiple cache entries by pattern
   */
  async deletePattern(pattern: string, options?: CacheOptions): Promise<number> {
    try {
      const prefixedPattern = this.getPrefixedKey(pattern, options?.prefix);
      const client = redis.client;
      const keys = await client.keys(prefixedPattern);
      
      if (keys.length === 0) {
        return 0;
      }
      
      const result = await client.del(keys);
      logger.debug('Cache pattern delete', { pattern: prefixedPattern, deleted: result });
      return result;
    } catch (error) {
      logger.error('Cache pattern delete error', { pattern, error: (error as Error).message });
      return 0;
    }
  }

  /**
   * Cache ticket data
   */
  async cacheTicket(ticket: Ticket, ttl?: number): Promise<boolean> {
    const key = `ticket:${ticket.ticket_id}`;
    return this.set(key, ticket, { ttl: ttl || 900 }); // 15 minutes default
  }

  /**
   * Get cached ticket
   */
  async getCachedTicket(ticketId: string): Promise<Ticket | null> {
    const key = `ticket:${ticketId}`;
    return this.get<Ticket>(key);
  }

  /**
   * Cache user tickets list
   */
  async cacheUserTickets(
    userId: string, 
    tickets: { data: Ticket[]; total: number; limit: number; offset: number },
    filters?: any,
    ttl?: number
  ): Promise<boolean> {
    const filterHash = filters ? this.hashObject(filters) : 'default';
    const key = `user_tickets:${userId}:${filterHash}`;
    return this.set(key, tickets, { ttl: ttl || 300 }); // 5 minutes default
  }

  /**
   * Get cached user tickets
   */
  async getCachedUserTickets(
    userId: string, 
    filters?: any
  ): Promise<{ data: Ticket[]; total: number; limit: number; offset: number } | null> {
    const filterHash = filters ? this.hashObject(filters) : 'default';
    const key = `user_tickets:${userId}:${filterHash}`;
    return this.get<{ data: Ticket[]; total: number; limit: number; offset: number }>(key);
  }

  /**
   * Cache team data
   */
  async cacheTeam(team: Team, ttl?: number): Promise<boolean> {
    const key = `team:${team.team_id}`;
    return this.set(key, team, { ttl: ttl || 3600 }); // 1 hour default
  }

  /**
   * Get cached team
   */
  async getCachedTeam(teamId: string): Promise<Team | null> {
    const key = `team:${teamId}`;
    return this.get<Team>(key);
  }

  /**
   * Cache all teams
   */
  async cacheAllTeams(teams: Team[], ttl?: number): Promise<boolean> {
    const key = 'teams:all';
    return this.set(key, teams, { ttl: ttl || 3600 }); // 1 hour default
  }

  /**
   * Get cached teams
   */
  async getCachedAllTeams(): Promise<Team[] | null> {
    const key = 'teams:all';
    return this.get<Team[]>(key);
  }

  /**
   * Cache category data
   */
  async cacheCategory(category: Category, ttl?: number): Promise<boolean> {
    const key = `category:${category.category_id}`;
    return this.set(key, category, { ttl: ttl || 3600 }); // 1 hour default
  }

  /**
   * Get cached category
   */
  async getCachedCategory(categoryId: string): Promise<Category | null> {
    const key = `category:${categoryId}`;
    return this.get<Category>(key);
  }

  /**
   * Cache all categories
   */
  async cacheAllCategories(categories: Category[], ttl?: number): Promise<boolean> {
    const key = 'categories:all';
    return this.set(key, categories, { ttl: ttl || 3600 }); // 1 hour default
  }

  /**
   * Get cached categories
   */
  async getCachedAllCategories(): Promise<Category[] | null> {
    const key = 'categories:all';
    return this.get<Category[]>(key);
  }

  /**
   * Cache search results
   */
  async cacheSearchResults(
    searchTerm: string,
    filters: any,
    results: Ticket[],
    ttl?: number
  ): Promise<boolean> {
    const searchHash = this.hashObject({ searchTerm, ...filters });
    const key = `search:${searchHash}`;
    return this.set(key, results, { ttl: ttl || 300 }); // 5 minutes default
  }

  /**
   * Get cached search results
   */
  async getCachedSearchResults(searchTerm: string, filters: any): Promise<Ticket[] | null> {
    const searchHash = this.hashObject({ searchTerm, ...filters });
    const key = `search:${searchHash}`;
    return this.get<Ticket[]>(key);
  }

  /**
   * Cache ticket statistics
   */
  async cacheTicketStats(
    stats: {
      total: number;
      open: number;
      assigned: number;
      resolved: number;
      closed: number;
      byPriority: Record<string, number>;
    },
    ttl?: number
  ): Promise<boolean> {
    const key = 'stats:tickets';
    return this.set(key, stats, { ttl: ttl || 600 }); // 10 minutes default
  }

  /**
   * Get cached ticket statistics
   */
  async getCachedTicketStats(): Promise<{
    total: number;
    open: number;
    assigned: number;
    resolved: number;
    closed: number;
    byPriority: Record<string, number>;
  } | null> {
    const key = 'stats:tickets';
    return this.get(key);
  }

  /**
   * Invalidate ticket-related caches when ticket is modified
   */
  async invalidateTicketCaches(ticketId: string, userId?: string): Promise<void> {
    try {
      // Delete specific ticket cache
      await this.delete(`ticket:${ticketId}`);
      
      // Delete user tickets cache if userId provided
      if (userId) {
        await this.deletePattern(`user_tickets:${userId}:*`);
      }
      
      // Delete search results cache
      await this.deletePattern('search:*');
      
      // Delete ticket statistics cache
      await this.delete('stats:tickets');
      
      logger.debug('Ticket caches invalidated', { ticketId, userId });
    } catch (error) {
      logger.error('Error invalidating ticket caches', { 
        ticketId, 
        userId, 
        error: (error as Error).message 
      });
    }
  }

  /**
   * Invalidate team-related caches
   */
  async invalidateTeamCaches(teamId?: string): Promise<void> {
    try {
      if (teamId) {
        await this.delete(`team:${teamId}`);
      }
      await this.delete('teams:all');
      
      logger.debug('Team caches invalidated', { teamId });
    } catch (error) {
      logger.error('Error invalidating team caches', { 
        teamId, 
        error: (error as Error).message 
      });
    }
  }

  /**
   * Invalidate category-related caches
   */
  async invalidateCategoryCaches(categoryId?: string): Promise<void> {
    try {
      if (categoryId) {
        await this.delete(`category:${categoryId}`);
      }
      await this.delete('categories:all');
      
      logger.debug('Category caches invalidated', { categoryId });
    } catch (error) {
      logger.error('Error invalidating category caches', { 
        categoryId, 
        error: (error as Error).message 
      });
    }
  }

  /**
   * Warm up commonly accessed data
   */
  async warmUpCache(): Promise<void> {
    try {
      logger.info('Starting cache warm-up process');
      
      // This would typically be called during application startup
      // and would pre-load frequently accessed data
      
      // Note: Actual data loading would be done by the respective services
      // This method provides the framework for cache warming
      
      logger.info('Cache warm-up completed');
    } catch (error) {
      logger.error('Error during cache warm-up', { error: (error as Error).message });
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<CacheStats> {
    try {
      const client = redis.client;
      const info = await client.info('memory');
      const keyCount = await client.dbSize();
      
      const memoryMatch = info.match(/used_memory_human:([^\r\n]+)/);
      const memoryUsage = memoryMatch?.[1]?.trim() || 'Unknown';
      
      const totalRequests = this.stats.hits + this.stats.misses;
      const hitRate = totalRequests > 0 ? (this.stats.hits / totalRequests) * 100 : 0;
      
      return {
        hits: this.stats.hits,
        misses: this.stats.misses,
        hitRate: Math.round(hitRate * 100) / 100,
        totalKeys: keyCount,
        memoryUsage
      };
    } catch (error) {
      logger.error('Error getting cache stats', { error: (error as Error).message });
      return {
        hits: this.stats.hits,
        misses: this.stats.misses,
        hitRate: 0,
        totalKeys: 0,
        memoryUsage: 'Unknown'
      };
    }
  }

  /**
   * Clear all cache
   */
  async clearAll(): Promise<boolean> {
    try {
      await redis.flushAll();
      this.stats.hits = 0;
      this.stats.misses = 0;
      logger.info('All cache cleared');
      return true;
    } catch (error) {
      logger.error('Error clearing cache', { error: (error as Error).message });
      return false;
    }
  }

  /**
   * Health check for cache service
   */
  async healthCheck(): Promise<boolean> {
    try {
      return await redis.healthCheck();
    } catch (error) {
      logger.error('Cache health check failed', { error: (error as Error).message });
      return false;
    }
  }

  /**
   * Generate prefixed cache key
   */
  private getPrefixedKey(key: string, prefix?: string): string {
    const defaultPrefix = 'powergrid';
    const actualPrefix = prefix || defaultPrefix;
    return `${actualPrefix}:${key}`;
  }

  /**
   * Generate hash for complex objects to use as cache keys
   */
  private hashObject(obj: any): string {
    const str = JSON.stringify(obj, Object.keys(obj).sort());
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
  }
}

// Export singleton instance
export const cacheService = CacheService.getInstance();