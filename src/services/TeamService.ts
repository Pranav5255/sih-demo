import { TeamRepository } from '../repositories/TeamRepository';
import { Team } from '../types/database';
import { validate, createTeamSchema, updateTeamSchema } from '../validation';
import { cacheService } from './CacheService';

export class TeamServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'TeamServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class TeamService {
  private teamRepository: TeamRepository;

  constructor() {
    this.teamRepository = new TeamRepository();
  }

  /**
   * Get all teams (with caching)
   */
  async getAllTeams(): Promise<Team[]> {
    try {
      // Try to get from cache first
      const cachedTeams = await cacheService.getCachedAllTeams();
      if (cachedTeams) {
        return cachedTeams;
      }

      const teams = await this.teamRepository.findAll();
      
      // Cache the teams
      await cacheService.cacheAllTeams(teams);
      
      return teams;
    } catch (error) {
      throw new TeamServiceError(
        `Failed to retrieve teams: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAMS_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get team by ID (with caching)
   */
  async getTeamById(teamId: string): Promise<Team> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        throw new TeamServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      // Try to get from cache first
      const cachedTeam = await cacheService.getCachedTeam(teamId);
      if (cachedTeam) {
        return cachedTeam;
      }

      const team = await this.teamRepository.findById(teamId);
      
      if (!team) {
        throw new TeamServiceError(
          `Team with ID ${teamId} not found`,
          'TEAM_NOT_FOUND',
          404
        );
      }

      // Cache the team
      await cacheService.cacheTeam(team);

      return team;
    } catch (error) {
      if (error instanceof TeamServiceError) {
        throw error;
      }
      
      throw new TeamServiceError(
        `Failed to retrieve team: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get team by name
   */
  async getTeamByName(teamName: string): Promise<Team | null> {
    try {
      if (!teamName || typeof teamName !== 'string') {
        throw new TeamServiceError(
          'Invalid team name provided',
          'INVALID_TEAM_NAME',
          400
        );
      }

      return await this.teamRepository.findByName(teamName);
    } catch (error) {
      if (error instanceof TeamServiceError) {
        throw error;
      }
      
      throw new TeamServiceError(
        `Failed to retrieve team by name: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get teams with ticket counts
   */
  async getTeamsWithTicketCounts(): Promise<Array<Team & { ticket_count: number }>> {
    try {
      return await this.teamRepository.getTeamsWithTicketCounts();
    } catch (error) {
      throw new TeamServiceError(
        `Failed to retrieve teams with ticket counts: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAMS_WITH_COUNTS_ERROR',
        500
      );
    }
  }

  /**
   * Create a new team
   */
  async createTeam(teamData: {
    team_id: string;
    team_name: string;
    email?: string;
    manager_email?: string;
    sms_notification_enabled?: boolean;
  }): Promise<Team> {
    try {
      // Validate input data
      const validatedData = validate(teamData, createTeamSchema);

      // Check if team already exists
      const existingTeam = await this.teamRepository.findById(validatedData.team_id);
      if (existingTeam) {
        throw new TeamServiceError(
          `Team with ID ${validatedData.team_id} already exists`,
          'TEAM_ALREADY_EXISTS',
          409
        );
      }

      // Check if team name already exists
      const existingTeamByName = await this.teamRepository.findByName(validatedData.team_name);
      if (existingTeamByName) {
        throw new TeamServiceError(
          `Team with name "${validatedData.team_name}" already exists`,
          'TEAM_NAME_EXISTS',
          409
        );
      }

      const team = await this.teamRepository.create(validatedData);
      
      if (!team) {
        throw new TeamServiceError(
          'Failed to create team',
          'TEAM_CREATION_FAILED',
          500
        );
      }

      // Invalidate team caches and cache the new team
      await cacheService.invalidateTeamCaches();
      await cacheService.cacheTeam(team);

      return team;
    } catch (error) {
      if (error instanceof TeamServiceError) {
        throw error;
      }
      
      throw new TeamServiceError(
        `Failed to create team: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_CREATION_ERROR',
        500
      );
    }
  }

  /**
   * Update a team
   */
  async updateTeam(teamId: string, updateData: {
    team_name?: string;
    email?: string;
    manager_email?: string;
    sms_notification_enabled?: boolean;
  }): Promise<Team> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        throw new TeamServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      // Validate input data
      const validatedData = validate(updateData, updateTeamSchema);

      // Check if team exists
      const existingTeam = await this.teamRepository.findById(teamId);
      if (!existingTeam) {
        throw new TeamServiceError(
          `Team with ID ${teamId} not found`,
          'TEAM_NOT_FOUND',
          404
        );
      }

      // Check if team name already exists (if updating name)
      if (validatedData.team_name && validatedData.team_name !== existingTeam.team_name) {
        const existingTeamByName = await this.teamRepository.findByName(validatedData.team_name);
        if (existingTeamByName) {
          throw new TeamServiceError(
            `Team with name "${validatedData.team_name}" already exists`,
            'TEAM_NAME_EXISTS',
            409
          );
        }
      }

      const updatedTeam = await this.teamRepository.update(teamId, validatedData);
      
      if (!updatedTeam) {
        throw new TeamServiceError(
          'Failed to update team',
          'TEAM_UPDATE_FAILED',
          500
        );
      }

      // Invalidate team caches and cache the updated team
      await cacheService.invalidateTeamCaches(teamId);
      await cacheService.cacheTeam(updatedTeam);

      return updatedTeam;
    } catch (error) {
      if (error instanceof TeamServiceError) {
        throw error;
      }
      
      throw new TeamServiceError(
        `Failed to update team: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Delete a team
   */
  async deleteTeam(teamId: string): Promise<boolean> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        throw new TeamServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      // Check if team exists
      const existingTeam = await this.teamRepository.findById(teamId);
      if (!existingTeam) {
        throw new TeamServiceError(
          `Team with ID ${teamId} not found`,
          'TEAM_NOT_FOUND',
          404
        );
      }

      const deleted = await this.teamRepository.delete(teamId);
      
      if (!deleted) {
        throw new TeamServiceError(
          'Failed to delete team',
          'TEAM_DELETION_FAILED',
          500
        );
      }

      // Invalidate team caches after deletion
      await cacheService.invalidateTeamCaches(teamId);

      return deleted;
    } catch (error) {
      if (error instanceof TeamServiceError) {
        throw error;
      }
      
      throw new TeamServiceError(
        `Failed to delete team: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_DELETION_ERROR',
        500
      );
    }
  }

  /**
   * Update team notification settings
   */
  async updateNotificationSettings(
    teamId: string,
    settings: {
      email?: string;
      manager_email?: string;
      sms_notification_enabled?: boolean;
    }
  ): Promise<Team> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        throw new TeamServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      // Check if team exists
      const existingTeam = await this.teamRepository.findById(teamId);
      if (!existingTeam) {
        throw new TeamServiceError(
          `Team with ID ${teamId} not found`,
          'TEAM_NOT_FOUND',
          404
        );
      }

      const updatedTeam = await this.teamRepository.updateNotificationSettings(teamId, settings);
      
      if (!updatedTeam) {
        throw new TeamServiceError(
          'Failed to update notification settings',
          'NOTIFICATION_UPDATE_FAILED',
          500
        );
      }

      return updatedTeam;
    } catch (error) {
      if (error instanceof TeamServiceError) {
        throw error;
      }
      
      throw new TeamServiceError(
        `Failed to update notification settings: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'NOTIFICATION_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Check if team exists
   */
  async teamExists(teamId: string): Promise<boolean> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        return false;
      }

      return await this.teamRepository.exists(teamId);
    } catch (error) {
      throw new TeamServiceError(
        `Failed to check team existence: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'TEAM_EXISTENCE_CHECK_ERROR',
        500
      );
    }
  }
}