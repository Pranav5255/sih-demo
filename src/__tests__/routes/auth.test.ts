import request from 'supertest';
import express from 'express';
import authRoutes from '../../routes/auth';
import { AuthService } from '../../services/AuthService';
import { UserRole } from '../../types/auth';

// Mock the AuthService
jest.mock('../../services/AuthService');
const MockAuthService = AuthService as jest.MockedClass<typeof AuthService>;

// Mock the logger
jest.mock('../../config/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

// Mock the validation middleware
jest.mock('../../validation/validator', () => ({
  validateRequest: () => (_req: any, _res: any, next: any) => next(),
}));

describe('Auth Routes', () => {
  let app: express.Application;
  let mockAuthService: jest.Mocked<AuthService>;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    
    // Create a mock instance
    mockAuthService = {
      login: jest.fn(),
      register: jest.fn(),
      refreshToken: jest.fn(),
      logout: jest.fn(),
      logoutAll: jest.fn(),
      getUserProfile: jest.fn(),
      initiatePasswordReset: jest.fn(),
      completePasswordReset: jest.fn(),
      cleanupExpiredData: jest.fn(),
    } as jest.Mocked<AuthService>;

    // Mock the AuthService constructor
    (AuthService as jest.MockedClass<typeof AuthService>).mockImplementation(() => mockAuthService);
    
    app.use('/auth', authRoutes);

    jest.clearAllMocks();
  });

  describe('POST /auth/login', () => {
    const loginData = {
      email: 'test@powergrid.com',
      password: 'TestPassword123!',
    };

    const mockLoginResponse = {
      user: {
        user_id: 'test-user-id',
        email: 'test@powergrid.com',
        first_name: 'Test',
        last_name: 'User',
        role: UserRole.EMPLOYEE,
        team_id: 'test-team',
        is_active: true,
        last_login: new Date(),
      },
      token: 'mock-jwt-token',
      refreshToken: 'mock-refresh-token',
      expiresIn: '24h',
    };

    it('should login successfully with valid credentials', async () => {
      mockAuthService.login.mockResolvedValue(mockLoginResponse);

      const response = await request(app)
        .post('/auth/login')
        .send(loginData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockLoginResponse);
      expect(response.body.message).toBe('Login successful');
      expect(mockAuthService.login).toHaveBeenCalledWith(
        loginData,
        expect.any(String), // IP address
        expect.any(String)  // User agent
      );
    });

    it('should return 401 for invalid credentials', async () => {
      mockAuthService.login.mockRejectedValue({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
        statusCode: 401,
      });

      const response = await request(app)
        .post('/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('INVALID_CREDENTIALS');
      expect(response.body.message).toBe('Invalid email or password');
    });

    it('should return 403 for inactive user', async () => {
      mockAuthService.login.mockRejectedValue({
        code: 'USER_INACTIVE',
        message: 'User account is inactive',
        statusCode: 403,
      });

      const response = await request(app)
        .post('/auth/login')
        .send(loginData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('USER_INACTIVE');
    });
  });

  describe('POST /auth/register', () => {
    const registerData = {
      email: 'newuser@powergrid.com',
      password: 'NewPassword123!',
      first_name: 'New',
      last_name: 'User',
      role: UserRole.EMPLOYEE,
      team_id: 'test-team',
    };

    const mockUser = {
      user_id: 'new-user-id',
      email: 'newuser@powergrid.com',
      first_name: 'New',
      last_name: 'User',
      role: UserRole.EMPLOYEE,
      team_id: 'test-team',
      is_active: true,

    };

    it('should register user successfully', async () => {
      mockAuthService.register.mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/auth/register')
        .send(registerData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toEqual(mockUser);
      expect(response.body.message).toBe('User registered successfully');
      expect(mockAuthService.register).toHaveBeenCalledWith(registerData);
    });

    it('should return 409 for existing email', async () => {
      mockAuthService.register.mockRejectedValue({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Email address already exists',
        statusCode: 409,
      });

      const response = await request(app)
        .post('/auth/register')
        .send(registerData)
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('EMAIL_ALREADY_EXISTS');
    });

    it('should return 400 for weak password', async () => {
      mockAuthService.register.mockRejectedValue({
        code: 'WEAK_PASSWORD',
        message: 'Password does not meet security requirements',
        statusCode: 400,
        details: ['Password must contain at least one special character'],
      });

      const response = await request(app)
        .post('/auth/register')
        .send({ ...registerData, password: 'weakpassword' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('WEAK_PASSWORD');
      expect(response.body.details).toBeDefined();
    });
  });

  describe('POST /auth/refresh', () => {
    const refreshTokenData = {
      refreshToken: 'mock-refresh-token',
    };

    const mockRefreshResponse = {
      token: 'new-jwt-token',
      expiresIn: '24h',
    };

    it('should refresh token successfully', async () => {
      mockAuthService.refreshToken.mockResolvedValue(mockRefreshResponse);

      const response = await request(app)
        .post('/auth/refresh')
        .send(refreshTokenData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockRefreshResponse);
      expect(response.body.message).toBe('Token refreshed successfully');
      expect(mockAuthService.refreshToken).toHaveBeenCalledWith(refreshTokenData.refreshToken);
    });

    it('should return 400 for missing refresh token', async () => {
      const response = await request(app)
        .post('/auth/refresh')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('MISSING_REFRESH_TOKEN');
      expect(response.body.message).toBe('Refresh token is required');
    });

    it('should return 401 for invalid refresh token', async () => {
      mockAuthService.refreshToken.mockRejectedValue({
        code: 'TOKEN_INVALID',
        message: 'Invalid token',
        statusCode: 401,
      });

      const response = await request(app)
        .post('/auth/refresh')
        .send(refreshTokenData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('TOKEN_INVALID');
    });
  });

  describe('POST /auth/password-reset/request', () => {
    const resetRequestData = {
      email: 'test@powergrid.com',
    };

    it('should always return success for password reset request', async () => {
      mockAuthService.initiatePasswordReset.mockResolvedValue();

      const response = await request(app)
        .post('/auth/password-reset/request')
        .send(resetRequestData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('If the email exists, a password reset link has been sent');
      expect(mockAuthService.initiatePasswordReset).toHaveBeenCalledWith(resetRequestData);
    });

    it('should return success even for non-existent email', async () => {
      mockAuthService.initiatePasswordReset.mockRejectedValue(new Error('User not found'));

      const response = await request(app)
        .post('/auth/password-reset/request')
        .send({ email: 'nonexistent@powergrid.com' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('If the email exists, a password reset link has been sent');
    });
  });

  describe('POST /auth/password-reset/confirm', () => {
    const resetConfirmData = {
      token: 'reset-token',
      new_password: 'NewPassword123!',
    };

    it('should reset password successfully', async () => {
      mockAuthService.completePasswordReset.mockResolvedValue();

      const response = await request(app)
        .post('/auth/password-reset/confirm')
        .send(resetConfirmData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Password reset successful');
      expect(mockAuthService.completePasswordReset).toHaveBeenCalledWith(resetConfirmData);
    });

    it('should return 401 for invalid reset token', async () => {
      mockAuthService.completePasswordReset.mockRejectedValue({
        code: 'TOKEN_INVALID',
        message: 'Invalid token',
        statusCode: 401,
      });

      const response = await request(app)
        .post('/auth/password-reset/confirm')
        .send(resetConfirmData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('TOKEN_INVALID');
    });

    it('should return 400 for weak new password', async () => {
      mockAuthService.completePasswordReset.mockRejectedValue({
        code: 'WEAK_PASSWORD',
        message: 'Password does not meet security requirements',
        statusCode: 400,
        details: ['Password must contain at least one special character'],
      });

      const response = await request(app)
        .post('/auth/password-reset/confirm')
        .send({ ...resetConfirmData, new_password: 'weakpassword' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('WEAK_PASSWORD');
      expect(response.body.details).toBeDefined();
    });
  });
});