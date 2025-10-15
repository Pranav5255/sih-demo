import { cacheService } from '../../services/CacheService';
import { redis } from '../../config/redis';
import { Ticket, Team, Category } from '../../types/database';

// Mock Redis
jest.mock('../../config/redis', () => ({
  redis: {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    client: {
      keys: jest.fn(),
      del: jest.fn(),
      info: jest.fn(),
      dbSize: jest.fn(),
    },
    flushAll: jest.fn(),
    healthCheck: jest.fn(),
  },
}));

describe('CacheService', () => {
  const mockRedis = redis as jest.Mocked<typeof redis>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Basic Cache Operations', () => {
    it('should get cached data successfully', async () => {
      const testData = { id: '1', name: 'test' };
      mockRedis.get.mockResolvedValue(JSON.stringify(testData));

      const result = await cacheService.get<typeof testData>('test-key');

      expect(result).toEqual(testData);
      expect(mockRedis.get).toHaveBeenCalledWith('powergrid:test-key');
    });

    it('should return null for cache miss', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await cacheService.get('non-existent-key');

      expect(result).toBeNull();
    });

    it('should set cache data successfully', async () => {
      const testData = { id: '1', name: 'test' };
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.set('test-key', testData, { ttl: 300 });

      expect(result).toBe(true);
      expect(mockRedis.set).toHaveBeenCalledWith('powergrid:test-key', JSON.stringify(testData), 300);
    });

    it('should delete cache entry successfully', async () => {
      mockRedis.del.mockResolvedValue(1);

      const result = await cacheService.delete('test-key');

      expect(result).toBe(true);
      expect(mockRedis.del).toHaveBeenCalledWith('powergrid:test-key');
    });

    it('should handle cache errors gracefully', async () => {
      mockRedis.get.mockRejectedValue(new Error('Redis connection failed'));

      const result = await cacheService.get('test-key');

      expect(result).toBeNull();
    });
  });

  describe('Ticket Caching', () => {
    const mockTicket: Ticket = {
      ticket_id: 'ticket-123',
      source: 'chatbot',
      user_id: 'user-123',
      subject: 'Test Ticket',
      description: 'Test Description',
      status: 'open',
      priority: 'medium',
      category: 'Software Support',
      assigned_team: 'IT Support',
      external_glpi_id: undefined,
      external_solman_id: undefined,
      created_at: new Date(),
      updated_at: new Date(),
      resolved_at: undefined,
      closed_at: undefined,
    };

    it('should cache ticket successfully', async () => {
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheTicket(mockTicket);

      expect(result).toBe(true);
      expect(mockRedis.set).toHaveBeenCalledWith(
        'powergrid:ticket:ticket-123',
        JSON.stringify(mockTicket),
        900
      );
    });

    it('should get cached ticket successfully', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockTicket));

      const result = await cacheService.getCachedTicket('ticket-123');

      expect(result).toEqual(mockTicket);
      expect(mockRedis.get).toHaveBeenCalledWith('powergrid:ticket:ticket-123');
    });

    it('should cache user tickets successfully', async () => {
      const userTickets = {
        data: [mockTicket],
        total: 1,
        limit: 20,
        offset: 0,
      };
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheUserTickets('user-123', userTickets);

      expect(result).toBe(true);
    });
  });

  describe('Team Caching', () => {
    const mockTeam: Team = {
      team_id: 'team-123',
      team_name: 'IT Support',
      email: 'it-support@powergrid.com',
      manager_email: 'manager@powergrid.com',
      sms_notification_enabled: true,
      created_at: new Date(),
      updated_at: new Date(),
    };

    it('should cache team successfully', async () => {
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheTeam(mockTeam);

      expect(result).toBe(true);
      expect(mockRedis.set).toHaveBeenCalledWith(
        'powergrid:team:team-123',
        JSON.stringify(mockTeam),
        3600
      );
    });

    it('should get cached team successfully', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockTeam));

      const result = await cacheService.getCachedTeam('team-123');

      expect(result).toEqual(mockTeam);
    });

    it('should cache all teams successfully', async () => {
      const teams = [mockTeam];
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheAllTeams(teams);

      expect(result).toBe(true);
      expect(mockRedis.set).toHaveBeenCalledWith(
        'powergrid:teams:all',
        JSON.stringify(teams),
        3600
      );
    });
  });

  describe('Category Caching', () => {
    const mockCategory: Category = {
      category_id: 'cat-123',
      category_name: 'Software Support',
      default_team_id: 'team-123',
      auto_priority: 'medium',
      self_service_enabled: true,
      created_at: new Date(),
      updated_at: new Date(),
    };

    it('should cache category successfully', async () => {
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheCategory(mockCategory);

      expect(result).toBe(true);
    });

    it('should get cached category successfully', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(mockCategory));

      const result = await cacheService.getCachedCategory('cat-123');

      expect(result).toEqual(mockCategory);
    });
  });

  describe('Cache Invalidation', () => {
    it('should invalidate ticket caches successfully', async () => {
      mockRedis.del.mockResolvedValue(1);
      mockRedis.client.keys.mockResolvedValue(['powergrid:user_tickets:user-123:hash1']);
      mockRedis.client.del.mockResolvedValue(1);

      await cacheService.invalidateTicketCaches('ticket-123', 'user-123');

      expect(mockRedis.del).toHaveBeenCalledWith('powergrid:ticket:ticket-123');
      expect(mockRedis.client.keys).toHaveBeenCalledWith('powergrid:user_tickets:user-123:*');
    });

    it('should invalidate team caches successfully', async () => {
      mockRedis.del.mockResolvedValue(1);

      await cacheService.invalidateTeamCaches('team-123');

      expect(mockRedis.del).toHaveBeenCalledWith('powergrid:team:team-123');
      expect(mockRedis.del).toHaveBeenCalledWith('powergrid:teams:all');
    });

    it('should invalidate category caches successfully', async () => {
      mockRedis.del.mockResolvedValue(1);

      await cacheService.invalidateCategoryCaches('cat-123');

      expect(mockRedis.del).toHaveBeenCalledWith('powergrid:category:cat-123');
      expect(mockRedis.del).toHaveBeenCalledWith('powergrid:categories:all');
    });
  });

  describe('Cache Statistics', () => {
    it('should get cache statistics successfully', async () => {
      mockRedis.client.info.mockResolvedValue('used_memory_human:10.5M\r\n');
      mockRedis.client.dbSize.mockResolvedValue(1000);

      const stats = await cacheService.getStats();

      expect(stats).toHaveProperty('hits');
      expect(stats).toHaveProperty('misses');
      expect(stats).toHaveProperty('hitRate');
      expect(stats).toHaveProperty('totalKeys');
      expect(stats).toHaveProperty('memoryUsage');
      expect(stats.totalKeys).toBe(1000);
      expect(stats.memoryUsage).toBe('10.5M');
    });

    it('should handle statistics errors gracefully', async () => {
      mockRedis.client.info.mockRejectedValue(new Error('Connection failed'));
      mockRedis.client.dbSize.mockRejectedValue(new Error('Connection failed'));

      const stats = await cacheService.getStats();

      expect(stats.totalKeys).toBe(0);
      expect(stats.memoryUsage).toBe('Unknown');
    });
  });

  describe('Health Check', () => {
    it('should return true for healthy cache', async () => {
      mockRedis.healthCheck.mockResolvedValue(true);

      const result = await cacheService.healthCheck();

      expect(result).toBe(true);
    });

    it('should return false for unhealthy cache', async () => {
      mockRedis.healthCheck.mockResolvedValue(false);

      const result = await cacheService.healthCheck();

      expect(result).toBe(false);
    });
  });

  describe('Search Results Caching', () => {
    it('should cache search results successfully', async () => {
      const searchResults = [
        {
          ticket_id: 'ticket-1',
          subject: 'Test Ticket 1',
        } as Ticket,
      ];
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheSearchResults(
        'test search',
        { status: 'open' },
        searchResults
      );

      expect(result).toBe(true);
    });

    it('should get cached search results successfully', async () => {
      const searchResults = [
        {
          ticket_id: 'ticket-1',
          subject: 'Test Ticket 1',
        } as Ticket,
      ];
      mockRedis.get.mockResolvedValue(JSON.stringify(searchResults));

      const result = await cacheService.getCachedSearchResults('test search', { status: 'open' });

      expect(result).toEqual(searchResults);
    });
  });

  describe('Ticket Statistics Caching', () => {
    it('should cache ticket statistics successfully', async () => {
      const stats = {
        total: 100,
        open: 20,
        assigned: 30,
        resolved: 40,
        closed: 10,
        byPriority: { high: 15, medium: 50, low: 35 },
      };
      mockRedis.set.mockResolvedValue('OK');

      const result = await cacheService.cacheTicketStats(stats);

      expect(result).toBe(true);
      expect(mockRedis.set).toHaveBeenCalledWith(
        'powergrid:stats:tickets',
        JSON.stringify(stats),
        600
      );
    });

    it('should get cached ticket statistics successfully', async () => {
      const stats = {
        total: 100,
        open: 20,
        assigned: 30,
        resolved: 40,
        closed: 10,
        byPriority: { high: 15, medium: 50, low: 35 },
      };
      mockRedis.get.mockResolvedValue(JSON.stringify(stats));

      const result = await cacheService.getCachedTicketStats();

      expect(result).toEqual(stats);
    });
  });
});