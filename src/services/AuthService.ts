import { UserRepository } from '../repositories/UserRepository';
import { JWTUtils } from '../utils/jwt';
import { PasswordUtils } from '../utils/password';
import { 
  LoginRequest, 
  LoginResponse, 
  CreateUserRequest, 
  User, 
  PublicUser, 
  JWTPayload,
  RefreshTokenPayload,
  AUTH_ERRORS,
  PasswordResetRequest,
  PasswordResetConfirm
} from '../types/auth';
import { logError, logInfo } from '../config/logger';
import { redis } from '../config/redis';

export class AuthService {
  private userRepository: UserRepository;

  constructor() {
    this.userRepository = new UserRepository();
  }

  /**
   * Authenticate user and return JWT tokens
   */
  async login(loginData: LoginRequest, ipAddress?: string, userAgent?: string): Promise<LoginResponse> {
    try {
      // Find user by email
      const user = await this.userRepository.findByEmail(loginData.email);
      
      if (!user) {
        logInfo('Login attempt with non-existent email', { email: loginData.email });
        throw AUTH_ERRORS.INVALID_CREDENTIALS;
      }

      // Check if user is active
      if (!user.is_active) {
        logInfo('Login attempt with inactive user', { user_id: user.user_id, email: user.email });
        throw AUTH_ERRORS.USER_INACTIVE;
      }

      // Verify password
      const isPasswordValid = await PasswordUtils.verifyPassword(loginData.password, user.password_hash);
      
      if (!isPasswordValid) {
        logInfo('Login attempt with invalid password', { user_id: user.user_id, email: user.email });
        throw AUTH_ERRORS.INVALID_CREDENTIALS;
      }

      // Generate tokens
      const jwtPayload: JWTPayload = {
        user_id: user.user_id,
        email: user.email,
        role: user.role,
        team_id: user.team_id,
      };

      const accessToken = JWTUtils.generateAccessToken(jwtPayload);
      
      const refreshTokenPayload: RefreshTokenPayload = {
        user_id: user.user_id,
        token_version: 1, // Can be incremented to invalidate all refresh tokens
      };
      
      const refreshToken = JWTUtils.generateRefreshToken(refreshTokenPayload);

      // Create session record
      const tokenHash = JWTUtils.hashToken(accessToken);
      const refreshTokenHash = JWTUtils.hashToken(refreshToken);
      
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours from now

      await this.userRepository.createSession({
        user_id: user.user_id,
        token_hash: tokenHash,
        refresh_token_hash: refreshTokenHash,
        expires_at: expiresAt,
        ip_address: ipAddress,
        user_agent: userAgent,
      });

      // Update last login
      await this.userRepository.updateLastLogin(user.user_id);

      // Cache user data in Redis for quick access
      await this.cacheUserData(user);

      const publicUser = this.toPublicUser(user);

      logInfo('User logged in successfully', { 
        user_id: user.user_id, 
        email: user.email,
        ip_address: ipAddress 
      });

      return {
        user: publicUser,
        token: accessToken,
        refreshToken: refreshToken,
        expiresIn: '24h',
      };
    } catch (error: any) {
      if (error.code && error.statusCode) {
        throw error;
      }
      
      logError(error, { context: 'login', email: loginData.email });
      throw new Error('Login failed');
    }
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken: string): Promise<{ token: string; expiresIn: string }> {
    try {
      // Verify refresh token
      const payload = JWTUtils.verifyRefreshToken(refreshToken);
      
      // Find user
      const user = await this.userRepository.findById(payload.user_id);
      
      if (!user || !user.is_active) {
        throw AUTH_ERRORS.USER_NOT_FOUND;
      }

      // Verify session exists
      const refreshTokenHash = JWTUtils.hashToken(refreshToken);
      const session = await this.userRepository.findSessionByTokenHash(refreshTokenHash);
      
      if (!session) {
        throw AUTH_ERRORS.TOKEN_INVALID;
      }

      // Generate new access token
      const jwtPayload: JWTPayload = {
        user_id: user.user_id,
        email: user.email,
        role: user.role,
        team_id: user.team_id,
      };

      const newAccessToken = JWTUtils.generateAccessToken(jwtPayload);

      logInfo('Token refreshed', { user_id: user.user_id });

      return {
        token: newAccessToken,
        expiresIn: '24h',
      };
    } catch (error: any) {
      if (error.code && error.statusCode) {
        throw error;
      }
      
      logError(error, { context: 'refreshToken' });
      throw AUTH_ERRORS.TOKEN_INVALID;
    }
  }

