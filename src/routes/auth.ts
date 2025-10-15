import { Router, Request, Response } from 'express';
import { AuthService } from '../services/AuthService';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { validateRequest } from '../validation/validator';
import { loginSchema, registerSchema, passwordResetRequestSchema, passwordResetConfirmSchema } from '../validation/schemas';
import { logError } from '../config/logger';

const router = Router();
const authService = new AuthService();

/**
 * POST /auth/login
 * Authenticate user and return JWT tokens
 */
router.post('/login', validateRequest({ body: loginSchema }), async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get('User-Agent');

    const loginResult = await authService.login(
      { email, password },
      ipAddress,
      userAgent
    );

    res.json({
      success: true,
      data: loginResult,
      message: 'Login successful',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /auth/login',
      email: req.body?.email,
      ip: req.ip 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Login failed';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'LOGIN_ERROR',
      message,
      timestamp: new Date().toISOString(),
      ...(error.details && { details: error.details }),
    });
  }
});

/**
 * POST /auth/register
 * Register a new user account
 */
router.post('/register', validateRequest({ body: registerSchema }), async (req: Request, res: Response) => {
  try {
    const userData = req.body;
    const user = await authService.register(userData);

    res.status(201).json({
      success: true,
      data: { user },
      message: 'User registered successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /auth/register',
      email: req.body?.email 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Registration failed';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'REGISTRATION_ERROR',
      message,
      timestamp: new Date().toISOString(),
      ...(error.details && { details: error.details }),
    });
  }
});

/**
 * POST /auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        success: false,
        error: 'MISSING_REFRESH_TOKEN',
        message: 'Refresh token is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const result = await authService.refreshToken(refreshToken);

    res.json({
      success: true,
      data: result,
      message: 'Token refreshed successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { context: 'POST /auth/refresh' });

    const statusCode = error.statusCode || 401;
    const message = error.message || 'Token refresh failed';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'TOKEN_REFRESH_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /auth/logout
 * Logout user and invalidate current session
 */
router.post('/logout', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.split(' ')[1];

    if (token) {
      await authService.logout(token);
    }

    res.json({
      success: true,
      message: 'Logout successful',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /auth/logout',
      user_id: req.user?.user_id 
    });

    // Always return success for logout
    res.json({
      success: true,
      message: 'Logout completed',
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /auth/logout-all
 * Logout user from all devices
 */
router.post('/logout-all', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.user_id;
    await authService.logoutAll(userId);

    res.json({
      success: true,
      message: 'Logged out from all devices',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /auth/logout-all',
      user_id: req.user?.user_id 
    });

    res.status(500).json({
      success: false,
      error: 'LOGOUT_ALL_ERROR',
      message: 'Failed to logout from all devices',
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /auth/profile
 * Get current user profile
 */
router.get('/profile', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.user_id;
    const user = await authService.getUserProfile(userId);

    res.json({
      success: true,
      data: { user },
      message: 'Profile retrieved successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'GET /auth/profile',
      user_id: req.user?.user_id 
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve profile';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'PROFILE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /auth/password-reset/request
 * Request password reset
 */
router.post('/password-reset/request', validateRequest({ body: passwordResetRequestSchema }), async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    await authService.initiatePasswordReset({ email });

    // Always return success to prevent email enumeration
    res.json({
      success: true,
      message: 'If the email exists, a password reset link has been sent',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'POST /auth/password-reset/request',
      email: req.body?.email 
    });

    // Always return success to prevent email enumeration
    res.json({
      success: true,
      message: 'If the email exists, a password reset link has been sent',
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /auth/password-reset/confirm
 * Confirm password reset with token
 */
router.post('/password-reset/confirm', validateRequest({ body: passwordResetConfirmSchema }), async (req: Request, res: Response) => {
  try {
    const { token, new_password } = req.body;
    await authService.completePasswordReset({ token, new_password });

    res.json({
      success: true,
      message: 'Password reset successful',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { context: 'POST /auth/password-reset/confirm' });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Password reset failed';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'PASSWORD_RESET_ERROR',
      message,
      timestamp: new Date().toISOString(),
      ...(error.details && { details: error.details }),
    });
  }
});

/**
 * GET /auth/verify
 * Verify token validity (for client-side token validation)
 */
router.get('/verify', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    // If we reach here, the token is valid (authenticate middleware passed)
    res.json({
      success: true,
      data: {
        user: {
          user_id: req.user!.user_id,
          email: req.user!.email,
          role: req.user!.role,
          team_id: req.user!.team_id,
        },
        valid: true,
      },
      message: 'Token is valid',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logError(error, { 
      context: 'GET /auth/verify',
      user_id: req.user?.user_id 
    });

    res.status(401).json({
      success: false,
      error: 'TOKEN_INVALID',
      message: 'Token is invalid',
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;