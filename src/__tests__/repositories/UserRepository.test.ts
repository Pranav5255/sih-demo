import { UserRepository } from '../../repositories/UserRepository';
import { db } from '../../database/connection';

// Mock database
jest.mock('../../database/connection', () => ({
  db: {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    returning: jest.fn(),
    first: jest.fn(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    count: jest.fn().mockReturnThis(),
    join: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
  },
}));

const mockDb = db as jest.Mocked<typeof db>;

describe('UserRepository', () => {
  let userRepository: UserRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    userRepository = new UserRepository();
  });

  const mockUser = {
    user_id: 'user-123',
    email: 'test@powergrid.com',
    password_hash: 'hashed-password',
    role: 'user' as const,
    team_id: 'team-1',
    created_at: new Date(),
    updated_at: new Date(),
  };

  describe('findByEmail', () => {
    it('should find user by email', async () => {
      mockDb.first.mockResolvedValue(mockUser);

      const result = await userRepository.findByEmail('test@powergrid.com');

      expect(result).toEqual(mockUser);
      expect(mockDb.select).toHaveBeenCalledWith('*');
      expect(mockDb.from).toHaveBeenCalledWith('users');
      expect(mockDb.where).toHaveBeenCalledWith('email', 'test@powergrid.com');
      expect(mockDb.first).toHaveBeenCalled();
    });

    it('should return null if user not found', async () => {
      mockDb.first.mockResolvedValue(null);

      const result = await userRepository.findByEmail('nonexistent@powergrid.com');

      expect(result).toBeNull();
    });

    it('should handle database errors', async () => {
      mockDb.first.mockRejectedValue(new Error('Database error'));

      await expect(userRepository.findByEmail('test@powergrid.com'))
        .rejects.toThrow('Database error');
    });
  });

  describe('findById', () => {
    it('should find user by id', async () => {
      mockDb.first.mockResolvedValue(mockUser);

      const result = await userRepository.findById('user-123');

      expect(result).toEqual(mockUser);
      expect(mockDb.where).toHaveBeenCalledWith('user_id', 'user-123');
    });

    it('should return null if user not found', async () => {
      mockDb.first.mockResolvedValue(null);

      const result = await userRepository.findById('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('createUser', () => {
    it('should create new user', async () => {
      const userData = {
        email: 'new@powergrid.com',
        password_hash: 'hashed-password',
        role: 'user' as const,
        team_id: 'team-1',
      };

      const createdUser = {
        user_id: 'user-456',
        ...userData,
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockDb.returning.mockResolvedValue([createdUser]);

      const result = await userRepository.createUser(userData);

      expect(result).toEqual(createdUser);
      expect(mockDb.insert).toHaveBeenCalledWith(expect.objectContaining({
        ...userData,
        user_id: expect.any(String),
        created_at: expect.any(Date),
        updated_at: expect.any(Date),
      }));
      expect(mockDb.into).toHaveBeenCalledWith('users');
    });

    it('should generate UUID for user_id', async () => {
      const userData = {
        email: 'new@powergrid.com',
        password_hash: 'hashed-password',
        role: 'user' as const,
        team_id: 'team-1',
      };

      mockDb.returning.mockResolvedValue([{ ...mockUser, ...userData }]);

      await userRepository.createUser(userData);

      expect(mockDb.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),
        })
      );
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      const updateData = {
        email: 'updated@powergrid.com',
        role: 'admin' as const,
      };

      const updatedUser = { ...mockUser, ...updateData };
      mockDb.returning.mockResolvedValue([updatedUser]);

      const result = await userRepository.updateUser('user-123', updateData);

      expect(result).toEqual(updatedUser);
      expect(mockDb.update).toHaveBeenCalledWith(expect.objectContaining({
        ...updateData,
        updated_at: expect.any(Date),
      }));
      expect(mockDb.where).toHaveBeenCalledWith('user_id', 'user-123');
    });

    it('should return null if user not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await userRepository.updateUser('non-existent', { email: 'new@email.com' });

      expect(result).toBeNull();
    });
  });

  describe('deleteUser', () => {
    it('should delete user successfully', async () => {
      mockDb.where.mockResolvedValue(1);

      const result = await userRepository.deleteUser('user-123');

      expect(result).toBe(true);
      expect(mockDb.delete).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalledWith('user_id', 'user-123');
    });

    it('should return false if user not found', async () => {
      mockDb.where.mockResolvedValue(0);

      const result = await userRepository.deleteUser('non-existent');

      expect(result).toBe(false);
    });
  });

  describe('findByTeam', () => {
    it('should find users by team', async () => {
      const teamUsers = [mockUser, { ...mockUser, user_id: 'user-456' }];
      mockDb.orderBy.mockResolvedValue(teamUsers);

      const result = await userRepository.findByTeam('team-1');

      expect(result).toEqual(teamUsers);
      expect(mockDb.where).toHaveBeenCalledWith('team_id', 'team-1');
      expect(mockDb.orderBy).toHaveBeenCalledWith('email', 'asc');
    });
  });

  describe('findByRole', () => {
    it('should find users by role', async () => {
      const adminUsers = [{ ...mockUser, role: 'admin' }];
      mockDb.orderBy.mockResolvedValue(adminUsers);

      const result = await userRepository.findByRole('admin');

      expect(result).toEqual(adminUsers);
      expect(mockDb.where).toHaveBeenCalledWith('role', 'admin');
      expect(mockDb.orderBy).toHaveBeenCalledWith('email', 'asc');
    });
  });

  describe('searchUsers', () => {
    it('should search users by email pattern', async () => {
      const searchResults = [mockUser];
      mockDb.orderBy.mockResolvedValue(searchResults);

      const result = await userRepository.searchUsers('test@');

      expect(result).toEqual(searchResults);
      expect(mockDb.where).toHaveBeenCalledWith('email', 'ilike', '%test@%');
    });

    it('should limit search results', async () => {
      const searchResults = [mockUser];
      mockDb.limit.mockResolvedValue(searchResults);

      const result = await userRepository.searchUsers('test', 5);

      expect(result).toEqual(searchResults);
      expect(mockDb.limit).toHaveBeenCalledWith(5);
    });
  });

  describe('getUsersWithTeamInfo', () => {
    it('should get users with team information', async () => {
      const usersWithTeams = [{
        ...mockUser,
        team_name: 'Infrastructure Team',
        team_email: 'infrastructure@powergrid.com',
      }];

      mockDb.orderBy.mockResolvedValue(usersWithTeams);

      const result = await userRepository.getUsersWithTeamInfo();

      expect(result).toEqual(usersWithTeams);
      expect(mockDb.select).toHaveBeenCalledWith([
        'users.*',
        'teams.team_name',
        'teams.email as team_email',
        'teams.manager_email',
      ]);
      expect(mockDb.leftJoin).toHaveBeenCalledWith('teams', 'users.team_id', 'teams.team_id');
    });
  });

  describe('updateLastLogin', () => {
    it('should update user last login timestamp', async () => {
      mockDb.where.mockResolvedValue(1);

      await userRepository.updateLastLogin('user-123');

      expect(mockDb.update).toHaveBeenCalledWith({
        last_login_at: expect.any(Date),
        updated_at: expect.any(Date),
      });
      expect(mockDb.where).toHaveBeenCalledWith('user_id', 'user-123');
    });
  });

  describe('getUserStats', () => {
    it('should get user statistics', async () => {
      const mockStats = [
        { role: 'user', count: '10' },
        { role: 'admin', count: '2' },
        { role: 'manager', count: '3' },
      ];

      mockDb.orderBy.mockResolvedValue(mockStats);

      const result = await userRepository.getUserStats();

      expect(result).toEqual({
        totalUsers: 15,
        byRole: {
          user: 10,
          admin: 2,
          manager: 3,
        },
      });
      expect(mockDb.select).toHaveBeenCalledWith(['role', expect.any(Object)]);
    });
  });

  describe('isEmailTaken', () => {
    it('should return true if email is taken', async () => {
      mockDb.first.mockResolvedValue({ count: '1' });

      const result = await userRepository.isEmailTaken('test@powergrid.com');

      expect(result).toBe(true);
      expect(mockDb.where).toHaveBeenCalledWith('email', 'test@powergrid.com');
    });

    it('should return false if email is available', async () => {
      mockDb.first.mockResolvedValue({ count: '0' });

      const result = await userRepository.isEmailTaken('available@powergrid.com');

      expect(result).toBe(false);
    });

    it('should exclude current user when checking', async () => {
      mockDb.first.mockResolvedValue({ count: '0' });

      const result = await userRepository.isEmailTaken('test@powergrid.com', 'user-123');

      expect(result).toBe(false);
      expect(mockDb.where).toHaveBeenCalledWith('email', 'test@powergrid.com');
      expect(mockDb.where).toHaveBeenCalledWith('user_id', '!=', 'user-123');
    });
  });
});