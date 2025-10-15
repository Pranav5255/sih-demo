import { EmailToTicketService } from '../EmailToTicketService';
import { TicketService } from '../TicketService';
import { AIService } from '../AIService';
import { NotificationService } from '../NotificationService';
import { EmailMessage } from '../../types/email';
import { IntentClassification, EntityExtraction } from '../../types/ai';
import { Ticket } from '../../types/database';

// Mock the dependencies
jest.mock('../TicketService');
jest.mock('../AIService');
jest.mock('../NotificationService');

const MockedTicketService = TicketService as jest.MockedClass<typeof TicketService>;
const MockedAIService = AIService as jest.MockedClass<typeof AIService>;
const MockedNotificationService = NotificationService as jest.MockedClass<typeof NotificationService>;

describe('EmailToTicketService', () => {
  let emailToTicketService: EmailToTicketService;
  let mockTicketService: jest.Mocked<TicketService>;
  let mockAIService: jest.Mocked<AIService>;
  let mockNotificationService: jest.Mocked<NotificationService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockTicketService = new MockedTicketService() as jest.Mocked<TicketService>;
    mockAIService = new MockedAIService() as jest.Mocked<AIService>;
    mockNotificationService = new MockedNotificationService() as jest.Mocked<NotificationService>;
    
    emailToTicketService = new EmailToTicketService();
    
    // Replace the private instances with mocks
    (emailToTicketService as any).ticketService = mockTicketService;
    (emailToTicketService as any).aiService = mockAIService;
    (emailToTicketService as any).notificationService = mockNotificationService;
  });

  describe('processEmailToTicket', () => {
    const sampleEmailMessage: EmailMessage = {
      messageId: 'test-message-123',
      from: 'user@powergrid.com',
      to: ['support@powergrid.com'],
      subject: 'Password reset request',
      body: 'I need help resetting my password for the system access.',
      attachments: [],
      receivedAt: new Date('2024-01-15T10:00:00Z'),
      headers: {}
    };

    const sampleIntentClassification: IntentClassification = {
      intent: 'password_reset',
      confidence: 0.9,
      category: 'Access Management',
      canSelfResolve: false
    };

    const sampleEntityExtraction: EntityExtraction = {
      entities: [
        { type: 'email_sender', value: 'user@powergrid.com', confidence: 1.0 }
      ],
      assetIds: [],
      errorCodes: []
    };

    const sampleTicket: Ticket = {
      ticket_id: 'ticket-123',
      source: 'email',
      user_id: 'user@powergrid.com',
      subject: 'Password reset request',
      description: 'Email from: user@powergrid.com\nReceived at: 2024-01-15T10:00:00.000Z\n\nOriginal Message:\nI need help resetting my password for the system access.',
      status: 'open',
      priority: 'high',
      category: 'Access Management',
      assigned_team: 'IT Security',
      created_at: new Date(),
      updated_at: new Date()
    };

    it('should successfully process email to ticket', async () => {
      // Setup mocks
      mockAIService.classifyIntent.mockResolvedValue(sampleIntentClassification);
      mockAIService.extractEntities.mockResolvedValue(sampleEntityExtraction);
      mockTicketService.createTicket.mockResolvedValue(sampleTicket);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      const result = await emailToTicketService.processEmailToTicket(sampleEmailMessage);

      expect(result.success).toBe(true);
      expect(result.messageId).toBe('test-message-123');
      expect(result.ticketId).toBe('ticket-123');
      expect(result.processingTime).toBeGreaterThan(0);

      // Verify AI service calls
      expect(mockAIService.classifyIntent).toHaveBeenCalledWith(
        'Subject: Password reset request\n\nBody: I need help resetting my password for the system access.'
      );
      expect(mockAIService.extractEntities).toHaveBeenCalled();

      // Verify ticket creation
      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'email',
          user_id: 'user@powergrid.com',
          subject: 'Password reset request',
          category: 'Access Management',
          priority: 'high'
        }),
        'user@powergrid.com',
        sampleIntentClassification
      );

      // Verify auto-reply
      expect(mockNotificationService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@powergrid.com',
          subject: expect.stringContaining('Re: Password reset request - Ticket #ticket-123 Created'),
          ticketId: 'ticket-123'
        })
      );
    });

    it('should handle AI service failure gracefully', async () => {
      // Setup mocks - AI service fails
      mockAIService.classifyIntent.mockRejectedValue(new Error('AI service unavailable'));
      mockAIService.extractEntities.mockRejectedValue(new Error('AI service unavailable'));
      mockTicketService.createTicket.mockResolvedValue(sampleTicket);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      const result = await emailToTicketService.processEmailToTicket(sampleEmailMessage);

      expect(result.success).toBe(true);
      expect(result.ticketId).toBe('ticket-123');

      // Should use fallback classification
      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'Access Management', // Fallback should detect password-related content
          priority: 'high'
        }),
        'user@powergrid.com',
        expect.objectContaining({
          intent: 'access_issue',
          confidence: 0.6,
          category: 'Access Management'
        })
      );
    });

    it('should handle ticket creation failure', async () => {
      // Setup mocks
      mockAIService.classifyIntent.mockResolvedValue(sampleIntentClassification);
      mockAIService.extractEntities.mockResolvedValue(sampleEntityExtraction);
      mockTicketService.createTicket.mockRejectedValue(new Error('Database error'));

      const result = await emailToTicketService.processEmailToTicket(sampleEmailMessage);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database error');
      expect(result.ticketId).toBeUndefined();

      // Should not send auto-reply if ticket creation fails
      expect(mockNotificationService.sendEmail).not.toHaveBeenCalled();
    });

    it('should handle auto-reply failure gracefully', async () => {
      // Setup mocks
      mockAIService.classifyIntent.mockResolvedValue(sampleIntentClassification);
      mockAIService.extractEntities.mockResolvedValue(sampleEntityExtraction);
      mockTicketService.createTicket.mockResolvedValue(sampleTicket);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: false,
        error: 'SMTP error',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      const result = await emailToTicketService.processEmailToTicket(sampleEmailMessage);

      // Should still succeed even if auto-reply fails
      expect(result.success).toBe(true);
      expect(result.ticketId).toBe('ticket-123');
    });

    it('should process email with attachments', async () => {
      const emailWithAttachments: EmailMessage = {
        ...sampleEmailMessage,
        attachments: [
          {
            filename: 'screenshot.png',
            contentType: 'image/png',
            size: 1024,
            content: Buffer.from('fake image data')
          },
          {
            filename: 'error.log',
            contentType: 'text/plain',
            size: 512,
            content: Buffer.from('error log content')
          }
        ]
      };

      mockAIService.classifyIntent.mockResolvedValue(sampleIntentClassification);
      mockAIService.extractEntities.mockResolvedValue({
        ...sampleEntityExtraction,
        entities: [
          ...sampleEntityExtraction.entities,
          { type: 'attachment_count', value: '2', confidence: 1.0 }
        ]
      });
      mockTicketService.createTicket.mockResolvedValue(sampleTicket);
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      const result = await emailToTicketService.processEmailToTicket(emailWithAttachments);

      expect(result.success).toBe(true);

      // Verify ticket description includes attachment information
      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining('Attachments (2):')
        }),
        expect.any(String),
        expect.any(Object)
      );
    });
  });

  describe('priority determination', () => {
    it('should assign critical priority for urgent access management', async () => {
      const urgentEmail: EmailMessage = {
        messageId: 'urgent-123',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'URGENT: System access down',
        body: 'Critical issue - cannot access any systems',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      const accessClassification: IntentClassification = {
        intent: 'access_issue',
        confidence: 0.9,
        category: 'Access Management',
        canSelfResolve: false
      };

      mockAIService.classifyIntent.mockResolvedValue(accessClassification);
      mockAIService.extractEntities.mockResolvedValue({
        entities: [],
        assetIds: [],
        errorCodes: []
      });
      mockTicketService.createTicket.mockResolvedValue({
        ticket_id: 'urgent-ticket',
        source: 'email',
        user_id: 'user@powergrid.com',
        subject: 'URGENT: System access down',
        description: 'test',
        status: 'open',
        priority: 'critical',
        category: 'Access Management',
        created_at: new Date(),
        updated_at: new Date()
      });
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      await emailToTicketService.processEmailToTicket(urgentEmail);

      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: 'critical'
        }),
        expect.any(String),
        expect.any(Object)
      );
    });

    it('should assign high priority for access management issues', async () => {
      const accessEmail: EmailMessage = {
        messageId: 'access-123',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Password reset needed',
        body: 'I need to reset my password',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      const accessClassification: IntentClassification = {
        intent: 'password_reset',
        confidence: 0.9,
        category: 'Access Management',
        canSelfResolve: false
      };

      mockAIService.classifyIntent.mockResolvedValue(accessClassification);
      mockAIService.extractEntities.mockResolvedValue({
        entities: [],
        assetIds: [],
        errorCodes: []
      });
      mockTicketService.createTicket.mockResolvedValue({
        ticket_id: 'access-ticket',
        source: 'email',
        user_id: 'user@powergrid.com',
        subject: 'Password reset needed',
        description: 'test',
        status: 'open',
        priority: 'high',
        category: 'Access Management',
        created_at: new Date(),
        updated_at: new Date()
      });
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      await emailToTicketService.processEmailToTicket(accessEmail);

      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: 'high'
        }),
        expect.any(String),
        expect.any(Object)
      );
    });
  });

  describe('fallback classification', () => {
    it('should classify network issues correctly', async () => {
      const networkEmail: EmailMessage = {
        messageId: 'network-123',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'VPN connection problems',
        body: 'Cannot connect to VPN, internet seems slow',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      mockAIService.classifyIntent.mockRejectedValue(new Error('AI unavailable'));
      mockAIService.extractEntities.mockRejectedValue(new Error('AI unavailable'));
      mockTicketService.createTicket.mockResolvedValue({
        ticket_id: 'network-ticket',
        source: 'email',
        user_id: 'user@powergrid.com',
        subject: 'VPN connection problems',
        description: 'test',
        status: 'open',
        priority: 'medium',
        category: 'Network Connectivity',
        created_at: new Date(),
        updated_at: new Date()
      });
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      await emailToTicketService.processEmailToTicket(networkEmail);

      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'Network Connectivity'
        }),
        expect.any(String),
        expect.objectContaining({
          intent: 'network_issue',
          category: 'Network Connectivity'
        })
      );
    });

    it('should use general support for unclassifiable content', async () => {
      const genericEmail: EmailMessage = {
        messageId: 'generic-123',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Random question',
        body: 'I have a question about something',
        attachments: [],
        receivedAt: new Date(),
        headers: {}
      };

      mockAIService.classifyIntent.mockRejectedValue(new Error('AI unavailable'));
      mockAIService.extractEntities.mockRejectedValue(new Error('AI unavailable'));
      mockTicketService.createTicket.mockResolvedValue({
        ticket_id: 'generic-ticket',
        source: 'email',
        user_id: 'user@powergrid.com',
        subject: 'Random question',
        description: 'test',
        status: 'open',
        priority: 'low',
        category: 'General IT Support',
        created_at: new Date(),
        updated_at: new Date()
      });
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      await emailToTicketService.processEmailToTicket(genericEmail);

      expect(mockTicketService.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'General IT Support',
          priority: 'low'
        }),
        expect.any(String),
        expect.objectContaining({
          intent: 'general_support',
          category: 'General IT Support'
        })
      );
    });
  });

  describe('processEmailBatch', () => {
    it('should process multiple emails successfully', async () => {
      const emails: EmailMessage[] = [
        {
          messageId: 'email-1',
          from: 'user1@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Issue 1',
          body: 'First issue',
          attachments: [],
          receivedAt: new Date(),
          headers: {}
        },
        {
          messageId: 'email-2',
          from: 'user2@powergrid.com',
          to: ['support@powergrid.com'],
          subject: 'Issue 2',
          body: 'Second issue',
          attachments: [],
          receivedAt: new Date(),
          headers: {}
        }
      ];

      mockAIService.classifyIntent.mockResolvedValue({
        intent: 'general_support',
        confidence: 0.7,
        category: 'General IT Support',
        canSelfResolve: false
      });
      mockAIService.extractEntities.mockResolvedValue({
        entities: [],
        assetIds: [],
        errorCodes: []
      });
      mockTicketService.createTicket
        .mockResolvedValueOnce({
          ticket_id: 'ticket-1',
          source: 'email',
          user_id: 'user1@powergrid.com',
          subject: 'Issue 1',
          description: 'test',
          status: 'open',
          priority: 'medium',
          category: 'General IT Support',
          created_at: new Date(),
          updated_at: new Date()
        })
        .mockResolvedValueOnce({
          ticket_id: 'ticket-2',
          source: 'email',
          user_id: 'user2@powergrid.com',
          subject: 'Issue 2',
          description: 'test',
          status: 'open',
          priority: 'medium',
          category: 'General IT Support',
          created_at: new Date(),
          updated_at: new Date()
        });
      mockNotificationService.sendEmail.mockResolvedValue({
        success: true,
        messageId: 'email-123',
        recipient: 'user@powergrid.com',
        timestamp: new Date()
      });

      const results = await emailToTicketService.processEmailBatch(emails);

      expect(results).toHaveLength(2);
      expect(results[0]?.success).toBe(true);
      expect(results[0]?.ticketId).toBe('ticket-1');
      expect(results[1]?.success).toBe(true);
      expect(results[1]?.ticketId).toBe('ticket-2');
    });
  });
});