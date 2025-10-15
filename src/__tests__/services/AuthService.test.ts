import { AuthService } from '../../services/AuthService';
import { UserRepository } from '../../repositories/UserRepository';
import { generateToken, verifyToken } from '../../utils/jwt';
import { hashPassword, comparePassword } from '../../utils/password';
import { redis } from '../../config/redis';

// Mock dependencies
jest.mock('../../repositories/UserRepository');
jest.mock('../../utils/jwt');
jest.mock('../../utils/password');
jest.mock('../../config/redis', () => ({
  redis: {
    client: {
      setEx: jest.fn(),
      get: jest.fn(),
      del: jest.fn(),
      keys: jest.fn(),
    },
  },
}));

const MockUserRepository = UserRepository as jest.MockedClass<typeof UserRepository>;
const mockGenerateToken = generateToken as jest.MockedFunction<typeof generateToken>;
const mockVerifyToken = verifyToken as jest.MockedFunction<typeof verifyToken>;
const mockHashPassword = hashPassword as jest.MockedFunction<typeof hashPassword>;
const mockComparePassword = comparePassword as jest.MockedFunction<typeof comparePassword>;

describe('AuthService', () => {
  let authService: AuthService;
  let mockUserRepository: jest.Mocked<UserRepository>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUserRepository = new MockUserRepository() as jest.Mocked<UserRepository>;
    authService = new AuthService();
    (authService as any).userRepository = mockUserRepository;
  });

  describe('login', () => {
    const mockUser = {
      user_id: 'user-123',
      email: 'test@powergrid.com',
      password_hash: 'hashed-password',
      role: 'user' as const,
      team_id: 'team-1',
      created_at: new Date(),
      updated_at: new Date(),
    };

    it('should login successfully with valid credentials', async () => {
      mockUserRepository.findByEmail.mockResolvedValue(mockUser);
      mockComparePassword.mockResolvedValue(true);
      mockGenerateToken.mockReturnValue('access-token');

      const result = await authService.login('test@powergrid.com', 'password');

      expect(result).toEqual({
        user: {
          userId: 'user-123',
          email: 'test@powergrid.com',
          role: 'user',
          teamId: 'team-1',
        },
        accessToken: 'access-token',
        refreshToken: expect.any(String),
      });
      expect(mockUserRepository.findByEmail).toHaveBeenCalledWith('test@powergrid.com');
      expect(mockComparePassword).toHaveBeenCalledWith('password', 'hashed-password');
    });

    it('should throw error for invalid email', async () => {
      mockUserRepository.findByEmail.mockResolvedValue(null);

      await expect(authService.login('invalid@email.com', 'password'))
        .rejects.toThrow('Invalid credentials');
    });

    it('should throw error for invalid password', async () => {
      mockUserRepository.findByEmail.mockResolvedValue(mockUser);
      mockComparePassword.mockResolvedValue(false);

      await expect(authService.login('test@powergrid.com', 'wrong-password'))
        .rejects.toThrow('Invalid credentials');
    });
  });

  describe('register', () => {
    it('should register new user successfully', async () => {
      const userData = {
        email: 'new@powergrid.com',
        password: 'password123',
        role: 'user' as const,
        teamId: 'team-1',
      };

      mockUserRepository.findByEmail.mockResolvedValue(null);
      mockHashPassword.mockResolvedValue('hashed-password');
      mockUserRepository.createUser.mockResolvedValue({
        user_id: 'user-456',
        email: 'new@powergrid.com',
        password_hash: 'hashed-password',
        role: 'user',
        team_id: 'team-1',
        created_at: new Date(),
        updated_at: new Date(),
      });
      mockGenerateToken.mockReturnValue('access-token');

      const result = await authService.register(userData);

      expect(result).toEqual({
        user: {
          userId: 'user-456',
          email: 'new@powergrid.com',
          role: 'user',
          teamId: 'team-1',
        },
        accessToken: 'access-token',
        refreshToken: expect.any(String),
      });
    });

    it('should throw error if user already exists', async () => {
      const userData = {
        email: 'existing@powergrid.com',
        password: 'password123',
        role: 'user' as const,
        teamId: 'team-1',
      };

      mockUserRepository.findByEmail.mockResolvedValue({
        user_id: 'existing-user',
        email: 'existing@powergrid.com',
        password_hash: 'hash',
        role: 'user',
        team_id: 'team-1',
        created_at: new Date(),
        updated_at: new Date(),
      });

      await expect(authService.register(userData))
        .rejects.toThrow('User already exists');
    });
  });

  describe('refreshToken', () => {
    it('should refresh token successfully', async () => {
      const mockUser = {
        user_id: 'user-123',
        email: 'test@powergrid.com',
        password_hash: 'hash',
        role: 'user' as const,
        team_id: 'team-1',
        created_at: new Date(),
        updated_at: new Date(),
      };

      (redis.client.get as jest.Mock).mockResolvedValue(JSON.stringify(mockUser));
      mockGenerateToken.mockReturnValue('new-access-token');

      const result = await authService.refreshToken('valid-refresh-token');

      expect(result).toEqual({
        user: {
          userId: 'user-123',
          email: 'test@powergrid.com',
          role: 'user',
          teamId: 'team-1',
        },
        accessToken: 'new-access-token',
        refreshToken: expect.any(String),
      });
    });

    it('should throw error for invalid refresh token', async () => {
      (redis.client.get as jest.Mock).mockResolvedValue(null);

      await expect(authService.refreshToken('invalid-token'))
        .rejects.toThrow('Invalid refresh token');
    });
  });

  describe('logout', () => {
    it('should logout user successfully', async () => {
      (redis.client.del as jest.Mock).mockResolvedValue(1);

      await authService.logout('user-123', 'refresh-token');

      expect(redis.client.del).toHaveBeenCalledWith('refresh_token:refresh-token');
      expect(redis.client.del).toHaveBeenCalledWith('user_cache:user-123');
    });
  });

  describe('logoutAll', () => {
    it('should logout all user sessions', async () => {
      (redis.client.keys as jest.Mock).mockResolvedValue([
        'refresh_token:token1',
        'refresh_token:token2',
      ]);
      (redis.client.del as jest.Mock).mockResolvedValue(1);

      await authService.logoutAll('user-123');

      expect(redis.client.keys).toHaveBeenCalledWith('refresh_token:*');
      expect(redis.client.del).toHaveBeenCalledTimes(3); // 2 tokens + user cache
    });
  });

  describe('getUserProfile', () => {
    it('should get user profile from cache', async () => {
      const mockUser = {
        userId: 'user-123',
        email: 'test@powergrid.com',
        role: 'user',
        teamId: 'team-1',
      };

      (redis.client.get as jest.Mock).mockResolvedValue(JSON.stringify(mockUser));

      const result = await authService.getUserProfile('user-123');

      expect(result).toEqual(mockUser);
      expect(redis.client.get).toHaveBeenCalledWith('user_cache:user-123');
    });

    it('should get user profile from database if not cached', async () => {
      const mockDbUser = {
        user_id: 'user-123',
        email: 'test@powergrid.com',
        password_hash: 'hash',
        role: 'user' as const,
        team_id: 'team-1',
        created_at: new Date(),
        updated_at: new Date(),
      };

      (redis.client.get as jest.Mock).mockResolvedValue(null);
      mockUserRepository.findById.mockResolvedValue(mockDbUser);
      (redis.client.setEx as jest.Mock).mockResolvedValue('OK');

      const result = await authService.getUserProfile('user-123');

      expect(result).toEqual({
        userId: 'user-123',
        email: 'test@powergrid.com',
        role: 'user',
        teamId: 'team-1',
      });
      expect(mockUserRepository.findById).toHaveBeenCalledWith('user-123');
      expect(redis.client.setEx).toHaveBeenCalled();
    });
  });
});