import { BaseRepository } from './BaseRepository';
import { User, CreateUserRequest, UserRole, UserSession, PasswordResetToken } from '../types/auth';
import { logError, logInfo } from '../config/logger';

export class UserRepository extends BaseRepository<User> {
  private static readonly TABLE_NAME = 'users';
  private static readonly SESSIONS_TABLE = 'user_sessions';
  private static readonly PASSWORD_RESET_TABLE = 'password_reset_tokens';

  constructor() {
    super(UserRepository.TABLE_NAME);
  }

  protected getIdColumn(): string {
    return 'user_id';
  }

  /**
   * Create a new user
   */
  async createUser(userData: CreateUserRequest & { password_hash: string }): Promise<User> {
    try {
      const [user] = await this.db(UserRepository.TABLE_NAME)
        .insert({
          email: userData.email,
          password_hash: userData.password_hash,
          first_name: userData.first_name,
          last_name: userData.last_name,
          role: userData.role,
          team_id: userData.team_id,
          is_active: true,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .returning('*');

      logInfo('User created', { user_id: user.user_id, email: user.email });
      return user;
    } catch (error) {
      logError(error as Error, { context: 'createUser', email: userData.email });
      throw error;
    }
  }

  /**
   * Find user by email
   */
  async findByEmail(email: string): Promise<User | null> {
    try {
      const user = await this.db(UserRepository.TABLE_NAME)
        .where({ email })
        .first();

      return user || null;
    } catch (error) {
      logError(error as Error, { context: 'findByEmail', email });
      throw error;
    }
  }

  /**
   * Find user by ID
   */
  override async findById(userId: string): Promise<User | null> {
    try {
      const user = await this.db(UserRepository.TABLE_NAME)
        .where({ user_id: userId })
        .first();

      return user || null;
    } catch (error) {
      logError(error as Error, { context: 'findById', user_id: userId });
      throw error;
    }
  }

  /**
   * Update user's last login timestamp
   */
  async updateLastLogin(userId: string): Promise<void> {
    try {
      await this.db(UserRepository.TABLE_NAME)
        .where({ user_id: userId })
        .update({
          last_login: new Date(),
          updated_at: new Date(),
        });

      logInfo('User last login updated', { user_id: userId });
    } catch (error) {
      logError(error as Error, { context: 'updateLastLogin', user_id: userId });
      throw error;
    }
  }

  /**
   * Update user password
   */
  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    try {
      await this.db(UserRepository.TABLE_NAME)
        .where({ user_id: userId })
        .update({
          password_hash: passwordHash,
          updated_at: new Date(),
        });

      logInfo('User password updated', { user_id: userId });
    } catch (error) {
      logError(error as Error, { context: 'updatePassword', user_id: userId });
      throw error;
    }
  }

  /**
   * Update user profile
   */
  async updateUser(userId: string, updates: Partial<User>): Promise<User> {
    try {
      const [user] = await this.db(UserRepository.TABLE_NAME)
        .where({ user_id: userId })
        .update({
          ...updates,
          updated_at: new Date(),
        })
        .returning('*');

      logInfo('User updated', { user_id: userId });
      return user;
    } catch (error) {
      logError(error as Error, { context: 'updateUser', user_id: userId });
      throw error;
    }
  }

  /**
   * Deactivate user account
   */
  async deactivateUser(userId: string): Promise<void> {
    try {
      await this.db(UserRepository.TABLE_NAME)
        .where({ user_id: userId })
        .update({
          is_active: false,
          updated_at: new Date(),
        });

      logInfo('User deactivated', { user_id: userId });
    } catch (error) {
      logError(error as Error, { context: 'deactivateUser', user_id: userId });
      throw error;
    }
  }

  /**
   * Get all users with optional filtering
   */
  async findUsers(filters: {
    role?: UserRole;
    team_id?: string;
    is_active?: boolean;
    limit?: number;
    offset?: number;
  } = {}): Promise<User[]> {
    try {
      let query = this.db(UserRepository.TABLE_NAME);

      if (filters.role) {
        query = query.where({ role: filters.role });
      }

      if (filters.team_id) {
        query = query.where({ team_id: filters.team_id });
      }

      if (filters.is_active !== undefined) {
        query = query.where({ is_active: filters.is_active });
      }

      if (filters.limit) {
        query = query.limit(filters.limit);
      }

      if (filters.offset) {
        query = query.offset(filters.offset);
      }

      const users = await query.orderBy('created_at', 'desc');
      return users;
    } catch (error) {
      logError(error as Error, { context: 'findUsers', filters });
      throw error;
    }
  }

  /**
   * Create user session
   */
  async createSession(sessionData: Omit<UserSession, 'session_id' | 'created_at' | 'last_activity'>): Promise<UserSession> {
    try {
      const [session] = await this.db(UserRepository.SESSIONS_TABLE)
        .insert({
          ...sessionData,
          created_at: new Date(),
          last_activity: new Date(),
        })
        .returning('*');

      return session;
    } catch (error) {
      logError(error as Error, { context: 'createSession', user_id: sessionData.user_id });
      throw error;
    }
  }

  /**
   * Find session by token hash
   */
  async findSessionByTokenHash(tokenHash: string): Promise<UserSession | null> {
    try {
      const session = await this.db(UserRepository.SESSIONS_TABLE)
        .where({ token_hash: tokenHash })
        .where('expires_at', '>', new Date())
        .first();

      return session || null;
    } catch (error) {
      logError(error as Error, { context: 'findSessionByTokenHash' });
      throw error;
    }
  }

  /**
   * Update session activity
   */
  async updateSessionActivity(sessionId: string): Promise<void> {
    try {
      await this.db(UserRepository.SESSIONS_TABLE)
        .where({ session_id: sessionId })
        .update({ last_activity: new Date() });
    } catch (error) {
      logError(error as Error, { context: 'updateSessionActivity', session_id: sessionId });
      throw error;
    }
  }

  /**
   * Delete session (logout)
   */
  async deleteSession(sessionId: string): Promise<void> {
    try {
      await this.db(UserRepository.SESSIONS_TABLE)
        .where({ session_id: sessionId })
        .del();

      logInfo('Session deleted', { session_id: sessionId });
    } catch (error) {
      logError(error as Error, { context: 'deleteSession', session_id: sessionId });
      throw error;
    }
  }

  /**
   * Delete all user sessions (logout from all devices)
   */
  async deleteAllUserSessions(userId: string): Promise<void> {
    try {
      await this.db(UserRepository.SESSIONS_TABLE)
        .where({ user_id: userId })
        .del();

      logInfo('All user sessions deleted', { user_id: userId });
    } catch (error) {
      logError(error as Error, { context: 'deleteAllUserSessions', user_id: userId });
      throw error;
    }
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions(): Promise<number> {
    try {
      const deletedCount = await this.db(UserRepository.SESSIONS_TABLE)
        .where('expires_at', '<', new Date())
        .del();

      if (deletedCount > 0) {
        logInfo('Expired sessions cleaned up', { count: deletedCount });
      }

      return deletedCount;
    } catch (error) {
      logError(error as Error, { context: 'cleanupExpiredSessions' });
      throw error;
    }
  }

  /**
   * Create password reset token
   */
  async createPasswordResetToken(tokenData: Omit<PasswordResetToken, 'token_id' | 'created_at'>): Promise<PasswordResetToken> {
    try {
      const [token] = await this.db(UserRepository.PASSWORD_RESET_TABLE)
        .insert({
          ...tokenData,
          created_at: new Date(),
        })
        .returning('*');

      return token;
    } catch (error) {
      logError(error as Error, { context: 'createPasswordResetToken', user_id: tokenData.user_id });
      throw error;
    }
  }

  /**
   * Find password reset token
   */
  async findPasswordResetToken(tokenHash: string): Promise<PasswordResetToken | null> {
    try {
      const token = await this.db(UserRepository.PASSWORD_RESET_TABLE)
        .where({ token_hash: tokenHash })
        .where('expires_at', '>', new Date())
        .where({ used: false })
        .first();

      return token || null;
    } catch (error) {
      logError(error as Error, { context: 'findPasswordResetToken' });
      throw error;
    }
  }

  /**
   * Mark password reset token as used
   */
  async markPasswordResetTokenUsed(tokenId: string): Promise<void> {
    try {
      await this.db(UserRepository.PASSWORD_RESET_TABLE)
        .where({ token_id: tokenId })
        .update({ used: true });

      logInfo('Password reset token marked as used', { token_id: tokenId });
    } catch (error) {
      logError(error as Error, { context: 'markPasswordResetTokenUsed', token_id: tokenId });
      throw error;
    }
  }

  /**
   * Clean up expired password reset tokens
   */
  async cleanupExpiredPasswordResetTokens(): Promise<number> {
    try {
      const deletedCount = await this.db(UserRepository.PASSWORD_RESET_TABLE)
        .where('expires_at', '<', new Date())
        .del();

      if (deletedCount > 0) {
        logInfo('Expired password reset tokens cleaned up', { count: deletedCount });
      }

      return deletedCount;
    } catch (error) {
      logError(error as Error, { context: 'cleanupExpiredPasswordResetTokens' });
      throw error;
    }
  }
}