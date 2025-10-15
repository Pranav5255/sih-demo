import request from 'supertest';
import express from 'express';
import { Team } from '../../types/database';
import { UserRole } from '../../types/auth';

// Mock services
const mockTeamService = {
  getAllTeams: jest.fn(),
  getTeamById: jest.fn(),
  getTeamsWithTicketCounts: jest.fn(),
  createTeam: jest.fn(),
  updateTeam: jest.fn(),
  deleteTeam: jest.fn(),
  updateNotificationSettings: jest.fn(),
};

jest.mock('../../services/TeamService', () => ({
  TeamService: jest.fn().mockImplementation(() => mockTeamService)
}));

// Mock the logger
jest.mock('../../config/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

// Mock the validation middleware
jest.mock('../../validation/validator', () => ({
  validateRequest: () => (_req: any, _res: any, next: any) => next(),
}));

// Mock the auth middleware
jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = {
      user_id: 'test-user-id',
      email: 'admin@powergrid.com',
      role: UserRole.ADMIN,
      team_id: 'admin-team',
    };
    next();
  },
  authorize: () => (_req: any, _res: any, next: any) => next(),
  AuthenticatedRequest: {},
}));

// Import routes after mocking
import teamRoutes from '../../routes/teams';

describe('Team Routes', () => {
  let app: express.Application;

  const mockTeam: Team = {
    team_id: 'test-team-id',
    team_name: 'Test Team',
    email: 'test-team@powergrid.com',
    manager_email: 'manager@powergrid.com',
    sms_notification_enabled: false,
    created_at: new Date('2025-10-14T14:00:00.000Z'),
    updated_at: new Date('2025-10-14T14:00:00.000Z'),
  };

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/teams', teamRoutes);
    jest.clearAllMocks();
  });

  describe('GET /teams', () => {
    it('should retrieve all teams successfully', async () => {
      mockTeamService.getAllTeams.mockResolvedValue([mockTeam]);

      const response = await request(app)
        .get('/teams')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          teams: [{
            ...mockTeam,
            created_at: mockTeam.created_at.toISOString(),
            updated_at: mockTeam.updated_at.toISOString(),
          }]
        },
        message: 'Teams retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockTeamService.getAllTeams).toHaveBeenCalled();
    });

    it('should retrieve teams with ticket counts when requested', async () => {
      const teamWithCounts = { ...mockTeam, ticket_count: 5 };
      mockTeamService.getTeamsWithTicketCounts.mockResolvedValue([teamWithCounts]);

      const response = await request(app)
        .get('/teams')
        .query({ include_counts: 'true' })
        .expect(200);

      expect(response.body.data.teams[0].ticket_count).toBe(5);
      expect(mockTeamService.getTeamsWithTicketCounts).toHaveBeenCalled();
      expect(mockTeamService.getAllTeams).not.toHaveBeenCalled();
    });
  });

  describe('GET /teams/:id', () => {
    it('should retrieve a team by ID successfully', async () => {
      mockTeamService.getTeamById.mockResolvedValue(mockTeam);

      const response = await request(app)
        .get('/teams/test-team-id')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          team: {
            ...mockTeam,
            created_at: mockTeam.created_at.toISOString(),
            updated_at: mockTeam.updated_at.toISOString(),
          }
        },
        message: 'Team retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockTeamService.getTeamById).toHaveBeenCalledWith('test-team-id');
    });

    it('should handle team not found', async () => {
      const error = new Error('Team not found');
      (error as any).statusCode = 404;
      (error as any).code = 'TEAM_NOT_FOUND';
      
      mockTeamService.getTeamById.mockRejectedValue(error);

      const response = await request(app)
        .get('/teams/non-existent-id')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: 'TEAM_NOT_FOUND',
        message: 'Team not found',
        timestamp: expect.any(String),
      });
    });
  });

  describe('POST /teams', () => {
    const createTeamData = {
      team_id: 'new-team-id',
      team_name: 'New Team',
      email: 'new-team@powergrid.com',
      manager_email: 'new-manager@powergrid.com',
      sms_notification_enabled: true,
    };

    it('should create a team successfully', async () => {
      const createdTeam = { ...mockTeam, ...createTeamData };
      mockTeamService.createTeam.mockResolvedValue(createdTeam);

      const response = await request(app)
        .post('/teams')
        .send(createTeamData)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { 
          team: {
            ...createdTeam,
            created_at: createdTeam.created_at.toISOString(),
            updated_at: createdTeam.updated_at.toISOString(),
          }
        },
        message: 'Team created successfully',
        timestamp: expect.any(String),
      });

      expect(mockTeamService.createTeam).toHaveBeenCalledWith(createTeamData);
    });

    it('should handle team creation errors', async () => {
      const error = new Error('Team already exists');
      (error as any).statusCode = 409;
      (error as any).code = 'TEAM_ALREADY_EXISTS';
      
      mockTeamService.createTeam.mockRejectedValue(error);

      const response = await request(app)
        .post('/teams')
        .send(createTeamData)
        .expect(409);

      expect(response.body).toEqual({
        success: false,
        error: 'TEAM_ALREADY_EXISTS',
        message: 'Team already exists',
        timestamp: expect.any(String),
      });
    });
  });

  describe('PATCH /teams/:id', () => {
    const updateData = {
      team_name: 'Updated Team Name',
      sms_notification_enabled: true,
    };

    it('should update a team successfully', async () => {
      const updatedTeam = { ...mockTeam, ...updateData };
      mockTeamService.updateTeam.mockResolvedValue(updatedTeam);

      const response = await request(app)
        .patch('/teams/test-team-id')
        .send(updateData)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          team: {
            ...updatedTeam,
            created_at: updatedTeam.created_at.toISOString(),
            updated_at: updatedTeam.updated_at.toISOString(),
          }
        },
        message: 'Team updated successfully',
        timestamp: expect.any(String),
      });

      expect(mockTeamService.updateTeam).toHaveBeenCalledWith('test-team-id', updateData);
    });
  });

  describe('DELETE /teams/:id', () => {
    it('should delete a team successfully', async () => {
      mockTeamService.deleteTeam.mockResolvedValue(true);

      const response = await request(app)
        .delete('/teams/test-team-id')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        message: 'Team deleted successfully',
        timestamp: expect.any(String),
      });

      expect(mockTeamService.deleteTeam).toHaveBeenCalledWith('test-team-id');
    });
  });

  describe('PATCH /teams/:id/notifications', () => {
    const notificationSettings = {
      email: 'updated@powergrid.com',
      manager_email: 'updated-manager@powergrid.com',
      sms_notification_enabled: true,
    };

    it('should update notification settings successfully', async () => {
      const updatedTeam = { ...mockTeam, ...notificationSettings };
      mockTeamService.updateNotificationSettings.mockResolvedValue(updatedTeam);

      const response = await request(app)
        .patch('/teams/test-team-id/notifications')
        .send(notificationSettings)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          team: {
            ...updatedTeam,
            created_at: updatedTeam.created_at.toISOString(),
            updated_at: updatedTeam.updated_at.toISOString(),
          }
        },
        message: 'Notification settings updated successfully',
        timestamp: expect.any(String),
      });

      expect(mockTeamService.updateNotificationSettings).toHaveBeenCalledWith('test-team-id', notificationSettings);
    });
  });
});