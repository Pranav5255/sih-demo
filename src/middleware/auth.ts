import { Response, NextFunction } from 'express';
import { JWTUtils } from '../utils/jwt';
import { AuthenticatedRequest, UserRole, Permission, ROLE_PERMISSIONS, AUTH_ERRORS } from '../types/auth';
import { logError, logInfo } from '../config/logger';

export { AuthenticatedRequest };

/**
 * Authentication middleware to verify JWT tokens
 */
export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = JWTUtils.extractTokenFromHeader(authHeader);

    if (!token) {
      res.status(401).json({
        error: AUTH_ERRORS.TOKEN_INVALID.code,
        message: 'No token provided',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Verify the token
    const payload = JWTUtils.verifyAccessToken(token);

    // Add user information to request
    req.user = payload;

    logInfo('User authenticated', {
      user_id: payload.user_id,
      email: payload.email,
      role: payload.role,
      endpoint: req.path,
    });

    next();
  } catch (error: any) {
    logError(error, {
      context: 'authenticate middleware',
      endpoint: req.path,
      method: req.method,
    });

    if (error.code && error.statusCode) {
      res.status(error.statusCode).json({
        error: error.code,
        message: error.message,
        timestamp: new Date().toISOString(),
      });
    } else {
      res.status(401).json({
        error: AUTH_ERRORS.TOKEN_INVALID.code,
        message: AUTH_ERRORS.TOKEN_INVALID.message,
        timestamp: new Date().toISOString(),
      });
    }
  }
};

/**
 * Optional authentication middleware - doesn't fail if no token provided
 */
export const optionalAuthenticate = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = JWTUtils.extractTokenFromHeader(authHeader);

    if (token) {
      try {
        const payload = JWTUtils.verifyAccessToken(token);
        req.user = payload;
        
        logInfo('User optionally authenticated', {
          user_id: payload.user_id,
          email: payload.email,
          role: payload.role,
          endpoint: req.path,
        });
      } catch (error) {
        // Token is invalid, but we don't fail the request
        logInfo('Invalid token in optional auth', { endpoint: req.path });
      }
    }

    next();
  } catch (error) {
    logError(error as Error, {
      context: 'optionalAuthenticate middleware',
      endpoint: req.path,
    });
    next();
  }
};

/**
 * Authorization middleware factory to check user permissions
 */
export const authorize = (requiredPermissions: Permission | Permission[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        res.status(401).json({
          error: AUTH_ERRORS.TOKEN_INVALID.code,
          message: 'Authentication required',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const userRole = req.user.role;
      const userPermissions = ROLE_PERMISSIONS[userRole] || [];
      
      const permissions = Array.isArray(requiredPermissions) 
        ? requiredPermissions 
        : [requiredPermissions];

      const hasPermission = permissions.every(permission => 
        userPermissions.includes(permission)
      );

      if (!hasPermission) {
        logInfo('Access denied - insufficient permissions', {
          user_id: req.user.user_id,
          role: userRole,
          required_permissions: permissions,
          user_permissions: userPermissions,
          endpoint: req.path,
        });

        res.status(403).json({
          error: AUTH_ERRORS.ACCESS_DENIED.code,
          message: AUTH_ERRORS.ACCESS_DENIED.message,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      logInfo('Access granted', {
        user_id: req.user.user_id,
        role: userRole,
        permissions: permissions,
        endpoint: req.path,
      });

      next();
    } catch (error) {
      logError(error as Error, {
        context: 'authorize middleware',
        endpoint: req.path,
        user_id: req.user?.user_id,
      });

      res.status(500).json({
        error: 'AUTHORIZATION_ERROR',
        message: 'Authorization check failed',
        timestamp: new Date().toISOString(),
      });
    }
  };
};

/**
 * Role-based authorization middleware
 */
export const requireRole = (allowedRoles: UserRole | UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        res.status(401).json({
          error: AUTH_ERRORS.TOKEN_INVALID.code,
          message: 'Authentication required',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const userRole = req.user.role;
      const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

      if (!roles.includes(userRole)) {
        logInfo('Access denied - insufficient role', {
          user_id: req.user.user_id,
          user_role: userRole,
          required_roles: roles,
          endpoint: req.path,
        });

        res.status(403).json({
          error: AUTH_ERRORS.ACCESS_DENIED.code,
          message: 'Insufficient role privileges',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      next();
    } catch (error) {
      logError(error as Error, {
        context: 'requireRole middleware',
        endpoint: req.path,
        user_id: req.user?.user_id,
      });

      res.status(500).json({
        error: 'AUTHORIZATION_ERROR',
        message: 'Role check failed',
        timestamp: new Date().toISOString(),
      });
    }
  };
};

/**
 * Team-based authorization middleware - user can only access resources from their team
 */
export const requireSameTeam = (getTeamIdFromRequest: (req: AuthenticatedRequest) => string | undefined) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        res.status(401).json({
          error: AUTH_ERRORS.TOKEN_INVALID.code,
          message: 'Authentication required',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Admins and IT managers can access all teams
      if (req.user.role === UserRole.ADMIN || req.user.role === UserRole.IT_MANAGER) {
        next();
        return;
      }

      const userTeamId = req.user.team_id;
      const requestedTeamId = getTeamIdFromRequest(req);

      if (!userTeamId) {
        logInfo('Access denied - user has no team assignment', {
          user_id: req.user.user_id,
          endpoint: req.path,
        });

        res.status(403).json({
          error: AUTH_ERRORS.ACCESS_DENIED.code,
          message: 'User has no team assignment',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (requestedTeamId && userTeamId !== requestedTeamId) {
        logInfo('Access denied - different team', {
          user_id: req.user.user_id,
          user_team: userTeamId,
          requested_team: requestedTeamId,
          endpoint: req.path,
        });

        res.status(403).json({
          error: AUTH_ERRORS.ACCESS_DENIED.code,
          message: 'Access denied to different team resources',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      next();
    } catch (error) {
      logError(error as Error, {
        context: 'requireSameTeam middleware',
        endpoint: req.path,
        user_id: req.user?.user_id,
      });

      res.status(500).json({
        error: 'AUTHORIZATION_ERROR',
        message: 'Team authorization check failed',
        timestamp: new Date().toISOString(),
      });
    }
  };
};

/**
 * Resource ownership middleware - user can only access their own resources
 */
export const requireOwnership = (getUserIdFromRequest: (req: AuthenticatedRequest) => string | undefined) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        res.status(401).json({
          error: AUTH_ERRORS.TOKEN_INVALID.code,
          message: 'Authentication required',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Admins and IT managers can access all resources
      if (req.user.role === UserRole.ADMIN || req.user.role === UserRole.IT_MANAGER) {
        next();
        return;
      }

      const userId = req.user.user_id;
      const resourceUserId = getUserIdFromRequest(req);

      if (resourceUserId && userId !== resourceUserId) {
        logInfo('Access denied - not resource owner', {
          user_id: userId,
          resource_user_id: resourceUserId,
          endpoint: req.path,
        });

        res.status(403).json({
          error: AUTH_ERRORS.ACCESS_DENIED.code,
          message: 'Access denied to other user resources',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      next();
    } catch (error) {
      logError(error as Error, {
        context: 'requireOwnership middleware',
        endpoint: req.path,
        user_id: req.user?.user_id,
      });

      res.status(500).json({
        error: 'AUTHORIZATION_ERROR',
        message: 'Ownership check failed',
        timestamp: new Date().toISOString(),
      });
    }
  };
};