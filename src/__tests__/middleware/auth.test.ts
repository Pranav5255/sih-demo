import { Response, NextFunction } from 'express';
import { authenticate, authorize, requireRole, optionalAuthenticate } from '../../middleware/auth';
import { JWTUtils } from '../../utils/jwt';
import { UserRole, Permission, AuthenticatedRequest } from '../../types/auth';

// Mock the logger
jest.mock('../../config/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

// Mock the JWT utils
jest.mock('../../utils/jwt');
const mockJWTUtils = JWTUtils as jest.Mocked<typeof JWTUtils>;

describe('Auth Middleware', () => {
  let mockReq: Partial<AuthenticatedRequest>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = {
      headers: {},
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

  describe('authenticate', () => {
    it('should authenticate valid token', async () => {
      const mockPayload = {
        user_id: 'test-user',
        email: 'test@powergrid.com',
        role: UserRole.EMPLOYEE,
        team_id: 'test-team',
      };

      mockReq.headers!.authorization = 'Bearer valid-token';
      mockJWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      mockJWTUtils.verifyAccessToken.mockReturnValue(mockPayload);

      await authenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockReq.user).toEqual(mockPayload);
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should reject request without token', async () => {
      mockJWTUtils.extractTokenFromHeader.mockReturnValue(null);

      await authenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'TOKEN_INVALID',
          message: 'No token provided',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject invalid token', async () => {
      mockReq.headers!.authorization = 'Bearer invalid-token';
      mockJWTUtils.extractTokenFromHeader.mockReturnValue('invalid-token');
      mockJWTUtils.verifyAccessToken.mockImplementation(() => {
        throw { code: 'TOKEN_INVALID', statusCode: 401, message: 'Invalid token' };
      });

      await authenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'TOKEN_INVALID',
          message: 'Invalid token',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle expired token', async () => {
      mockReq.headers!.authorization = 'Bearer expired-token';
      mockJWTUtils.extractTokenFromHeader.mockReturnValue('expired-token');
      mockJWTUtils.verifyAccessToken.mockImplementation(() => {
        throw { code: 'TOKEN_EXPIRED', statusCode: 401, message: 'Token has expired' };
      });

      await authenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'TOKEN_EXPIRED',
          message: 'Token has expired',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('optionalAuthenticate', () => {
    it('should authenticate valid token', async () => {
      const mockPayload = {
        user_id: 'test-user',
        email: 'test@powergrid.com',
        role: UserRole.EMPLOYEE,
        team_id: 'test-team',
      };

      mockReq.headers!.authorization = 'Bearer valid-token';
      mockJWTUtils.extractTokenFromHeader.mockReturnValue('valid-token');
      mockJWTUtils.verifyAccessToken.mockReturnValue(mockPayload);

      await optionalAuthenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockReq.user).toEqual(mockPayload);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should continue without token', async () => {
      mockJWTUtils.extractTokenFromHeader.mockReturnValue(null);

      await optionalAuthenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockReq.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should continue with invalid token', async () => {
      mockReq.headers!.authorization = 'Bearer invalid-token';
      mockJWTUtils.extractTokenFromHeader.mockReturnValue('invalid-token');
      mockJWTUtils.verifyAccessToken.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await optionalAuthenticate(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockReq.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });

  describe('authorize', () => {
    beforeEach(() => {
      mockReq.user = {
        user_id: 'test-user',
        email: 'test@powergrid.com',
        role: UserRole.IT_TECHNICIAN,
        team_id: 'test-team',
      };
    });

    it('should authorize user with required permission', () => {
      const middleware = authorize(Permission.VIEW_TEAM_TICKETS);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should deny user without required permission', () => {
      const middleware = authorize(Permission.DELETE_TICKETS);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'ACCESS_DENIED',
          message: 'Access denied',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should authorize user with multiple required permissions', () => {
      const middleware = authorize([Permission.VIEW_TEAM_TICKETS, Permission.UPDATE_TEAM_TICKETS]);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should deny user missing one of multiple required permissions', () => {
      const middleware = authorize([Permission.VIEW_TEAM_TICKETS, Permission.DELETE_TICKETS]);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should require authentication', () => {
      delete mockReq.user;
      const middleware = authorize(Permission.VIEW_TEAM_TICKETS);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'TOKEN_INVALID',
          message: 'Authentication required',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requireRole', () => {
    beforeEach(() => {
      mockReq.user = {
        user_id: 'test-user',
        email: 'test@powergrid.com',
        role: UserRole.IT_TECHNICIAN,
        team_id: 'test-team',
      };
    });

    it('should authorize user with required role', () => {
      const middleware = requireRole(UserRole.IT_TECHNICIAN);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should authorize user with one of multiple allowed roles', () => {
      const middleware = requireRole([UserRole.IT_TECHNICIAN, UserRole.IT_MANAGER]);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should deny user without required role', () => {
      const middleware = requireRole(UserRole.ADMIN);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'ACCESS_DENIED',
          message: 'Insufficient role privileges',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should require authentication', () => {
      delete mockReq.user;
      const middleware = requireRole(UserRole.IT_TECHNICIAN);
      
      middleware(mockReq as AuthenticatedRequest, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });
});