  /**
   * Logout user and invalidate session
   */
  async logout(token: string): Promise<void> {
    try {
      const tokenHash = JWTUtils.hashToken(token);
      const session = await this.userRepository.findSessionByTokenHash(tokenHash);
      
      if (session) {
        await this.userRepository.deleteSession(session.session_id);
        
        // Remove user data from cache
        await this.removeCachedUserData(session.user_id);
        
        logInfo('User logged out', { user_id: session.user_id });
      }
    } catch (error) {
      logError(error as Error, { context: 'logout' });
      // Don't throw error for logout - it should always succeed
    }
  }

  /**
   * Logout user from all devices
   */
  async logoutAll(userId: string): Promise<void> {
    try {
      await this.userRepository.deleteAllUserSessions(userId);
      await this.removeCachedUserData(userId);
      
      logInfo('User logged out from all devices', { user_id: userId });
    } catch (error) {
      logError(error as Error, { context: 'logoutAll', user_id: userId });
      throw error;
    }
  }

  /**
   * Register a new user
   */
  async register(userData: CreateUserRequest): Promise<PublicUser> {
    try {
      // Check if email already exists
      const existingUser = await this.userRepository.findByEmail(userData.email);
      
      if (existingUser) {
        throw AUTH_ERRORS.EMAIL_ALREADY_EXISTS;
      }

      // Validate password strength
      const passwordValidation = PasswordUtils.validatePasswordStrength(userData.password);
      
      if (!passwordValidation.isValid) {
        throw {
          ...AUTH_ERRORS.WEAK_PASSWORD,
          details: passwordValidation.errors,
        };
      }

      // Hash password
      const passwordHash = await PasswordUtils.hashPassword(userData.password);

      // Create user
      const user = await this.userRepository.createUser({
        ...userData,
        password_hash: passwordHash,
      });

      logInfo('User registered', { user_id: user.user_id, email: user.email });

      return this.toPublicUser(user);
    } catch (error: any) {
      if (error.code && error.statusCode) {
        throw error;
      }
      
      logError(error, { context: 'register', email: userData.email });
      throw error;
    }
  }

  /**
   * Initiate password reset process
   */
  async initiatePasswordReset(resetData: PasswordResetRequest): Promise<void> {
    try {
      const user = await this.userRepository.findByEmail(resetData.email);
      
      if (!user) {
        // Don't reveal if email exists or not
        logInfo('Password reset requested for non-existent email', { email: resetData.email });
        return;
      }

      if (!user.is_active) {
        logInfo('Password reset requested for inactive user', { user_id: user.user_id });
        return;
      }

      // Generate secure token
      const resetToken = JWTUtils.generateSecureToken();
      const tokenHash = JWTUtils.hashToken(resetToken);
      
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour expiry

      // Store reset token
      await this.userRepository.createPasswordResetToken({
        user_id: user.user_id,
        token_hash: tokenHash,
        expires_at: expiresAt,
        used: false,
      });

      // TODO: Send email with reset token
      // This would be implemented when email service is added
      
      logInfo('Password reset initiated', { user_id: user.user_id, email: user.email });
    } catch (error) {
      logError(error as Error, { context: 'initiatePasswordReset', email: resetData.email });
      throw error;
    }
  }

