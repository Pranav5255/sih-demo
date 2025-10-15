import { EmailTemplateService } from '../EmailTemplateService';
import { EmailTemplateVariables } from '../../types/email';

describe('EmailTemplateService', () => {
  let emailTemplateService: EmailTemplateService;

  beforeEach(() => {
    emailTemplateService = new EmailTemplateService();
  });

  describe('getTemplate', () => {
    it('should return a template by ID', () => {
      const template = emailTemplateService.getTemplate('ticket_created');
      
      expect(template).toBeDefined();
      expect(template?.templateId).toBe('ticket_created');
      expect(template?.name).toBe('Ticket Created Notification');
      expect(template?.notificationType).toBe('ticket_created');
    });

    it('should return undefined for non-existent template', () => {
      const template = emailTemplateService.getTemplate('non_existent');
      
      expect(template).toBeUndefined();
    });
  });

  describe('getAllTemplates', () => {
    it('should return all available templates', () => {
      const templates = emailTemplateService.getAllTemplates();
      
      expect(templates).toHaveLength(6);
      expect(templates.map(t => t.templateId)).toContain('ticket_created');
      expect(templates.map(t => t.templateId)).toContain('ticket_updated');
      expect(templates.map(t => t.templateId)).toContain('ticket_assigned');
      expect(templates.map(t => t.templateId)).toContain('ticket_resolved');
      expect(templates.map(t => t.templateId)).toContain('ticket_closed');
      expect(templates.map(t => t.templateId)).toContain('high_priority_alert');
    });
  });

  describe('renderTemplate', () => {
    it('should render ticket_created template with variables', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-123',
        ticketSubject: 'Test Issue',
        ticketDescription: 'This is a test issue',
        ticketPriority: 'high',
        ticketCategory: 'Software Support',
        userEmail: 'user@powergrid.com',
        createdAt: '2024-01-15 10:30:00',
        supportUrl: 'https://support.powergrid.com',
        companyName: 'POWERGRID'
      };

      const rendered = emailTemplateService.renderTemplate('ticket_created', variables);
      
      expect(rendered).toBeDefined();
      expect(rendered?.subject).toContain('TICKET-123');
      expect(rendered?.subject).toContain('Test Issue');
      expect(rendered?.textBody).toContain('TICKET-123');
      expect(rendered?.textBody).toContain('Test Issue');
      expect(rendered?.textBody).toContain('high');
      expect(rendered?.textBody).toContain('Software Support');
      expect(rendered?.htmlBody).toContain('TICKET-123');
      expect(rendered?.htmlBody).toContain('Test Issue');
    });

    it('should render ticket_updated template with variables', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-456',
        ticketSubject: 'Updated Issue',
        oldStatus: 'open',
        newStatus: 'assigned',
        updateNotes: 'Assigned to support team',
        updatedAt: '2024-01-15 11:00:00',
        supportUrl: 'https://support.powergrid.com',
        companyName: 'POWERGRID'
      };

      const rendered = emailTemplateService.renderTemplate('ticket_updated', variables);
      
      expect(rendered).toBeDefined();
      expect(rendered?.subject).toContain('TICKET-456');
      expect(rendered?.textBody).toContain('open → assigned');
      expect(rendered?.textBody).toContain('Assigned to support team');
      expect(rendered?.htmlBody).toContain('open');
      expect(rendered?.htmlBody).toContain('assigned');
    });

    it('should return null for non-existent template', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-123'
      };

      const rendered = emailTemplateService.renderTemplate('non_existent', variables);
      
      expect(rendered).toBeNull();
    });
  });

  describe('validateTemplateVariables', () => {
    it('should validate required variables for ticket_created template', () => {
      const completeVariables: EmailTemplateVariables = {
        ticketId: 'TICKET-123',
        ticketSubject: 'Test Issue',
        ticketDescription: 'Description',
        ticketPriority: 'high',
        ticketCategory: 'Software',
        userEmail: 'user@test.com',
        createdAt: '2024-01-15',
        supportUrl: 'https://support.test.com',
        companyName: 'TEST'
      };

      const validation = emailTemplateService.validateTemplateVariables('ticket_created', completeVariables);
      
      expect(validation.valid).toBe(true);
      expect(validation.missingVariables).toHaveLength(0);
    });

    it('should identify missing variables', () => {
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
    });

    it('should return invalid for non-existent template', () => {
      const variables: EmailTemplateVariables = {
        ticketId: 'TICKET-123'
      };

      const validation = emailTemplateService.validateTemplateVariables('non_existent', variables);
      
      expect(validation.valid).toBe(false);
      expect(validation.missingVariables).toHaveLength(0);
    });
  });
});