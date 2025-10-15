import { Response, NextFunction } from 'express';
import { 
  requireAdmin, 
  requireITManagement, 
  requireITStaff,
  canCreateTickets,
  canViewAllTickets,
  canManageUsers,
  canViewAuditLogs,
  canManageSystem
} from '../../middleware';
import { UserRole, AuthenticatedRequest } from '../../types/auth';

// Mock the logger
jest.mock('../../config/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

// Mock the JWT utils
jest.mock('../../utils/jwt', () => ({
  JWTUtils: {
    extractTokenFromHeader: jest.fn(),
    verifyAccessToken: jest.fn(),
  },
}));

describe('Role-Based Access Control Middleware', () => {
  let mockReq: Partial<AuthenticatedRequest>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = {
      headers: { authorization: 'Bearer valid-token' },
      path: '/test',
      method: 'GET',
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
    
    jest.clearAllMocks();
  });

  describe('requireAdmin', () => {
    it('should allow admin users', async () => {
      mockReq.user = {
        user_id: 'admin-user',
        email: 'admin@powergrid.com',
        role: UserRole.ADMIN,
        team_id: 'admin-team',
      };

      // Mock JWT verification
      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      // Apply all middleware in sequence
      for (const middleware of requireAdmin) {
        await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalledWith(403);
    });

    it('should deny non-admin users', async () => {
      mockReq.user = {
        user_id: 'employee-user',
        email: 'employee@powergrid.com',
        role: UserRole.EMPLOYEE,
        team_id: 'employee-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      // Apply authentication middleware first
      const authMiddleware = requireAdmin[0];
      if (authMiddleware) {
        await authMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }
      
      // Apply role middleware
      const roleMiddleware = requireAdmin[1];
      if (roleMiddleware) {
        await roleMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'ACCESS_DENIED',
          message: 'Insufficient role privileges',
        })
      );
    });
  });

  describe('requireITManagement', () => {
    it('should allow admin users', async () => {
      mockReq.user = {
        user_id: 'admin-user',
        email: 'admin@powergrid.com',
        role: UserRole.ADMIN,
        team_id: 'admin-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      for (const middleware of requireITManagement) {
        await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalledWith(403);
    });

    it('should allow IT manager users', async () => {
      mockReq.user = {
        user_id: 'manager-user',
        email: 'manager@powergrid.com',
        role: UserRole.IT_MANAGER,
        team_id: 'it-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      for (const middleware of requireITManagement) {
        await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalledWith(403);
    });

    it('should deny IT technician users', async () => {
      mockReq.user = {
        user_id: 'tech-user',
        email: 'tech@powergrid.com',
        role: UserRole.IT_TECHNICIAN,
        team_id: 'it-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      const authMiddleware = requireITManagement[0];
      const roleMiddleware = requireITManagement[1];
      if (authMiddleware) await authMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      if (roleMiddleware) await roleMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });
  });

  describe('requireITStaff', () => {
    it('should allow all IT roles', async () => {
      const roles = [UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN];
      
      for (const role of roles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'it-team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        for (const middleware of requireITStaff) {
          await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        }

        expect(mockNext).toHaveBeenCalled();
        expect(mockRes.status).not.toHaveBeenCalledWith(403);
      }
    });

    it('should deny employee users', async () => {
      mockReq.user = {
        user_id: 'employee-user',
        email: 'employee@powergrid.com',
        role: UserRole.EMPLOYEE,
        team_id: 'employee-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      const authMiddleware = requireITStaff[0];
      const roleMiddleware = requireITStaff[1];
      if (authMiddleware) await authMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      if (roleMiddleware) await roleMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });
  });

  describe('canCreateTickets', () => {
    it('should allow all authenticated users to create tickets', async () => {
      const roles = [UserRole.ADMIN, UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN, UserRole.EMPLOYEE];
      
      for (const role of roles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        for (const middleware of canCreateTickets) {
          await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        }

        expect(mockNext).toHaveBeenCalled();
        expect(mockRes.status).not.toHaveBeenCalledWith(403);
      }
    });
  });

  describe('canViewAllTickets', () => {
    it('should allow admin and IT managers to view all tickets', async () => {
      const allowedRoles = [UserRole.ADMIN, UserRole.IT_MANAGER];
      
      for (const role of allowedRoles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        for (const middleware of canViewAllTickets) {
          await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        }

        expect(mockNext).toHaveBeenCalled();
        expect(mockRes.status).not.toHaveBeenCalledWith(403);
      }
    });

    it('should deny IT technicians and employees from viewing all tickets', async () => {
      const deniedRoles = [UserRole.IT_TECHNICIAN, UserRole.EMPLOYEE];
      
      for (const role of deniedRoles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        const authMiddleware = canViewAllTickets[0];
        const permissionMiddleware = canViewAllTickets[1];
        if (authMiddleware) await authMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        if (permissionMiddleware) await permissionMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(403);
      }
    });
  });

  describe('canManageUsers', () => {
    it('should allow only admin users to manage users', async () => {
      mockReq.user = {
        user_id: 'admin-user',
        email: 'admin@powergrid.com',
        role: UserRole.ADMIN,
        team_id: 'admin-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      for (const middleware of canManageUsers) {
        await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalledWith(403);
    });

    it('should deny non-admin users from managing users', async () => {
      const deniedRoles = [UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN, UserRole.EMPLOYEE];
      
      for (const role of deniedRoles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        const authMiddleware = canManageUsers[0];
        const permissionMiddleware = canManageUsers[1];
        if (authMiddleware) await authMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        if (permissionMiddleware) await permissionMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(403);
      }
    });
  });

  describe('canViewAuditLogs', () => {
    it('should allow admin and IT managers to view audit logs', async () => {
      const allowedRoles = [UserRole.ADMIN, UserRole.IT_MANAGER];
      
      for (const role of allowedRoles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        for (const middleware of canViewAuditLogs) {
          await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        }

        expect(mockNext).toHaveBeenCalled();
        expect(mockRes.status).not.toHaveBeenCalledWith(403);
      }
    });
  });

  describe('canManageSystem', () => {
    it('should allow only admin users to manage system', async () => {
      mockReq.user = {
        user_id: 'admin-user',
        email: 'admin@powergrid.com',
        role: UserRole.ADMIN,
        team_id: 'admin-team',
      };

      const { JWTUtils } = require('../../utils/jwt');
      JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

      for (const middleware of canManageSystem) {
        await middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalledWith(403);
    });

    it('should deny non-admin users from managing system', async () => {
      const deniedRoles = [UserRole.IT_MANAGER, UserRole.IT_TECHNICIAN, UserRole.EMPLOYEE];
      
      for (const role of deniedRoles) {
        jest.clearAllMocks();
        
        mockReq.user = {
          user_id: 'user',
          email: 'user@powergrid.com',
          role,
          team_id: 'team',
        };

        const { JWTUtils } = require('../../utils/jwt');
        JWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
        JWTUtils.verifyAccessToken.mockReturnValue(mockReq.user);

        const authMiddleware = canManageSystem[0];
        const permissionMiddleware = canManageSystem[1];
        if (authMiddleware) await authMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);
        if (permissionMiddleware) await permissionMiddleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(403);
      }
    });
  });
});