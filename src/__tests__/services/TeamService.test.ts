import { TeamService, TeamServiceError } from '../../services/TeamService';
import { TeamRepository } from '../../repositories/TeamRepository';
import { cacheService } from '../../services/CacheService';

// Mock dependencies
jest.mock('../../repositories/TeamRepository');
jest.mock('../../services/CacheService', () => ({
  cacheService: {
    get: jest.fn(),
    set: jest.fn(),
    invalidate: jest.fn(),
  },
}));

const MockTeamRepository = TeamRepository as jest.MockedClass<typeof TeamRepository>;
const mockCacheService = cacheService as jest.Mocked<typeof cacheService>;

describe('TeamService', () => {
  let teamService: TeamService;
  let mockTeamRepository: jest.Mocked<TeamRepository>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockTeamRepository = new MockTeamRepository() as jest.Mocked<TeamRepository>;
    teamService = new TeamService();
    (teamService as any).teamRepository = mockTeamRepository;
  });

  const mockTeam = {
    team_id: 'infrastructure-team',
    team_name: 'Infrastructure Team',
    email: 'infrastructure@powergrid.com',
    manager_email: 'manager@powergrid.com',
    sms_notification_enabled: true,
    created_at: new Date(),
    updated_at: new Date(),
  };

  describe('getAllTeams', () => {
    it('should return cached teams if available', async () => {
      const cachedTeams = [mockTeam];
      mockCacheService.get.mockResolvedValue(cachedTeams);

      const result = await teamService.getAllTeams();

      expect(result).toEqual(cachedTeams);
      expect(mockCacheService.get).toHaveBeenCalledWith('teams:all');
      expect(mockTeamRepository.findAll).not.toHaveBeenCalled();
    });

    it('should fetch from database and cache if not cached', async () => {
      const teams = [mockTeam];
      mockCacheService.get.mockResolvedValue(null);
      mockTeamRepository.findAll.mockResolvedValue(teams);

      const result = await teamService.getAllTeams();

      expect(result).toEqual(teams);
      expect(mockTeamRepository.findAll).toHaveBeenCalled();
      expect(mockCacheService.set).toHaveBeenCalledWith('teams:all', teams, 3600);
    });

    it('should handle database errors', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockTeamRepository.findAll.mockRejectedValue(new Error('Database error'));

      await expect(teamService.getAllTeams())
        .rejects.toThrow(TeamServiceError);
    });
  });

  describe('getTeamById', () => {
    it('should return team by id', async () => {
      mockTeamRepository.findById.mockResolvedValue(mockTeam);

      const result = await teamService.getTeamById('infrastructure-team');

      expect(result).toEqual(mockTeam);
      expect(mockTeamRepository.findById).toHaveBeenCalledWith('infrastructure-team');
    });

    it('should throw error if team not found', async () => {
      mockTeamRepository.findById.mockResolvedValue(null);

      await expect(teamService.getTeamById('non-existent'))
        .rejects.toThrow(TeamServiceError);
    });
  });

  describe('createTeam', () => {
    const newTeamData = {
      team_id: 'new-team',
      team_name: 'New Team',
      email: 'new-team@powergrid.com',
      manager_email: 'manager@powergrid.com',
      sms_notification_enabled: false,
    };

    it('should create team successfully', async () => {
      mockTeamRepository.findById.mockResolvedValue(null);
      mockTeamRepository.create.mockResolvedValue({
        ...newTeamData,
        created_at: new Date(),
        updated_at: new Date(),
      });

      const result = await teamService.createTeam(newTeamData);

      expect(result).toEqual(expect.objectContaining(newTeamData));
      expect(mockTeamRepository.create).toHaveBeenCalledWith(newTeamData);
      expect(mockCacheService.invalidate).toHaveBeenCalledWith('teams:all');
    });

    it('should throw error if team already exists', async () => {
      mockTeamRepository.findById.mockResolvedValue(mockTeam);

      await expect(teamService.createTeam(newTeamData))
        .rejects.toThrow(TeamServiceError);
    });
  });

  describe('updateTeam', () => {
    const updateData = {
      team_name: 'Updated Team',
      email: 'updated@powergrid.com',
    };

    it('should update team successfully', async () => {
      const updatedTeam = { ...mockTeam, ...updateData };
      mockTeamRepository.findById.mockResolvedValue(mockTeam);
      mockTeamRepository.update.mockResolvedValue(updatedTeam);

      const result = await teamService.updateTeam('infrastructure-team', updateData);

      expect(result).toEqual(updatedTeam);
      expect(mockTeamRepository.update).toHaveBeenCalledWith('infrastructure-team', updateData);
      expect(mockCacheService.invalidate).toHaveBeenCalledWith('teams:all');
    });

    it('should throw error if team not found', async () => {
      mockTeamRepository.findById.mockResolvedValue(null);

      await expect(teamService.updateTeam('non-existent', updateData))
        .rejects.toThrow(TeamServiceError);
    });
  });

  describe('deleteTeam', () => {
    it('should delete team successfully', async () => {
      mockTeamRepository.findById.mockResolvedValue(mockTeam);
      mockTeamRepository.delete.mockResolvedValue(true);

      await teamService.deleteTeam('infrastructure-team');

      expect(mockTeamRepository.delete).toHaveBeenCalledWith('infrastructure-team');
      expect(mockCacheService.invalidate).toHaveBeenCalledWith('teams:all');
    });

    it('should throw error if team not found', async () => {
      mockTeamRepository.findById.mockResolvedValue(null);

      await expect(teamService.deleteTeam('non-existent'))
        .rejects.toThrow(TeamServiceError);
    });
  });

  describe('getTeamWorkload', () => {
    it('should return team workload statistics', async () => {
      const workloadStats = {
        teamId: 'infrastructure-team',
        totalTickets: 25,
        openTickets: 10,
        assignedTickets: 8,
        resolvedTickets: 7,
        averageResolutionTime: 2.5,
      };

      mockTeamRepository.getWorkloadStats.mockResolvedValue(workloadStats);

      const result = await teamService.getTeamWorkload('infrastructure-team');

      expect(result).toEqual(workloadStats);
      expect(mockTeamRepository.getWorkloadStats).toHaveBeenCalledWith('infrastructure-team');
    });
  });

  describe('getTeamPerformanceMetrics', () => {
    it('should return team performance metrics', async () => {
      const performanceMetrics = {
        teamId: 'infrastructure-team',
        totalTicketsResolved: 50,
        averageResolutionTime: 2.3,
        customerSatisfactionScore: 4.2,
        firstResponseTime: 0.5,
        escalationRate: 0.1,
      };

      mockTeamRepository.getPerformanceMetrics.mockResolvedValue(performanceMetrics);

      const result = await teamService.getTeamPerformanceMetrics('infrastructure-team', 30);

      expect(result).toEqual(performanceMetrics);
      expect(mockTeamRepository.getPerformanceMetrics).toHaveBeenCalledWith('infrastructure-team', 30);
    });
  });

  describe('assignTicketToTeam', () => {
    it('should assign ticket to team successfully', async () => {
      mockTeamRepository.findById.mockResolvedValue(mockTeam);

      await teamService.assignTicketToTeam('ticket-123', 'infrastructure-team');

      expect(mockTeamRepository.findById).toHaveBeenCalledWith('infrastructure-team');
    });

    it('should throw error if team not found', async () => {
      mockTeamRepository.findById.mockResolvedValue(null);

      await expect(teamService.assignTicketToTeam('ticket-123', 'non-existent'))
        .rejects.toThrow(TeamServiceError);
    });
  });
});