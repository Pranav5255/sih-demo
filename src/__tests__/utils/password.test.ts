import { PasswordUtils } from '../../utils/password';

describe('PasswordUtils', () => {
  describe('hashPassword', () => {
    it('should hash a password', async () => {
      const password = 'TestPassword123!';
      const hash = await PasswordUtils.hashPassword(password);
      
      expect(hash).toBeDefined();
      expect(typeof hash).toBe('string');
      expect(hash).not.toBe(password);
      expect(hash.length).toBeGreaterThan(50); // bcrypt hashes are typically 60 chars
    });

    it('should generate different hashes for the same password', async () => {
      const password = 'TestPassword123!';
      const hash1 = await PasswordUtils.hashPassword(password);
      const hash2 = await PasswordUtils.hashPassword(password);
      
      expect(hash1).not.toBe(hash2); // Due to salt
    });
  });

  describe('verifyPassword', () => {
    it('should verify correct password', async () => {
      const password = 'TestPassword123!';
      const hash = await PasswordUtils.hashPassword(password);
      
      const isValid = await PasswordUtils.verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });

    it('should reject incorrect password', async () => {
      const password = 'TestPassword123!';
      const wrongPassword = 'WrongPassword123!';
      const hash = await PasswordUtils.hashPassword(password);
      
      const isValid = await PasswordUtils.verifyPassword(wrongPassword, hash);
      expect(isValid).toBe(false);
    });

    it('should handle invalid hash gracefully', async () => {
      const password = 'TestPassword123!';
      const invalidHash = 'invalid-hash';
      
      const isValid = await PasswordUtils.verifyPassword(password, invalidHash);
      expect(isValid).toBe(false);
    });
  });

  describe('validatePasswordStrength', () => {
    it('should accept strong password', () => {
      const strongPassword = 'StrongP@ss4$';
      const result = PasswordUtils.validatePasswordStrength(strongPassword);
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject password that is too short', () => {
      const shortPassword = 'Short1!';
      const result = PasswordUtils.validatePasswordStrength(shortPassword);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must be at least 8 characters long');
    });

    it('should reject password that is too long', () => {
      const longPassword = 'A'.repeat(130) + '1!';
      const result = PasswordUtils.validatePasswordStrength(longPassword);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must be less than 128 characters long');
    });

    it('should reject password without lowercase letter', () => {
      const password = 'PASSWORD123!';
      const result = PasswordUtils.validatePasswordStrength(password);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one lowercase letter');
    });

    it('should reject password without uppercase letter', () => {
      const password = 'password123!';
      const result = PasswordUtils.validatePasswordStrength(password);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one uppercase letter');
    });

    it('should reject password without number', () => {
      const password = 'Password!';
      const result = PasswordUtils.validatePasswordStrength(password);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one number');
    });

    it('should reject password without special character', () => {
      const password = 'Password123';
      const result = PasswordUtils.validatePasswordStrength(password);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one special character');
    });

    it('should reject common passwords', () => {
      const commonPasswords = [
        'password123!',
        'Password123',
        '123456789!',
        'qwerty123!',
        'admin123!',
        'powergrid123!',
      ];

      commonPasswords.forEach(password => {
        const result = PasswordUtils.validatePasswordStrength(password);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(error => 
          error.includes('common patterns') || 
          error.includes('sequential characters')
        )).toBe(true);
      });
    });

    it('should reject passwords with too many repeated characters', () => {
      const password = 'Passsssword123!';
      const result = PasswordUtils.validatePasswordStrength(password);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password should not contain too many repeated characters');
    });
  });

  describe('generateSecurePassword', () => {
    it('should generate a secure password', () => {
      const password = PasswordUtils.generateSecurePassword();
      
      expect(password).toBeDefined();
      expect(typeof password).toBe('string');
      expect(password.length).toBe(12);
      
      // Validate the generated password meets our criteria
      const validation = PasswordUtils.validatePasswordStrength(password);
      expect(validation.isValid).toBe(true);
    });

    it('should generate passwords of specified length', () => {
      const password = PasswordUtils.generateSecurePassword(16);
      expect(password.length).toBe(16);
    });

    it('should generate different passwords each time', () => {
      const password1 = PasswordUtils.generateSecurePassword();
      const password2 = PasswordUtils.generateSecurePassword();
      
      expect(password1).not.toBe(password2);
    });

    it('should generate passwords that pass validation', () => {
      for (let i = 0; i < 10; i++) {
        const password = PasswordUtils.generateSecurePassword();
        const validation = PasswordUtils.validatePasswordStrength(password);
        expect(validation.isValid).toBe(true);
      }
    });
  });
});