import { TicketService, TicketServiceError } from '../../services/TicketService';
import { ticketRepository } from '../../repositories';
import { withTransaction } from '../../database/connection';
import { Ticket, TicketFilters } from '../../types/database';

// Mock dependencies
jest.mock('../../repositories');
jest.mock('../../database/connection');

const mockTicketRepository = ticketRepository as jest.Mocked<typeof ticketRepository>;
const mockWithTransaction = withTransaction as jest.MockedFunction<typeof withTransaction>;

describe('TicketService - Search and Filtering', () => {
  let ticketService: TicketService;

  beforeEach(() => {
    ticketService = new TicketService();
    jest.clearAllMocks();
    
    // Mock withTransaction to execute callback immediately
    mockWithTransaction.mockImplementation(async (callback) => {
      return callback({} as any);
    });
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
      created_at: new Date(),
      updated_at: new Date(),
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
      created_at: new Date(),
      updated_at: new Date(),
    },
  ];

  describe('searchTickets', () => {
    it('should search tickets successfully', async () => {
      mockTicketRepository.searchTickets.mockResolvedValue(mockTickets);

      const result = await ticketService.searchTickets('password');

      expect(result).toEqual({
        data: mockTickets,
        total: 2,
        searchTerm: 'password',
      });
      expect(mockTicketRepository.searchTickets).toHaveBeenCalledWith('password', undefined);
    });

    it('should search tickets with filters', async () => {
      const filters: TicketFilters = {
        status: 'open',
        priority: 'high',
        limit: 10,
        offset: 0,
      };

      mockTicketRepository.searchTickets.mockResolvedValue([mockTickets[0]!]);

      const result = await ticketService.searchTickets('password', filters);

      expect(result).toEqual({
        data: [mockTickets[0]],
        total: 1,
        searchTerm: 'password',
      });
      expect(mockTicketRepository.searchTickets).toHaveBeenCalledWith('password', filters);
    });

    it('should throw error for empty search term', async () => {
      await expect(ticketService.searchTickets('')).rejects.toThrow(
        new TicketServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        )
      );

      await expect(ticketService.searchTickets('   ')).rejects.toThrow(
        new TicketServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        )
      );
    });

    it('should throw error for invalid search term type', async () => {
      await expect(ticketService.searchTickets(null as any)).rejects.toThrow(
        new TicketServiceError(
          'Search term is required and must be a non-empty string',
          'INVALID_SEARCH_TERM',
          400
        )
      );
    });

    it('should handle repository errors', async () => {
      mockTicketRepository.searchTickets.mockRejectedValue(new Error('Database error'));

      await expect(ticketService.searchTickets('password')).rejects.toThrow(
        TicketServiceError
      );
    });
  });

  describe('getTicketsWithFilters', () => {
    it('should get tickets with filters only', async () => {
      const filters: TicketFilters = {
        status: 'open',
        priority: 'medium',
        limit: 20,
        offset: 0,
      };

      const mockResult = {
        data: mockTickets,
        total: 2,
        limit: 20,
        offset: 0,
      };

      mockTicketRepository.findPaginated.mockResolvedValue(mockResult);

      const result = await ticketService.getTicketsWithFilters(filters);

      expect(result).toEqual(mockResult);
      expect(mockTicketRepository.findPaginated).toHaveBeenCalledWith(
        filters,
        20,
        0,
        'created_at',
        'desc'
      );
    });

    it('should get tickets with search term and filters', async () => {
      const filters = {
        searchTerm: 'password',
        status: 'open' as const,
        limit: 10,
        offset: 0,
      };

      mockTicketRepository.searchTickets.mockResolvedValue(mockTickets);

      const result = await ticketService.getTicketsWithFilters(filters);

      expect(result).toEqual({
        data: mockTickets,
        total: 2,
        limit: 10,
        offset: 0,
      });
      expect(mockTicketRepository.searchTickets).toHaveBeenCalledWith('password', {
        status: 'open',
        limit: 10,
        offset: 0,
      });
    });

    it('should handle empty search term by using regular filtering', async () => {
      const filters = {
        searchTerm: '   ',
        status: 'open' as const,
        limit: 20,
        offset: 0,
      };

      const mockResult = {
        data: mockTickets,
        total: 2,
        limit: 20,
        offset: 0,
      };

      mockTicketRepository.findPaginated.mockResolvedValue(mockResult);

      const result = await ticketService.getTicketsWithFilters(filters);

      expect(result).toEqual(mockResult);
      expect(mockTicketRepository.findPaginated).toHaveBeenCalled();
      expect(mockTicketRepository.searchTickets).not.toHaveBeenCalled();
    });
  });

  describe('getTeamTickets', () => {
    it('should get team tickets successfully', async () => {
      mockTicketRepository.getTeamTickets.mockResolvedValue([mockTickets[1]!]);

      const result = await ticketService.getTeamTickets('network-team');

      expect(result).toEqual([mockTickets[1]!]);
      expect(mockTicketRepository.getTeamTickets).toHaveBeenCalledWith('network-team', undefined);
    });

    it('should get team tickets with filters', async () => {
      const filters = {
        status: 'assigned' as const,
        priority: 'high' as const,
      };

      mockTicketRepository.getTeamTickets.mockResolvedValue([mockTickets[1]!]);

      const result = await ticketService.getTeamTickets('network-team', filters);

      expect(result).toEqual([mockTickets[1]!]);
      expect(mockTicketRepository.getTeamTickets).toHaveBeenCalledWith('network-team', {
        status: 'assigned',
        priority: 'high',
        limit: 20,
        offset: 0,
      });
    });

    it('should throw error for invalid team ID', async () => {
      await expect(ticketService.getTeamTickets('')).rejects.toThrow(
        new TicketServiceError('Invalid team ID provided', 'INVALID_TEAM_ID', 400)
      );
    });
  });

  describe('findTicketByExternalId', () => {
    it('should find ticket by GLPI ID', async () => {
      mockTicketRepository.findByExternalId.mockResolvedValue(mockTickets[0]!);

      const result = await ticketService.findTicketByExternalId('glpi', 'GLPI-123');

      expect(result).toEqual(mockTickets[0]!);
      expect(mockTicketRepository.findByExternalId).toHaveBeenCalledWith('glpi', 'GLPI-123');
    });

    it('should find ticket by Solman ID', async () => {
      mockTicketRepository.findByExternalId.mockResolvedValue(mockTickets[1]!);

      const result = await ticketService.findTicketByExternalId('solman', 'SOL-456');

      expect(result).toEqual(mockTickets[1]!);
      expect(mockTicketRepository.findByExternalId).toHaveBeenCalledWith('solman', 'SOL-456');
    });

    it('should return null when ticket not found', async () => {
      mockTicketRepository.findByExternalId.mockResolvedValue(null);

      const result = await ticketService.findTicketByExternalId('glpi', 'nonexistent');

      expect(result).toBeNull();
    });

    it('should throw error for invalid external system', async () => {
      await expect(
        ticketService.findTicketByExternalId('invalid' as any, 'ID-123')
      ).rejects.toThrow(
        new TicketServiceError(
          'Invalid external system. Must be "glpi" or "solman"',
          'INVALID_EXTERNAL_SYSTEM',
          400
        )
      );
    });

    it('should throw error for invalid external ID', async () => {
      await expect(ticketService.findTicketByExternalId('glpi', '')).rejects.toThrow(
        new TicketServiceError('Invalid external ID provided', 'INVALID_EXTERNAL_ID', 400)
      );
    });
  });

  describe('advancedSearch', () => {
    const mockAdvancedSearchResult = {
      data: mockTickets,
      total: 2,
    };

    it('should perform advanced search successfully', async () => {
      const criteria = {
        searchTerm: 'password',
        categories: ['Access Management'],
        priorities: ['medium', 'high'],
        statuses: ['open', 'assigned'],
      };

      const pagination = { limit: 20, offset: 0 };

      mockTicketRepository.advancedSearch.mockResolvedValue(mockAdvancedSearchResult);

      const result = await ticketService.advancedSearch(criteria, pagination);

      expect(result).toEqual({
        data: mockTickets,
        total: 2,
        limit: 20,
        offset: 0,
      });
      expect(mockTicketRepository.advancedSearch).toHaveBeenCalledWith(criteria, pagination);
    });

    it('should perform advanced search without pagination', async () => {
      const criteria = {
        exactPhrase: 'VPN connection',
        excludeWords: ['resolved'],
      };

      mockTicketRepository.advancedSearch.mockResolvedValue(mockAdvancedSearchResult);

      const result = await ticketService.advancedSearch(criteria);

      expect(result).toEqual({
        data: mockTickets,
        total: 2,
        limit: undefined,
        offset: undefined,
      });
      expect(mockTicketRepository.advancedSearch).toHaveBeenCalledWith(criteria, undefined);
    });

    it('should validate pagination limits', async () => {
      const criteria = { searchTerm: 'test' };

      await expect(
        ticketService.advancedSearch(criteria, { limit: 0, offset: 0 })
      ).rejects.toThrow(
        new TicketServiceError('Limit must be between 1 and 100', 'INVALID_PAGINATION_LIMIT', 400)
      );

      await expect(
        ticketService.advancedSearch(criteria, { limit: 101, offset: 0 })
      ).rejects.toThrow(
        new TicketServiceError('Limit must be between 1 and 100', 'INVALID_PAGINATION_LIMIT', 400)
      );

      await expect(
        ticketService.advancedSearch(criteria, { limit: 20, offset: -1 })
      ).rejects.toThrow(
        new TicketServiceError('Offset must be non-negative', 'INVALID_PAGINATION_OFFSET', 400)
      );
    });

    it('should validate array fields', async () => {
      await expect(
        ticketService.advancedSearch({ userIds: 'not-an-array' as any })
      ).rejects.toThrow(
        new TicketServiceError('userIds must be an array of strings', 'INVALID_SEARCH_CRITERIA', 400)
      );

      await expect(
        ticketService.advancedSearch({ categories: [123] as any })
      ).rejects.toThrow(
        new TicketServiceError('categories must be an array of strings', 'INVALID_SEARCH_CRITERIA', 400)
      );
    });

    it('should validate date range', async () => {
      await expect(
        ticketService.advancedSearch({
          dateRange: { start: 'invalid' as any, end: new Date() }
        })
      ).rejects.toThrow(
        new TicketServiceError('Date range must contain valid Date objects', 'INVALID_DATE_RANGE', 400)
      );

      const now = new Date();
      const past = new Date(now.getTime() - 86400000); // 1 day ago

      await expect(
        ticketService.advancedSearch({
          dateRange: { start: now, end: past }
        })
      ).rejects.toThrow(
        new TicketServiceError('Start date must be before end date', 'INVALID_DATE_RANGE', 400)
      );
    });

    it('should handle repository errors', async () => {
      mockTicketRepository.advancedSearch.mockRejectedValue(new Error('Database error'));

      await expect(
        ticketService.advancedSearch({ searchTerm: 'test' })
      ).rejects.toThrow(TicketServiceError);
    });
  });
});