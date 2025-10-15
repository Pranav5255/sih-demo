import { EmailProcessor } from '../EmailProcessor';
import { EmailConnector } from '../EmailConnector';
import { EmailToTicketService } from '../EmailToTicketService';
import { EmailMessage } from '../../types/email';

// Mock the dependencies
jest.mock('../EmailConnector');
jest.mock('../EmailToTicketService');

const MockedEmailConnector = EmailConnector as jest.MockedClass<typeof EmailConnector>;
const MockedEmailToTicketService = EmailToTicketService as jest.MockedClass<typeof EmailToTicketService>;

describe('EmailProcessor', () => {
  let emailProcessor: EmailProcessor;
  let mockEmailConnector: jest.Mocked<EmailConnector>;
  let mockEmailToTicketService: jest.Mocked<EmailToTicketService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockEmailConnector = new MockedEmailConnector({} as any) as jest.Mocked<EmailConnector>;
    mockEmailToTicketService = new MockedEmailToTicketService() as jest.Mocked<EmailToTicketService>;
    
    // Setup default mock implementations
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
    
    emailProcessor = new EmailProcessor(mockEmailConnector);
    
    // Replace the private service with mock
    (emailProcessor as any).emailToTicketService = mockEmailToTicketService;
  });

  describe('start', () => {
    it('should start email processing successfully', async () => {
      await emailProcessor.start('INBOX');

      expect(mockEmailConnector.connect).toHaveBeenCalled();
      expect(mockEmailConnector.startMonitoring).toHaveBeenCalledWith('INBOX');
      expect(emailProcessor.isRunning()).toBe(true);
    });

    it('should not connect if already connected', async () => {
      mockEmailConnector.isConnectedToServer.mockReturnValue(true);
      
      await emailProcessor.start();

      expect(mockEmailConnector.connect).not.toHaveBeenCalled();
      expect(mockEmailConnector.startMonitoring).toHaveBeenCalledWith('INBOX');
    });

    it('should handle start failure', async () => {
      mockEmailConnector.startMonitoring.mockRejectedValue(new Error('Connection failed'));

      await expect(emailProcessor.start()).rejects.toThrow('Connection failed');
      expect(emailProcessor.isRunning()).toBe(false);
    });
  });

  describe('stop', () => {
    it('should stop email processing successfully', async () => {
      await emailProcessor.start();
      await emailProcessor.stop();

      expect(mockEmailConnector.disconnect).toHaveBeenCalled();
      expect(emailProcessor.isRunning()).toBe(false);
    });
  });

  describe('email processing', () => {
    const sampleEmail: EmailMessage = {
      messageId: 'test-123',
      from: 'user@powergrid.com',
      to: ['support@powergrid.com'],
      subject: 'Test issue',
      body: 'I have a problem',
      attachments: [],
      receivedAt: new Date(),
      headers: {}
    };

    beforeEach(async () => {
      await emailProcessor.start();
    });

    it('should process new email successfully', async () => {
      mockEmailToTicketService.processEmailToTicket.mockResolvedValue({
        success: true,
        messageId: 'test-123',
        ticketId: 'ticket-456',
        processingTime: 1000
      });

      // Simulate email received event
      mockEmailConnector.emit('emailReceived', sampleEmail);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockEmailToTicketService.processEmailToTicket).toHaveBeenCalledWith(sampleEmail);
      
      const stats = emailProcessor.getStats();
      expect(stats.totalEmailsReceived).toBe(1);
      expect(stats.totalTicketsCreated).toBe(1);
      expect(stats.totalProcessingErrors).toBe(0);
    });

    it('should handle email processing failure', async () => {
      mockEmailToTicketService.processEmailToTicket.mockResolvedValue({
        success: false,
        messageId: 'test-123',
        error: 'Processing failed',
        processingTime: 500
      });

      // Simulate email received event
      mockEmailConnector.emit('emailReceived', sampleEmail);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 10));

      const stats = emailProcessor.getStats();
      expect(stats.totalEmailsReceived).toBe(1);
      expect(stats.totalTicketsCreated).toBe(0);
      expect(stats.totalProcessingErrors).toBe(1);
    });

    it('should skip auto-reply emails', async () => {
      const autoReplyEmail: EmailMessage = {
        ...sampleEmail,
        subject: 'Auto-reply: Out of office',
        body: 'This is an automatic reply'
      };

      // Simulate email received event
      mockEmailConnector.emit('emailReceived', autoReplyEmail);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockEmailToTicketService.processEmailToTicket).not.toHaveBeenCalled();
      
      const stats = emailProcessor.getStats();
      expect(stats.totalEmailsReceived).toBe(1);
      expect(stats.totalTicketsCreated).toBe(0);
    });

    it('should skip emails from system senders', async () => {
      const systemEmail: EmailMessage = {
        ...sampleEmail,
        from: 'noreply@system.com',
        subject: 'System notification'
      };

      // Simulate email received event
      mockEmailConnector.emit('emailReceived', systemEmail);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockEmailToTicketService.processEmailToTicket).not.toHaveBeenCalled();
    });

    it('should skip processing when not running', async () => {
      await emailProcessor.stop();

      // Simulate email received event
      mockEmailConnector.emit('emailReceived', sampleEmail);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockEmailToTicketService.processEmailToTicket).not.toHaveBeenCalled();
    });
  });

  describe('auto-reply detection', () => {
    const testCases = [
      {
        name: 'auto-reply in subject',
        email: {
          messageId: 'test-1',
          from: 'user@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Auto-reply: Out of office',
          body: 'Normal message',
          attachments: [],
          receivedAt: new Date(),
          headers: {}
        },
        shouldSkip: true
      },
      {
        name: 'out of office in body',
        email: {
          messageId: 'test-2',
          from: 'user@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Normal subject',
          body: 'I am currently out of office',
          attachments: [],
          receivedAt: new Date(),
          headers: {}
        },
        shouldSkip: true
      },
      {
        name: 'auto-submitted header',
        email: {
          messageId: 'test-3',
          from: 'user@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Normal subject',
          body: 'Normal message',
          attachments: [],
          receivedAt: new Date(),
          headers: { 'auto-submitted': 'auto-replied' }
        },
        shouldSkip: true
      },
      {
        name: 'noreply sender',
        email: {
          messageId: 'test-4',
          from: 'noreply@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Normal subject',
          body: 'Normal message',
          attachments: [],
          receivedAt: new Date(),
          headers: {}
        },
        shouldSkip: true
      },
      {
        name: 'normal email',
        email: {
          messageId: 'test-5',
          from: 'user@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Help needed',
          body: 'I need assistance with my computer',
          attachments: [],
          receivedAt: new Date(),
          headers: {}
        },
        shouldSkip: false
      }
    ];

    beforeEach(async () => {
      await emailProcessor.start();
    });

    testCases.forEach(testCase => {
      it(`should ${testCase.shouldSkip ? 'skip' : 'process'} ${testCase.name}`, async () => {
        mockEmailToTicketService.processEmailToTicket.mockResolvedValue({
          success: true,
          messageId: testCase.email.messageId,
          ticketId: 'ticket-123',
          processingTime: 1000
        });

        // Simulate email received event
        mockEmailConnector.emit('emailReceived', testCase.email);

        // Wait for async processing
        await new Promise(resolve => setTimeout(resolve, 10));

        if (testCase.shouldSkip) {
          expect(mockEmailToTicketService.processEmailToTicket).not.toHaveBeenCalled();
        } else {
          expect(mockEmailToTicketService.processEmailToTicket).toHaveBeenCalledWith(testCase.email);
        }
      });
    });
  });

  describe('processEmailManually', () => {
    it('should process email manually', async () => {
      const email: EmailMessage = {
        messageId: 'manual-test',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Manual test',
        body: 'Test message',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      mockEmailToTicketService.processEmailToTicket.mockResolvedValue({
        success: true,
        messageId: 'manual-test',
        ticketId: 'ticket-789',
        processingTime: 800
      });

      const result = await emailProcessor.processEmailManually(email);

      expect(result.success).toBe(true);
      expect(result.ticketId).toBe('ticket-789');
      expect(mockEmailToTicketService.processEmailToTicket).toHaveBeenCalledWith(email);
    });
  });

  describe('healthCheck', () => {
    it('should return health status', async () => {
      const health = await emailProcessor.healthCheck();

      expect(health).toEqual({
        isConnected: true,
        isMonitoring: true,
        isProcessing: false, // Not started yet
        connectorStats: expect.any(Object)
      });
    });
  });

  describe('statistics', () => {
    it('should track processing statistics', async () => {
      await emailProcessor.start();

      const email: EmailMessage = {
        messageId: 'stats-test',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Stats test',
        body: 'Test message',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      mockEmailToTicketService.processEmailToTicket.mockResolvedValue({
        success: true,
        messageId: 'stats-test',
        ticketId: 'ticket-stats',
        processingTime: 1200
      });

      // Process email
      mockEmailConnector.emit('emailReceived', email);
      await new Promise(resolve => setTimeout(resolve, 10));

      const stats = emailProcessor.getStats();
      expect(stats.totalEmailsReceived).toBe(1);
      expect(stats.totalTicketsCreated).toBe(1);
      expect(stats.totalProcessingErrors).toBe(0);
      expect(stats.averageProcessingTime).toBeGreaterThan(0);
      expect(stats.lastProcessedAt).toBeInstanceOf(Date);
      expect(stats.isRunning).toBe(true);
    });

    it('should reset statistics', async () => {
      await emailProcessor.start();
      
      // Process an email first
      const email: EmailMessage = {
        messageId: 'reset-test',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Reset test',
        body: 'Test message',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      mockEmailToTicketService.processEmailToTicket.mockResolvedValue({
        success: true,
        messageId: 'reset-test',
        ticketId: 'ticket-reset',
        processingTime: 1000
      });

      mockEmailConnector.emit('emailReceived', email);
      await new Promise(resolve => setTimeout(resolve, 10));

      // Verify stats are not zero
      let stats = emailProcessor.getStats();
      expect(stats.totalEmailsReceived).toBe(1);

      // Reset stats
      emailProcessor.resetStats();

      // Verify stats are reset
      stats = emailProcessor.getStats();
      expect(stats.totalEmailsReceived).toBe(0);
      expect(stats.totalTicketsCreated).toBe(0);
      expect(stats.totalProcessingErrors).toBe(0);
      expect(stats.averageProcessingTime).toBe(0);
      expect(stats.isRunning).toBe(true); // Should preserve running state
    });
  });
});