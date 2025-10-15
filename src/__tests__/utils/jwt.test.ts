import { JWTUtils } from '../../utils/jwt';
import { JWTPayload, RefreshTokenPayload, UserRole } from '../../types/auth';

describe('JWTUtils', () => {
  const mockPayload: JWTPayload = {
    user_id: 'test-user-id',
    email: 'test@powergrid.com',
    role: UserRole.EMPLOYEE,
    team_id: 'test-team',
  };

  const mockRefreshPayload: RefreshTokenPayload = {
    user_id: 'test-user-id',
    token_version: 1,
  };

  describe('generateAccessToken', () => {
    it('should generate a valid access token', () => {
      const token = JWTUtils.generateAccessToken(mockPayload);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate a valid refresh token', () => {
      const token = JWTUtils.generateRefreshToken(mockRefreshPayload);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify and decode a valid access token', () => {
      const token = JWTUtils.generateAccessToken(mockPayload);
      const decoded = JWTUtils.verifyAccessToken(token);
      
      expect(decoded.user_id).toBe(mockPayload.user_id);
      expect(decoded.email).toBe(mockPayload.email);
      expect(decoded.role).toBe(mockPayload.role);
      expect(decoded.team_id).toBe(mockPayload.team_id);
    });

    it('should throw error for invalid token', () => {
      expect(() => {
        JWTUtils.verifyAccessToken('invalid-token');
      }).toThrow();
    });

    it('should throw error for malformed token', () => {
      expect(() => {
        JWTUtils.verifyAccessToken('not.a.jwt');
      }).toThrow();
    });
  });

  describe('verifyRefreshToken', () => {
    it('should verify and decode a valid refresh token', () => {
      const token = JWTUtils.generateRefreshToken(mockRefreshPayload);
      const decoded = JWTUtils.verifyRefreshToken(token);
      
      expect(decoded.user_id).toBe(mockRefreshPayload.user_id);
      expect(decoded.token_version).toBe(mockRefreshPayload.token_version);
    });

    it('should throw error for invalid refresh token', () => {
      expect(() => {
        JWTUtils.verifyRefreshToken('invalid-token');
      }).toThrow();
    });
  });

  describe('extractTokenFromHeader', () => {
    it('should extract token from valid Bearer header', () => {
      const token = 'test-token';
      const header = `Bearer ${token}`;
      const extracted = JWTUtils.extractTokenFromHeader(header);
      
      expect(extracted).toBe(token);
    });

    it('should return null for invalid header format', () => {
      expect(JWTUtils.extractTokenFromHeader('Invalid header')).toBeNull();
      expect(JWTUtils.extractTokenFromHeader('Bearer')).toBeNull();
      expect(JWTUtils.extractTokenFromHeader('Basic token')).toBeNull();
    });

    it('should return null for undefined header', () => {
      expect(JWTUtils.extractTokenFromHeader(undefined)).toBeNull();
    });
  });

  describe('generateSecureToken', () => {
    it('should generate a secure random token', () => {
      const token = JWTUtils.generateSecureToken();
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.length).toBe(64); // 32 bytes = 64 hex chars
    });

    it('should generate tokens of specified length', () => {
      const token = JWTUtils.generateSecureToken(16);
      expect(token.length).toBe(32); // 16 bytes = 32 hex chars
    });

    it('should generate different tokens each time', () => {
      const token1 = JWTUtils.generateSecureToken();
      const token2 = JWTUtils.generateSecureToken();
      expect(token1).not.toBe(token2);
    });
  });

  describe('hashToken', () => {
    it('should hash a token consistently', () => {
      const token = 'test-token';
      const hash1 = JWTUtils.hashToken(token);
      const hash2 = JWTUtils.hashToken(token);
      
      expect(hash1).toBe(hash2);
      expect(hash1).toBeDefined();
      expect(typeof hash1).toBe('string');
    });

    it('should produce different hashes for different tokens', () => {
      const hash1 = JWTUtils.hashToken('token1');
      const hash2 = JWTUtils.hashToken('token2');
      
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('verifyHashedToken', () => {
    it('should verify a token against its hash', () => {
      const token = 'test-token';
      const hash = JWTUtils.hashToken(token);
      
      expect(JWTUtils.verifyHashedToken(token, hash)).toBe(true);
    });

    it('should reject incorrect token', () => {
      const token = 'test-token';
      const hash = JWTUtils.hashToken(token);
      
      expect(JWTUtils.verifyHashedToken('wrong-token', hash)).toBe(false);
    });
  });

  describe('isTokenExpired', () => {
    it('should detect expired tokens', async () => {
      // Create a token with very short expiry
      const originalExpiresIn = (JWTUtils as any).ACCESS_TOKEN_EXPIRES_IN;
      (JWTUtils as any).ACCESS_TOKEN_EXPIRES_IN = '1ms';
      
      const token = JWTUtils.generateAccessToken(mockPayload);
      
      // Wait for token to expire
      await new Promise(resolve => setTimeout(resolve, 10));
      
      expect(JWTUtils.isTokenExpired(token)).toBe(true);
      
      // Restore original expiry
      (JWTUtils as any).ACCESS_TOKEN_EXPIRES_IN = originalExpiresIn;
    });

    it('should detect valid tokens', () => {
      const token = JWTUtils.generateAccessToken(mockPayload);
      expect(JWTUtils.isTokenExpired(token)).toBe(false);
    });

    it('should return true for invalid tokens', () => {
      expect(JWTUtils.isTokenExpired('invalid-token')).toBe(true);
    });
  });
});