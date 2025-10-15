import { Router, Response } from 'express';
import { TeamService } from '../services/TeamService';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth';
import { Permission } from '../types/auth';
import { validateRequest } from '../validation/validator';
import { createTeamSchema, updateTeamSchema } from '../validation/schemas';
import { logError, logInfo } from '../config/logger';

const router = Router();
const teamService = new TeamService();

/**
 * GET /teams
 * Get all teams
 */
router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const includeTicketCounts = req.query['include_counts'] === 'true';
    
    let teams;
    if (includeTicketCounts) {
      teams = await teamService.getTeamsWithTicketCounts();
    } else {
      teams = await teamService.getAllTeams();
    }

    logInfo('Teams retrieved successfully', {
      userId: req.user!.user_id,
      teamCount: teams.length,
      includeTicketCounts,
    });

    res.json({
      success: true,
      data: { teams },
      message: 'Teams retrieved successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'GET /teams',
      userId: req.user?.user_id,
      query: req.query,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve teams';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TEAMS_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /teams/:id
 * Get a specific team by ID
 */
router.get('/:id', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const teamId = req.params['id'];
    
    if (!teamId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TEAM_ID',
        message: 'Team ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const team = await teamService.getTeamById(teamId);

    logInfo('Team retrieved successfully', {
      teamId,
      userId: req.user!.user_id,
    });

    res.json({
      success: true,
      data: { team },
      message: 'Team retrieved successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'GET /teams/:id',
      teamId: req.params['id'],
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve team';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TEAM_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /teams
 * Create a new team (Admin only)
 */
router.post('/', authenticate, authorize(Permission.MANAGE_TEAMS), validateRequest({ body: createTeamSchema }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const teamData = req.body;
    const userId = req.user!.user_id;

    const team = await teamService.createTeam(teamData);

    logInfo('Team created successfully', {
      teamId: team.team_id,
      teamName: team.team_name,
      userId,
    });

    res.status(201).json({
      success: true,
      data: { team },
      message: 'Team created successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'POST /teams',
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to create team';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TEAM_CREATION_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * PATCH /teams/:id
 * Update a team (Admin/IT Manager only)
 */
router.patch('/:id', authenticate, authorize(Permission.MANAGE_TEAMS), validateRequest({ body: updateTeamSchema }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const teamId = req.params['id'];
    const updateData = req.body;
    const userId = req.user!.user_id;

    if (!teamId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TEAM_ID',
        message: 'Team ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const updatedTeam = await teamService.updateTeam(teamId, updateData);

    logInfo('Team updated successfully', {
      teamId,
      userId,
      updatedFields: Object.keys(updateData),
    });

    res.json({
      success: true,
      data: { team: updatedTeam },
      message: 'Team updated successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'PATCH /teams/:id',
      teamId: req.params['id'],
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to update team';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TEAM_UPDATE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * DELETE /teams/:id
 * Delete a team (Admin only)
 */
router.delete('/:id', authenticate, authorize(Permission.MANAGE_TEAMS), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const teamId = req.params['id'];
    const userId = req.user!.user_id;

    if (!teamId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TEAM_ID',
        message: 'Team ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    await teamService.deleteTeam(teamId);

    logInfo('Team deleted successfully', {
      teamId,
      userId,
    });

    res.json({
      success: true,
      message: 'Team deleted successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'DELETE /teams/:id',
      teamId: req.params['id'],
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to delete team';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TEAM_DELETION_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * PATCH /teams/:id/notifications
 * Update team notification settings (Admin/IT Manager only)
 */
router.patch('/:id/notifications', authenticate, authorize(Permission.MANAGE_TEAMS), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const teamId = req.params['id'];
    const { email, manager_email, sms_notification_enabled } = req.body;
    const userId = req.user!.user_id;

    if (!teamId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_TEAM_ID',
        message: 'Team ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const updatedTeam = await teamService.updateNotificationSettings(teamId, {
      email,
      manager_email,
      sms_notification_enabled,
    });

    logInfo('Team notification settings updated', {
      teamId,
      userId,
      smsEnabled: sms_notification_enabled,
    });

    res.json({
      success: true,
      data: { team: updatedTeam },
      message: 'Notification settings updated successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'PATCH /teams/:id/notifications',
      teamId: req.params['id'],
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to update notification settings';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'NOTIFICATION_UPDATE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;