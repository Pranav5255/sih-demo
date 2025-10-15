import { EmailMessage } from '../../types/email';
import { EmailIntegrationService } from '../EmailIntegrationService';
import { EmailConnector } from '../EmailConnector';
import { TicketService } from '../TicketService';
import { AIService } from '../AIService';
import { NotificationService } from '../NotificationService';

// This is an integration test that demonstrates the complete email-to-ticket flow
// It uses mocked services but shows how all components work together

jest.mock('../EmailConnector');
jest.mock('../TicketService');
jest.mock('../AIService');
jest.mock('../NotificationService');
jest.mock('../../config/email');

const MockedEmailConnector = EmailConnector as jest.MockedClass<typeof EmailConnector>;
const MockedTicketService = TicketService as jest.MockedClass<typeof TicketService>;
const MockedAIService = AIService as jest.MockedClass<typeof AIService>;
const MockedNotificationService = NotificationService as jest.MockedClass<typeof NotificationService>;

// Mock the email config
const mockGetEmailConnector = require('../../config/email').getEmailConnector as jest.MockedFunction<any>;

describe('Email-to-Ticket Integration Flow', () => {
  let emailIntegrationService: EmailIntegrationService;
  let mockEmailConnector: jest.Mocked<EmailConnector>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup email connector mock
    mockEmailConnector = new MockedEmailConnector({} as any) as jest.Mocked<EmailConnector>;
    mockEmailConnector.isConnectedToServer.mockReturnValue(true);
    mockEmailConnector.isCurrentlyMonitoring.mockReturnValue(true);
    mockEmailConnector.connect.mockResolvedValue();
    mockEmailConnector.startMonitoring.mockResolvedValue();
    mockEmailConnector.disconnect.mockResolvedValue();
    mockEmailConnector.getStats.mockReturnValue({
      totalProcessed: 0,
      successfullyProcessed: 0,
      failed: 0,
      averageProcessingTime: 0
    });
    mockEmailConnector.resetStats.mockImplementation(() => {});

    mockGetEmailConnector.mockResolvedValue(mockEmailConnector);

    // Setup service mocks
    const mockTicketService = new MockedTicketService() as jest.Mocked<TicketService>;
    const mockAIService = new MockedAIService() as jest.Mocked<AIService>;
    const mockNotificationService = new MockedNotificationService() as jest.Mocked<NotificationService>;

    // Mock AI service responses
    mockAIService.classifyIntent.mockResolvedValue({
      intent: 'password_reset',
      confidence: 0.9,
      category: 'Access Management',
      canSelfResolve: false
    });

    mockAIService.extractEntities.mockResolvedValue({
      entities: [
        { type: 'email_sender', value: 'john.doe@powergrid.com', confidence: 1.0 }
      ],
      assetIds: [],
      errorCodes: []
    });

    // Mock ticket service response
    mockTicketService.createTicket.mockResolvedValue({
      ticket_id: 'ticket-12345',
      source: 'email',
      user_id: 'john.doe@powergrid.com',
      subject: 'Password Reset Request',
      description: 'Email from: john.doe@powergrid.com\nReceived at: 2024-01-15T10:00:00.000Z\n\nOriginal Message:\nI forgot my password and need help resetting it.',
      status: 'open',
      priority: 'high',
      category: 'Access Management',
      assigned_team: 'IT Security',
      created_at: new Date('2024-01-15T10:00:00Z'),
      updated_at: new Date('2024-01-15T10:00:00Z')
    });

    // Mock notification service response
    mockNotificationService.sendEmail.mockResolvedValue({
      success: true,
      messageId: 'notification-123',
      recipient: 'john.doe@powergrid.com',
      timestamp: new Date()
    });

    emailIntegrationService = new EmailIntegrationService();
  });

  afterEach(async () => {
    if (emailIntegrationService.isRunning()) {
      await emailIntegrationService.stop();
    }
    await emailIntegrationService.cleanup();
  });

  describe('Complete Email-to-Ticket Flow', () => {
    it('should process email end-to-end successfully', async () => {
      // Sample email message
      const sampleEmail: EmailMessage = {
        messageId: 'email-msg-001',
        from: 'john.doe@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Password Reset Request',
        body: 'I forgot my password and need help resetting it.',
        attachments: [],
        receivedAt: new Date('2024-01-15T10:00:00Z'),
        headers: {
          'message-id': 'email-msg-001',
          'date': 'Mon, 15 Jan 2024 10:00:00 +0000'
        }
      };

      // Track events
      const events: string[] = [];
      emailIntegrationService.on('initialized', () => events.push('initialized'));
      emailIntegrationService.on('started', () => events.push('started'));
      emailIntegrationService.on('ticketCreated', (data) => {
        events.push('ticketCreated');
        expect(data.ticketId).toBe('ticket-12345');
        expect(data.emailMessage.messageId).toBe('email-msg-001');
      });

      // Start the service
      await emailIntegrationService.start('INBOX');

      // Verify service is running
      expect(emailIntegrationService.isRunning()).toBe(true);
      expect(events).toContain('initialized');
      expect(events).toContain('started');

      // Simulate email received
      mockEmailConnector.emit('emailReceived', sampleEmail);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 50));

      // Verify ticket was created
      expect(events).toContain('ticketCreated');

      // Check statistics
      const stats = emailIntegrationService.getStats();
      expect(stats.processor.totalEmailsReceived).toBe(1);
      expect(stats.processor.totalTicketsCreated).toBe(1);
      expect(stats.processor.totalProcessingErrors).toBe(0);
    });

    it('should handle high-priority urgent emails correctly', async () => {
      const urgentEmail: EmailMessage = {
        messageId: 'urgent-email-001',
        from: 'manager@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'URGENT: Critical system access issue',
        body: 'CRITICAL: All users cannot access the main system. This is affecting production.',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      // Mock AI to classify as critical
      const mockAIService = new MockedAIService() as jest.Mocked<AIService>;
      mockAIService.classifyIntent.mockResolvedValue({
        intent: 'system_outage',
        confidence: 0.95,
        category: 'Access Management',
        canSelfResolve: false
      });

      // Mock ticket creation with critical priority
      const mockTicketService = new MockedTicketService() as jest.Mocked<TicketService>;
      mockTicketService.createTicket.mockResolvedValue({
        ticket_id: 'urgent-ticket-001',
        source: 'email',
        user_id: 'manager@powergrid.com',
        subject: 'URGENT: Critical system access issue',
        description: 'Critical system outage affecting all users',
        status: 'open',
        priority: 'critical',
        category: 'Access Management',
        assigned_team: 'IT Security',
        created_at: new Date(),
        updated_at: new Date()
      });

      let ticketCreatedData: any = null;
      emailIntegrationService.on('ticketCreated', (data) => {
        ticketCreatedData = data;
      });

      await emailIntegrationService.start();

      // Simulate urgent email
      mockEmailConnector.emit('emailReceived', urgentEmail);
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(ticketCreatedData).toBeTruthy();
      expect(ticketCreatedData.ticketId).toBe('urgent-ticket-001');
    });

    it('should skip auto-reply emails', async () => {
      const autoReplyEmail: EmailMessage = {
        messageId: 'auto-reply-001',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Auto-reply: Out of office',
        body: 'This is an automatic reply. I am currently out of office.',
        attachments: [],
        receivedAt: new Date(),
        headers: {
          'auto-submitted': 'auto-replied'
        }
      };

      let ticketCreated = false;
      emailIntegrationService.on('ticketCreated', () => {
        ticketCreated = true;
      });

      await emailIntegrationService.start();

      // Simulate auto-reply email
      mockEmailConnector.emit('emailReceived', autoReplyEmail);
      await new Promise(resolve => setTimeout(resolve, 50));

      // Should not create ticket
      expect(ticketCreated).toBe(false);

      const stats = emailIntegrationService.getStats();
      expect(stats.processor.totalEmailsReceived).toBe(1);
      expect(stats.processor.totalTicketsCreated).toBe(0);
    });

    it('should handle email processing errors gracefully', async () => {
      const problematicEmail: EmailMessage = {
        messageId: 'problem-email-001',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Test email',
        body: 'This email will cause processing error',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      // Mock ticket service to fail
      const mockTicketService = new MockedTicketService() as jest.Mocked<TicketService>;
      mockTicketService.createTicket.mockRejectedValue(new Error('Database connection failed'));

      let processingError: any = null;
      emailIntegrationService.on('processingError', (data) => {
        processingError = data;
      });

      await emailIntegrationService.start();

      // Simulate problematic email
      mockEmailConnector.emit('emailReceived', problematicEmail);
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(processingError).toBeTruthy();
      expect(processingError.error).toContain('Database connection failed');

      const stats = emailIntegrationService.getStats();
      expect(stats.processor.totalProcessingErrors).toBe(1);
    });

    it('should handle service restart correctly', async () => {
      await emailIntegrationService.start();
      expect(emailIntegrationService.isRunning()).toBe(true);

      const events: string[] = [];
      emailIntegrationService.on('stopped', () => events.push('stopped'));
      emailIntegrationService.on('started', () => events.push('started'));
      emailIntegrationService.on('restarted', () => events.push('restarted'));

      await emailIntegrationService.restart();

      expect(events).toContain('stopped');
      expect(events).toContain('started');
      expect(events).toContain('restarted');
      expect(emailIntegrationService.isRunning()).toBe(true);
    });

    it('should provide comprehensive health status', async () => {
      await emailIntegrationService.start();

      const health = await emailIntegrationService.getHealthStatus();

      expect(health).toEqual({
        connector: {
          isConnected: true,
          isMonitoring: true,
          stats: expect.any(Object)
        },
        processor: {
          isRunning: expect.any(Boolean),
          stats: expect.any(Object)
        },
        uptime: expect.any(Number),
        lastHealthCheck: expect.any(Date)
      });

      expect(health.uptime).toBeGreaterThan(0);
    });
  });

  describe('Manual Email Processing', () => {
    it('should allow manual email processing for testing', async () => {
      const testEmail: EmailMessage = {
        messageId: 'manual-test-001',
        from: 'test@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Manual test email',
        body: 'This is a test email processed manually',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      await emailIntegrationService.initialize();

      const result = await emailIntegrationService.processEmailManually(testEmail);

      expect(result.success).toBe(true);
      expect(result.messageId).toBe('manual-test-001');
      expect(result.ticketId).toBe('ticket-12345');
    });
  });
});