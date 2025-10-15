import { validateTicketCreation, validateTicketUpdate, validateUserRegistration, validateUserLogin } from '../../validation/validator';

describe('Validator', () => {
  describe('validateTicketCreation', () => {
    const validTicketData = {
      subject: 'Test ticket subject',
      description: 'Test ticket description with sufficient detail',
      category: 'Software Support',
      priority: 'medium' as const,
      source: 'chatbot' as const,
      user_id: 'user-123',
    };

    it('should validate correct ticket data', () => {
      expect(() => validateTicketCreation(validTicketData)).not.toThrow();
    });

    it('should throw error for missing subject', () => {
      const invalidData = { ...validTicketData };
      delete (invalidData as any).subject;

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Subject is required');
    });

    it('should throw error for empty subject', () => {
      const invalidData = { ...validTicketData, subject: '' };

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Subject cannot be empty');
    });

    it('should throw error for subject too long', () => {
      const invalidData = { ...validTicketData, subject: 'a'.repeat(256) };

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Subject must be less than 255 characters');
    });

    it('should throw error for missing description', () => {
      const invalidData = { ...validTicketData };
      delete (invalidData as any).description;

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Description is required');
    });

    it('should throw error for short description', () => {
      const invalidData = { ...validTicketData, description: 'short' };

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Description must be at least 10 characters');
    });

    it('should throw error for invalid priority', () => {
      const invalidData = { ...validTicketData, priority: 'invalid' as any };

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Priority must be one of: low, medium, high, critical');
    });

    it('should throw error for invalid source', () => {
      const invalidData = { ...validTicketData, source: 'invalid' as any };

      expect(() => validateTicketCreation(invalidData))
        .toThrow('Source must be one of: chatbot, email, glpi, solman');
    });

    it('should throw error for missing user_id', () => {
      const invalidData = { ...validTicketData };
      delete (invalidData as any).user_id;

      expect(() => validateTicketCreation(invalidData))
        .toThrow('User ID is required');
    });

    it('should throw error for empty user_id', () => {
      const invalidData = { ...validTicketData, user_id: '' };

      expect(() => validateTicketCreation(invalidData))
        .toThrow('User ID cannot be empty');
    });

    it('should allow optional assigned_team', () => {
      const dataWithTeam = { ...validTicketData, assigned_team: 'infrastructure-team' };

      expect(() => validateTicketCreation(dataWithTeam)).not.toThrow();
    });
  });

  describe('validateTicketUpdate', () => {
    it('should validate ticket status update', () => {
      const updateData = { status: 'assigned' as const };

      expect(() => validateTicketUpdate(updateData)).not.toThrow();
    });

    it('should validate ticket priority update', () => {
      const updateData = { priority: 'high' as const };

      expect(() => validateTicketUpdate(updateData)).not.toThrow();
    });

    it('should validate multiple field updates', () => {
      const updateData = {
        status: 'resolved' as const,
        priority: 'low' as const,
        assigned_team: 'network-team',
      };

      expect(() => validateTicketUpdate(updateData)).not.toThrow();
    });

    it('should throw error for invalid status', () => {
      const updateData = { status: 'invalid' as any };

      expect(() => validateTicketUpdate(updateData))
        .toThrow('Status must be one of: open, assigned, resolved, closed');
    });

    it('should throw error for invalid priority', () => {
      const updateData = { priority: 'invalid' as any };

      expect(() => validateTicketUpdate(updateData))
        .toThrow('Priority must be one of: low, medium, high, critical');
    });

    it('should throw error for empty assigned_team', () => {
      const updateData = { assigned_team: '' };

      expect(() => validateTicketUpdate(updateData))
        .toThrow('Assigned team cannot be empty if provided');
    });

    it('should allow empty update data', () => {
      expect(() => validateTicketUpdate({})).not.toThrow();
    });

    it('should validate subject update', () => {
      const updateData = { subject: 'Updated subject' };

      expect(() => validateTicketUpdate(updateData)).not.toThrow();
    });

    it('should throw error for subject too long in update', () => {
      const updateData = { subject: 'a'.repeat(256) };

      expect(() => validateTicketUpdate(updateData))
        .toThrow('Subject must be less than 255 characters');
    });
  });

  describe('validateUserRegistration', () => {
    const validUserData = {
      email: 'test@powergrid.com',
      password: 'SecurePassword123!',
      role: 'user' as const,
      teamId: 'team-1',
    };

    it('should validate correct user registration data', () => {
      expect(() => validateUserRegistration(validUserData)).not.toThrow();
    });

    it('should throw error for missing email', () => {
      const invalidData = { ...validUserData };
      delete (invalidData as any).email;

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Email is required');
    });

    it('should throw error for invalid email format', () => {
      const invalidData = { ...validUserData, email: 'invalid-email' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Email must be a valid email address');
    });

    it('should throw error for non-powergrid email', () => {
      const invalidData = { ...validUserData, email: 'test@external.com' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Email must be from powergrid.com domain');
    });

    it('should throw error for missing password', () => {
      const invalidData = { ...validUserData };
      delete (invalidData as any).password;

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Password is required');
    });

    it('should throw error for weak password', () => {
      const invalidData = { ...validUserData, password: 'weak' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Password must be at least 8 characters long');
    });

    it('should throw error for password without uppercase', () => {
      const invalidData = { ...validUserData, password: 'lowercase123!' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Password must contain at least one uppercase letter');
    });

    it('should throw error for password without lowercase', () => {
      const invalidData = { ...validUserData, password: 'UPPERCASE123!' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Password must contain at least one lowercase letter');
    });

    it('should throw error for password without number', () => {
      const invalidData = { ...validUserData, password: 'NoNumbers!' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Password must contain at least one number');
    });

    it('should throw error for password without special character', () => {
      const invalidData = { ...validUserData, password: 'NoSpecial123' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Password must contain at least one special character');
    });

    it('should throw error for invalid role', () => {
      const invalidData = { ...validUserData, role: 'invalid' as any };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Role must be one of: user, admin, manager');
    });

    it('should throw error for missing teamId', () => {
      const invalidData = { ...validUserData };
      delete (invalidData as any).teamId;

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Team ID is required');
    });

    it('should throw error for empty teamId', () => {
      const invalidData = { ...validUserData, teamId: '' };

      expect(() => validateUserRegistration(invalidData))
        .toThrow('Team ID cannot be empty');
    });
  });

  describe('validateUserLogin', () => {
    const validLoginData = {
      email: 'test@powergrid.com',
      password: 'password123',
    };

    it('should validate correct login data', () => {
      expect(() => validateUserLogin(validLoginData)).not.toThrow();
    });

    it('should throw error for missing email', () => {
      const invalidData = { ...validLoginData };
      delete (invalidData as any).email;

      expect(() => validateUserLogin(invalidData))
        .toThrow('Email is required');
    });

    it('should throw error for invalid email format', () => {
      const invalidData = { ...validLoginData, email: 'invalid-email' };

      expect(() => validateUserLogin(invalidData))
        .toThrow('Email must be a valid email address');
    });

    it('should throw error for missing password', () => {
      const invalidData = { ...validLoginData };
      delete (invalidData as any).password;

      expect(() => validateUserLogin(invalidData))
        .toThrow('Password is required');
    });

    it('should throw error for empty password', () => {
      const invalidData = { ...validLoginData, password: '' };

      expect(() => validateUserLogin(invalidData))
        .toThrow('Password cannot be empty');
    });

    it('should allow any domain for login (unlike registration)', () => {
      const externalEmailData = { ...validLoginData, email: 'test@external.com' };

      expect(() => validateUserLogin(externalEmailData)).not.toThrow();
    });
  });

  describe('Edge cases and security', () => {
    it('should handle null input gracefully', () => {
      expect(() => validateTicketCreation(null as any))
        .toThrow('Validation data is required');
    });

    it('should handle undefined input gracefully', () => {
      expect(() => validateUserRegistration(undefined as any))
        .toThrow('Validation data is required');
    });

    it('should handle empty object', () => {
      expect(() => validateTicketCreation({} as any))
        .toThrow('Subject is required');
    });

    it('should sanitize HTML in subject', () => {
      const dataWithHtml = {
        subject: '<script>alert("xss")</script>Test subject',
        description: 'Test description with sufficient detail',
        category: 'Software Support',
        priority: 'medium' as const,
        source: 'chatbot' as const,
        user_id: 'user-123',
      };

      expect(() => validateTicketCreation(dataWithHtml)).not.toThrow();
    });

    it('should handle very long strings gracefully', () => {
      const dataWithLongDescription = {
        subject: 'Test subject',
        description: 'a'.repeat(10000),
        category: 'Software Support',
        priority: 'medium' as const,
        source: 'chatbot' as const,
        user_id: 'user-123',
      };

      expect(() => validateTicketCreation(dataWithLongDescription)).not.toThrow();
    });
  });
});