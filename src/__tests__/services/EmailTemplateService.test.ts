import { EmailTemplateService } from '../../services/EmailTemplateService';

describe('EmailTemplateService', () => {
  let emailTemplateService: EmailTemplateService;

  beforeEach(() => {
    emailTemplateService = new EmailTemplateService();
  });

  describe('getTemplate', () => {
    it('should return ticket_created template', async () => {
      const template = await emailTemplateService.getTemplate('ticket_created');

      expect(template).toBeDefined();
      expect(template.subject).toContain('Ticket Created');
      expect(template.html).toContain('{{ticketId}}');
      expect(template.text).toContain('{{ticketId}}');
    });

    it('should return ticket_updated template', async () => {
      const template = await emailTemplateService.getTemplate('ticket_updated');

      expect(template).toBeDefined();
      expect(template.subject).toContain('Ticket Updated');
      expect(template.html).toContain('{{ticketId}}');
    });

    it('should return ticket_assigned template', async () => {
      const template = await emailTemplateService.getTemplate('ticket_assigned');

      expect(template).toBeDefined();
      expect(template.subject).toContain('Ticket Assigned');
      expect(template.html).toContain('{{assignedTeam}}');
    });

    it('should return ticket_resolved template', async () => {
      const template = await emailTemplateService.getTemplate('ticket_resolved');

      expect(template).toBeDefined();
      expect(template.subject).toContain('Ticket Resolved');
      expect(template.html).toContain('{{resolution}}');
    });

    it('should return ticket_closed template', async () => {
      const template = await emailTemplateService.getTemplate('ticket_closed');

      expect(template).toBeDefined();
      expect(template.subject).toContain('Ticket Closed');
      expect(template.html).toContain('{{ticketId}}');
    });

    it('should return high_priority_alert template', async () => {
      const template = await emailTemplateService.getTemplate('high_priority_alert');

      expect(template).toBeDefined();
      expect(template.subject).toContain('High Priority');
      expect(template.html).toContain('{{priority}}');
    });

    it('should throw error for unknown template', async () => {
      await expect(emailTemplateService.getTemplate('unknown_template' as any))
        .rejects.toThrow('Template not found');
    });
  });

  describe('renderTemplate', () => {
    const mockVariables = {
      ticketId: 'TICKET-123',
      ticketSubject: 'Test Ticket',
      ticketDescription: 'Test description',
      ticketStatus: 'open',
      ticketPriority: 'medium',
      ticketCategory: 'Software Support',
      assignedTeam: 'Application Team',
      userEmail: 'user@powergrid.com',
      userName: 'John Doe',
      createdAt: '2023-01-01T10:00:00Z',
      updatedAt: '2023-01-01T11:00:00Z',
      supportUrl: 'https://support.powergrid.com',
      companyName: 'POWERGRID',
      supportEmail: 'support@powergrid.com',
      supportPhone: '+1-800-SUPPORT',
      oldStatus: 'open',
      newStatus: 'assigned',
      updateNotes: 'Assigned to team',
      resolution: 'Issue resolved by restarting service',
      closedAt: '2023-01-01T12:00:00Z',
    };

    it('should render ticket_created template with variables', async () => {
      const result = await emailTemplateService.renderTemplate('ticket_created', mockVariables);

      expect(result.subject).toContain('TICKET-123');
      expect(result.html).toContain('TICKET-123');
      expect(result.html).toContain('Test Ticket');
      expect(result.html).toContain('John Doe');
      expect(result.text).toContain('TICKET-123');
    });

    it('should render ticket_updated template with variables', async () => {
      const result = await emailTemplateService.renderTemplate('ticket_updated', mockVariables);

      expect(result.subject).toContain('TICKET-123');
      expect(result.html).toContain('open');
      expect(result.html).toContain('assigned');
      expect(result.html).toContain('Assigned to team');
    });

    it('should render ticket_assigned template with variables', async () => {
      const result = await emailTemplateService.renderTemplate('ticket_assigned', mockVariables);

      expect(result.subject).toContain('TICKET-123');
      expect(result.html).toContain('Application Team');
      expect(result.html).toContain('medium');
    });

    it('should render ticket_resolved template with variables', async () => {
      const result = await emailTemplateService.renderTemplate('ticket_resolved', mockVariables);

      expect(result.subject).toContain('TICKET-123');
      expect(result.html).toContain('Issue resolved by restarting service');
      expect(result.html).toContain('Test Ticket');
    });

    it('should render high_priority_alert template with variables', async () => {
      const result = await emailTemplateService.renderTemplate('high_priority_alert', mockVariables);

      expect(result.subject).toContain('High Priority');
      expect(result.html).toContain('medium');
      expect(result.html).toContain('TICKET-123');
    });

    it('should handle missing variables gracefully', async () => {
      const incompleteVariables = {
        ticketId: 'TICKET-123',
        ticketSubject: 'Test Ticket',
      };

      const result = await emailTemplateService.renderTemplate('ticket_created', incompleteVariables as any);

      expect(result.subject).toContain('TICKET-123');
      expect(result.html).toContain('TICKET-123');
      // Should not throw error for missing variables
    });
  });

  describe('getAllTemplates', () => {
    it('should return all available templates', async () => {
      const templates = await emailTemplateService.getAllTemplates();

      expect(templates).toHaveProperty('ticket_created');
      expect(templates).toHaveProperty('ticket_updated');
      expect(templates).toHaveProperty('ticket_assigned');
      expect(templates).toHaveProperty('ticket_resolved');
      expect(templates).toHaveProperty('ticket_closed');
      expect(templates).toHaveProperty('high_priority_alert');

      // Verify each template has required properties
      Object.values(templates).forEach(template => {
        expect(template).toHaveProperty('subject');
        expect(template).toHaveProperty('html');
        expect(template).toHaveProperty('text');
      });
    });
  });

  describe('validateTemplate', () => {
    it('should validate template with all required fields', () => {
      const validTemplate = {
        subject: 'Test Subject {{ticketId}}',
        html: '<p>Test HTML {{ticketId}}</p>',
        text: 'Test Text {{ticketId}}',
      };

      expect(() => (emailTemplateService as any).validateTemplate(validTemplate))
        .not.toThrow();
    });

    it('should throw error for template missing subject', () => {
      const invalidTemplate = {
        html: '<p>Test HTML</p>',
        text: 'Test Text',
      };

      expect(() => (emailTemplateService as any).validateTemplate(invalidTemplate))
        .toThrow('Template must have subject, html, and text properties');
    });

    it('should throw error for template missing html', () => {
      const invalidTemplate = {
        subject: 'Test Subject',
        text: 'Test Text',
      };

      expect(() => (emailTemplateService as any).validateTemplate(invalidTemplate))
        .toThrow('Template must have subject, html, and text properties');
    });
  });

  describe('replaceVariables', () => {
    it('should replace all variables in template', () => {
      const template = 'Hello {{userName}}, your ticket {{ticketId}} is {{status}}';
      const variables = {
        userName: 'John Doe',
        ticketId: 'TICKET-123',
        status: 'resolved',
      };

      const result = (emailTemplateService as any).replaceVariables(template, variables);

      expect(result).toBe('Hello John Doe, your ticket TICKET-123 is resolved');
    });

    it('should handle missing variables by leaving placeholders', () => {
      const template = 'Hello {{userName}}, your ticket {{ticketId}} is {{status}}';
      const variables = {
        userName: 'John Doe',
        ticketId: 'TICKET-123',
      };

      const result = (emailTemplateService as any).replaceVariables(template, variables);

      expect(result).toBe('Hello John Doe, your ticket TICKET-123 is {{status}}');
    });

    it('should handle empty variables object', () => {
      const template = 'Hello {{userName}}, your ticket {{ticketId}}';
      const variables = {};

      const result = (emailTemplateService as any).replaceVariables(template, variables);

      expect(result).toBe('Hello {{userName}}, your ticket {{ticketId}}');
    });
  });
});