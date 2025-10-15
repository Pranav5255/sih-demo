import { TicketRepository } from '../../repositories/TicketRepository';
import { db } from '../../database/connection';
import { Ticket, TicketFilters } from '../../types/database';

// Mock the database connection
jest.mock('../../database/connection');

const mockDb = db as jest.Mocked<typeof db>;

describe('TicketRepository - Search Functionality', () => {
  let ticketRepository: TicketRepository;
  let mockQuery: any;

  beforeEach(() => {
    ticketRepository = new TicketRepository();
    jest.clearAllMocks();

    // Create a mock query builder that can be resolved as a promise
    mockQuery = jest.fn().mockImplementation(() => Promise.resolve([]));
    Object.assign(mockQuery, {
      where: jest.fn().mockReturnThis(),
      whereRaw: jest.fn().mockReturnThis(),
      whereIn: jest.fn().mockReturnThis(),
      whereBetween: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      orderByRaw: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      count: jest.fn().mockReturnThis(),
      first: jest.fn(),
      clone: jest.fn().mockReturnThis(),
      mockResolvedValue: jest.fn().mockReturnThis(),
    });

    // Mock the database query method
    (mockDb as any).mockReturnValue(mockQuery);
  });

  const mockTickets: Ticket[] = [
    {
      ticket_id: 'ticket-1',
      source: 'chatbot',
      user_id: 'user123',
      subject: 'Password reset issue',
      description: 'Cannot reset my password for email account',
      status: 'open',
      priority: 'medium',
      category: 'Access Management',
      created_at: new Date('2023-01-01'),
      updated_at: new Date('2023-01-01'),
    },
    {
      ticket_id: 'ticket-2',
      source: 'email',
      user_id: 'user456',
      subject: 'VPN connection problem',
      description: 'VPN keeps disconnecting every few minutes',
      status: 'assigned',
      priority: 'high',
      category: 'Network Connectivity',
      assigned_team: 'network-team',
      created_at: new Date('2023-01-02'),
      updated_at: new Date('2023-01-02'),
    },
  ];

  describe('searchTickets', () => {
    it('should perform full-text search with single word', async () => {
      mockQuery.mockResolvedValue(mockTickets);

      const result = await ticketRepository.searchTickets('password');

      expect(mockQuery.where).toHaveBeenCalledWith(expect.any(Function));
      expect(mockQuery.orderByRaw).toHaveBeenCalledWith(
        "ts_rank(to_tsvector('english', subject || ' ' || description), plainto_tsquery('english', ?)) DESC, created_at DESC",
        ['password']
      );
      expect(result).toEqual(mockTickets);
    });

    it('should perform search with multiple words', async () => {
      mockQuery.mockResolvedValue([mockTickets[1]]);

      const result = await ticketRepository.searchTickets('VPN connection problem');

      expect(mockQuery.where).toHaveBeenCalledWith(expect.any(Function));
      expect(mockQuery.orderByRaw).toHaveBeenCalledWith(
        "ts_rank(to_tsvector('english', subject || ' ' || description), plainto_tsquery('english', ?)) DESC, created_at DESC",
        ['VPN connection problem']
      );
      expect(result).toEqual([mockTickets[1]]);
    });

    it('should apply filters along with search', async () => {
      const filters: TicketFilters = {
        status: 'open',
        priority: 'medium',
        category: 'Access Management',
        limit: 10,
        offset: 0,
      };

      mockQuery.mockResolvedValue([mockTickets[0]]);

      const result = await ticketRepository.searchTickets('password', filters);

      expect(mockQuery.where).toHaveBeenCalledWith('status', 'open');
      expect(mockQuery.where).toHaveBeenCalledWith('priority', 'medium');
      expect(mockQuery.where).toHaveBeenCalledWith('category', 'Access Management');
      expect(mockQuery.limit).toHaveBeenCalledWith(10);
      expect(mockQuery.offset).toHaveBeenCalledWith(0);
      expect(result).toEqual([mockTickets[0]]);
    });

    it('should apply date range filters', async () => {
      const filters: TicketFilters = {
        created_after: new Date('2023-01-01'),
        created_before: new Date('2023-01-31'),
      };

      mockQuery.mockResolvedValue(mockTickets);

      const result = await ticketRepository.searchTickets('test', filters);

      expect(mockQuery.where).toHaveBeenCalledWith('created_at', '>=', filters.created_after);
      expect(mockQuery.where).toHaveBeenCalledWith('created_at', '<=', filters.created_before);
      expect(result).toEqual(mockTickets);
    });

    it('should handle empty search results', async () => {
      mockQuery.mockResolvedValue([]);

      const result = await ticketRepository.searchTickets('nonexistent');

      expect(result).toEqual([]);
    });
  });

  describe('advancedSearch', () => {
    beforeEach(() => {
      // Mock count query result
      mockQuery.first.mockResolvedValue({ count: '2' });
      mockQuery.mockResolvedValue(mockTickets);
    });

    it('should perform advanced search with search term', async () => {
      const criteria = {
        searchTerm: 'password reset',
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.where).toHaveBeenCalledWith(expect.any(Function));
      expect(mockQuery.orderByRaw).toHaveBeenCalledWith(
        "ts_rank(to_tsvector('english', subject || ' ' || description), plainto_tsquery('english', ?)) DESC, created_at DESC",
        ['password reset']
      );
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should perform advanced search with exact phrase', async () => {
      const criteria = {
        exactPhrase: 'VPN connection',
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.where).toHaveBeenCalledWith(expect.any(Function));
      expect(mockQuery.orderBy).toHaveBeenCalledWith('created_at', 'desc');
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should exclude words from search', async () => {
      const criteria = {
        searchTerm: 'connection',
        excludeWords: ['resolved', 'closed'],
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.where).toHaveBeenCalledTimes(3); // searchTerm + 2 excludeWords
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should filter by multiple user IDs', async () => {
      const criteria = {
        userIds: ['user123', 'user456'],
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.whereIn).toHaveBeenCalledWith('user_id', ['user123', 'user456']);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should filter by categories', async () => {
      const criteria = {
        categories: ['Access Management', 'Network Connectivity'],
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.whereIn).toHaveBeenCalledWith('category', ['Access Management', 'Network Connectivity']);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should filter by priorities', async () => {
      const criteria = {
        priorities: ['high', 'critical'],
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.whereIn).toHaveBeenCalledWith('priority', ['high', 'critical']);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should filter by statuses', async () => {
      const criteria = {
        statuses: ['open', 'assigned'],
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.whereIn).toHaveBeenCalledWith('status', ['open', 'assigned']);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should filter by teams', async () => {
      const criteria = {
        teams: ['network-team', 'security-team'],
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.whereIn).toHaveBeenCalledWith('assigned_team', ['network-team', 'security-team']);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should filter by date range', async () => {
      const criteria = {
        dateRange: {
          start: new Date('2023-01-01'),
          end: new Date('2023-01-31'),
        },
      };

      const result = await ticketRepository.advancedSearch(criteria);

      expect(mockQuery.whereBetween).toHaveBeenCalledWith('created_at', [
        criteria.dateRange.start,
        criteria.dateRange.end,
      ]);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should apply pagination', async () => {
      const criteria = {
        searchTerm: 'test',
      };
      const pagination = {
        limit: 10,
        offset: 20,
      };

      const result = await ticketRepository.advancedSearch(criteria, pagination);

      expect(mockQuery.limit).toHaveBeenCalledWith(10);
      expect(mockQuery.offset).toHaveBeenCalledWith(20);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should combine multiple criteria', async () => {
      const criteria = {
        searchTerm: 'password',
        exactPhrase: 'reset issue',
        excludeWords: ['resolved'],
        userIds: ['user123'],
        categories: ['Access Management'],
        priorities: ['medium', 'high'],
        statuses: ['open'],
        dateRange: {
          start: new Date('2023-01-01'),
          end: new Date('2023-01-31'),
        },
      };

      const result = await ticketRepository.advancedSearch(criteria);

      // Verify that all criteria are applied
      expect(mockQuery.where).toHaveBeenCalledTimes(3); // searchTerm, exactPhrase, excludeWords
      expect(mockQuery.whereIn).toHaveBeenCalledWith('user_id', ['user123']);
      expect(mockQuery.whereIn).toHaveBeenCalledWith('category', ['Access Management']);
      expect(mockQuery.whereIn).toHaveBeenCalledWith('priority', ['medium', 'high']);
      expect(mockQuery.whereIn).toHaveBeenCalledWith('status', ['open']);
      expect(mockQuery.whereBetween).toHaveBeenCalledWith('created_at', [
        criteria.dateRange.start,
        criteria.dateRange.end,
      ]);
      expect(result).toEqual({
        data: mockTickets,
        total: 2,
      });
    });

    it('should handle empty results', async () => {
      mockQuery.first.mockResolvedValue({ count: '0' });
      mockQuery.mockResolvedValue([]);

      const result = await ticketRepository.advancedSearch({ searchTerm: 'nonexistent' });

      expect(result).toEqual({
        data: [],
        total: 0,
      });
    });
  });
});