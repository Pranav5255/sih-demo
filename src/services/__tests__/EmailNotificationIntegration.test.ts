import { EmailTemplateService } from '../EmailTemplateService';
import { EmailTemplateVariables } from '../../types/email';

// Mock nodemailer
jest.mock('nodemailer', () => ({
  createTransporter: jest.fn(() => ({
    verify: jest.fn().mockResolvedValue(true),
    sendMail: jest.fn().mockResolvedValue({
      messageId: 'test-message-id-123',
      accepted: ['test@example.com'],
      rejected: []
    }),
    close: jest.fn()
  }))
}));

// Mock the database services
jest.mock('../NotificationPreferenceService', () => ({
  NotificationPreferenceService: jest.fn().mockImplementation(() => ({
    getUsersForNotification: jest.fn().mockResolvedValue([
      {
        userId: 'user123',
        deliveryMethod: 'email',
        emailAddress: 'user@powergrid.com'
      }
    ])
  }))
}));

jest.mock('../NotificationDeliveryService', () => ({
  NotificationDeliveryService: jest.fn().mockImplementation(() => ({
    createDeliveryLog: jest.fn().mockResolvedValue({
      delivery_id: 'delivery-123',
      ticket_id: 'TICKET-123',
      user_id: 'user123',
      notification_type: 'ticket_created',
      delivery_method: 'email',
      recipient: 'user@powergrid.com',
      status: 'pending',
      created_at: new Date()
    }),
    updateDeliveryLog: jest.fn().mockResolvedValue({
      delivery_id: 'delivery-123',
      status: 'sent',
      external_message_id: 'test-message-id-123',
      sent_at: new Date()
    })
  }))
}));