  /**
   * Complete password reset
   */
  async completePasswordReset(resetData: PasswordResetConfirm): Promise<void> {
    try {
      const tokenHash = JWTUtils.hashToken(resetData.token);
      const resetToken = await this.userRepository.findPasswordResetToken(tokenHash);
      
      if (!resetToken) {
        throw AUTH_ERRORS.TOKEN_INVALID;
      }

      // Validate new password
      const passwordValidation = PasswordUtils.validatePasswordStrength(resetData.new_password);
      
      if (!passwordValidation.isValid) {
        throw {
          ...AUTH_ERRORS.WEAK_PASSWORD,
          details: passwordValidation.errors,
        };
      }

      // Hash new password
      const passwordHash = await PasswordUtils.hashPassword(resetData.new_password);

      // Update user password
      await this.userRepository.updatePassword(resetToken.user_id, passwordHash);

      // Mark token as used
      await this.userRepository.markPasswordResetTokenUsed(resetToken.token_id);

      // Logout user from all devices for security
      await this.logoutAll(resetToken.user_id);

      logInfo('Password reset completed', { user_id: resetToken.user_id });
    } catch (error: any) {
      if (error.code && error.statusCode) {
        throw error;
      }
      
      logError(error, { context: 'completePasswordReset' });
      throw error;
    }
  }

  /**
   * Get user profile
   */
  async getUserProfile(userId: string): Promise<PublicUser> {
    try {
      // Try to get from cache first
      const cachedUser = await this.getCachedUserData(userId);
      
      if (cachedUser) {
        return this.toPublicUser(cachedUser);
      }

      // Get from database
      const user = await this.userRepository.findById(userId);
      
      if (!user) {
        throw AUTH_ERRORS.USER_NOT_FOUND;
      }

      // Cache for future requests
      await this.cacheUserData(user);

      return this.toPublicUser(user);
    } catch (error: any) {
      if (error.code && error.statusCode) {
        throw error;
      }
      
      logError(error, { context: 'getUserProfile', user_id: userId });
      throw error;
    }
  }

  /**
   * Clean up expired sessions and tokens
   */
  async cleanupExpiredData(): Promise<void> {
    try {
      const [expiredSessions, expiredTokens] = await Promise.all([
        this.userRepository.cleanupExpiredSessions(),
        this.userRepository.cleanupExpiredPasswordResetTokens(),
      ]);

      logInfo('Expired data cleaned up', { 
        expired_sessions: expiredSessions,
        expired_tokens: expiredTokens 
      });
    } catch (error) {
      logError(error as Error, { context: 'cleanupExpiredData' });
    }
  }

  /**
   * Convert User to PublicUser (remove sensitive data)
   */
  private toPublicUser(user: User): PublicUser {
    return {
      user_id: user.user_id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role,
      team_id: user.team_id,
      is_active: user.is_active,
      last_login: user.last_login,
    };
  }

  /**
   * Cache user data in Redis
   */
  private async cacheUserData(user: User): Promise<void> {
    try {
      const cacheKey = `user:${user.user_id}`;
      const userData = JSON.stringify(user);
      
      await redis.set(cacheKey, userData, 3600); // Cache for 1 hour
    } catch (error) {
      logError(error as Error, { context: 'cacheUserData', user_id: user.user_id });
      // Don't throw - caching is not critical
    }
  }

  /**
   * Get cached user data from Redis
   */
  private async getCachedUserData(userId: string): Promise<User | null> {
    try {
      const cacheKey = `user:${userId}`;
      const userData = await redis.get(cacheKey);
      
      if (userData) {
        return JSON.parse(userData) as User;
      }
      
      return null;
    } catch (error) {
      logError(error as Error, { context: 'getCachedUserData', user_id: userId });
      return null;
    }
  }

  /**
   * Remove cached user data from Redis
   */
  private async removeCachedUserData(userId: string): Promise<void> {
    try {
      const cacheKey = `user:${userId}`;
      await redis.del(cacheKey);
    } catch (error) {
      logError(error as Error, { context: 'removeCachedUserData', user_id: userId });
      // Don't throw - cache removal is not critical
    }
  }
}