describe('Email Notification Integration', () => {
  let emailTemplateService: EmailTemplateService;

  beforeEach(() => {
    emailTemplateService = new EmailTemplateService();
    jest.clearAllMocks();
  });

  describe('Email Template Rendering', () => {
    it('should render ticket created notification template correctly', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-123',
        ticketSubject: 'Laptop not starting',
        ticketDescription: 'My laptop won\'t turn on after the latest Windows update',
        ticketPriority: 'high',
        ticketCategory: 'Hardware Issues',
        userEmail: 'john.doe@powergrid.com',
        createdAt: '2024-01-15 14:30:00',
        supportUrl: 'https://support.powergrid.com/tickets',
        companyName: 'POWERGRID'
      };

      const rendered = emailTemplateService.renderTemplate('ticket_created', variables);

      expect(rendered).not.toBeNull();
      expect(rendered?.subject).toBe('Ticket Created: Laptop not starting - #TICKET-123');
      expect(rendered?.textBody).toContain('TICKET-123');
      expect(rendered?.textBody).toContain('Laptop not starting');
      expect(rendered?.textBody).toContain('Hardware Issues');
      expect(rendered?.textBody).toContain('high');
      expect(rendered?.textBody).toContain('My laptop won\'t turn on after the latest Windows update');
      expect(rendered?.htmlBody).toContain('TICKET-123');
      expect(rendered?.htmlBody).toContain('Laptop not starting');
      expect(rendered?.htmlBody).toContain('Hardware Issues');
    });

    it('should render ticket updated notification template correctly', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-456',
        ticketSubject: 'VPN Connection Issues',
        oldStatus: 'open',
        newStatus: 'assigned',
        updateNotes: 'Ticket has been assigned to the Network Team for investigation',
        updatedAt: '2024-01-15 15:45:00',
        supportUrl: 'https://support.powergrid.com/tickets',
        companyName: 'POWERGRID'
      };

      const rendered = emailTemplateService.renderTemplate('ticket_updated', variables);

      expect(rendered).not.toBeNull();
      expect(rendered?.subject).toBe('Ticket Update: VPN Connection Issues - #TICKET-456');
      expect(rendered?.textBody).toContain('open → assigned');
      expect(rendered?.textBody).toContain('Ticket has been assigned to the Network Team');
      expect(rendered?.htmlBody).toContain('<strong>open</strong> → <strong>assigned</strong>');
      expect(rendered?.htmlBody).toContain('Ticket has been assigned to the Network Team');
    });

    it('should render high priority alert template correctly', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-URGENT-001',
        ticketSubject: 'Production Server Down',
        ticketPriority: 'critical',
        ticketCategory: 'Infrastructure',
        userEmail: 'admin@powergrid.com',
        teamName: 'Infrastructure Team',
        createdAt: '2024-01-15 16:00:00',
        supportUrl: 'https://support.powergrid.com/tickets',
        companyName: 'POWERGRID'
      };

      const rendered = emailTemplateService.renderTemplate('high_priority_alert', variables);

      expect(rendered).not.toBeNull();
      expect(rendered?.subject).toBe('🚨 HIGH PRIORITY: Production Server Down - #TICKET-URGENT-001');
      expect(rendered?.textBody).toContain('🚨 HIGH PRIORITY ALERT 🚨');
      expect(rendered?.textBody).toContain('critical');
      expect(rendered?.textBody).toContain('Infrastructure Team');
      expect(rendered?.htmlBody).toContain('HIGH PRIORITY ALERT');
      expect(rendered?.htmlBody).toContain('ACCESS TICKET IMMEDIATELY');
    });
  });

  describe('Template Variable Validation', () => {
    it('should validate all required variables for ticket_created template', () => {
      const completeVariables: EmailTemplateVariables = {
        ticketId: 'TICKET-123',
        ticketSubject: 'Test Issue',
        ticketDescription: 'Test description',
        ticketPriority: 'medium',
        ticketCategory: 'Software Support',
        userEmail: 'user@test.com',
        createdAt: '2024-01-15',
        supportUrl: 'https://support.test.com',
        companyName: 'TEST COMPANY'
      };

      const validation = emailTemplateService.validateTemplateVariables('ticket_created', completeVariables);
      
      expect(validation.valid).toBe(true);
      expect(validation.missingVariables).toHaveLength(0);
    });

    it('should identify missing required variables', () => {
      const incompleteVariables: EmailTemplateVariables = {
        ticketId: 'TICKET-123',
        ticketSubject: 'Test Issue'
        // Missing other required variables
      };

      const validation = emailTemplateService.validateTemplateVariables('ticket_created', incompleteVariables);
      
      expect(validation.valid).toBe(false);
      expect(validation.missingVariables.length).toBeGreaterThan(0);
      expect(validation.missingVariables).toContain('ticketDescription');
      expect(validation.missingVariables).toContain('ticketPriority');
      expect(validation.missingVariables).toContain('ticketCategory');
    });
  });

  describe('Email Template Coverage', () => {
    it('should have templates for all notification types', () => {
      const templates = emailTemplateService.getAllTemplates();
      const templateIds = templates.map(t => t.templateId);

      expect(templateIds).toContain('ticket_created');
      expect(templateIds).toContain('ticket_updated');
      expect(templateIds).toContain('ticket_assigned');
      expect(templateIds).toContain('ticket_resolved');
      expect(templateIds).toContain('ticket_closed');
      expect(templateIds).toContain('high_priority_alert');
    });

    it('should have proper template structure for all templates', () => {
      const templates = emailTemplateService.getAllTemplates();

      templates.forEach(template => {
        expect(template.templateId).toBeDefined();
        expect(template.name).toBeDefined();
        expect(template.subject).toBeDefined();
        expect(template.textBody).toBeDefined();
        expect(template.htmlBody).toBeDefined();
        expect(template.variables).toBeDefined();
        expect(template.notificationType).toBeDefined();
        expect(Array.isArray(template.variables)).toBe(true);
        expect(template.variables.length).toBeGreaterThan(0);
      });
    });
  });
});