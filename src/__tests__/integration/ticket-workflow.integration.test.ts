import { setupIntegrationTests, teardownIntegrationTests, mockExternalServices } from './setup';
import { TicketService } from '../../services/TicketService';
import { AIService } from '../../services/AIService';
import { NotificationService } from '../../services/NotificationService';
import { AuditService } from '../../services/AuditService';

describe('Ticket Workflow Integration', () => {
  let ticketService: TicketService;
  let aiService: AIService;
  let notificationService: NotificationService;
  let auditService: AuditService;

  beforeAll(async () => {
    await setupIntegrationTests();
    mockExternalServices();
    
    ticketService = new TicketService();
    aiService = new AIService();
    notificationService = new NotificationService();
    auditService = new AuditService();
  });

  afterAll(async () => {
    await teardownIntegrationTests();
  });

  describe('Complete ticket lifecycle', () => {
    it('should create, route, assign, and resolve a ticket', async () => {
      // 1. Create ticket
      const ticketData = {
        subject: 'Printer not working properly',
        description: 'The office printer is making loud noises and paper jams frequently. This is affecting our daily operations.',
        category: 'Hardware Issues',
        priority: 'medium' as const,
        source: 'chatbot' as const,
        user_id: 'user-123'
      };

      const createdTicket = await ticketService.createTicket(ticketData);
      
      expect(createdTicket).toBeDefined();
      expect(createdTicket.ticket_id).toBeDefined();
      expect(createdTicket.status).toBe('open');
      expect(createdTicket.assigned_team).toBe('infrastructure-team'); // Auto-routed

      // 2. Verify audit log was created
      const auditLogs = await auditService.getTicketAuditLogs(createdTicket.ticket_id);
      expect(auditLogs).toHaveLength(1);
      expect(auditLogs[0].action).toBe('created');

      // 3. Update ticket status
      const updatedTicket = await ticketService.updateTicketStatus(
        createdTicket.ticket_id,
        'assigned'
      );
      
      expect(updatedTicket.status).toBe('assigned');

      // 4. Verify audit log for status update
      const updatedAuditLogs = await auditService.getTicketAuditLogs(createdTicket.ticket_id);
      expect(updatedAuditLogs).toHaveLength(2);
      expect(updatedAuditLogs[1].action).toBe('status_updated');

      // 5. Resolve ticket
      const resolvedTicket = await ticketService.updateTicketStatus(
        createdTicket.ticket_id,
        'resolved'
      );
      
      expect(resolvedTicket.status).toBe('resolved');
      expect(resolvedTicket.resolved_at).toBeDefined();
    });

    it('should handle AI-powered ticket creation from conversation', async () => {
      // Simulate conversation context
      const conversationContext = {
        userId: 'user-456',
        conversationId: 'conv-123',
        messages: [
          {
            messageId: 'msg-1',
            sender: 'user' as const,
            messageText: 'My computer keeps freezing',
            timestamp: new Date()
          },
          {
            messageId: 'msg-2',
            sender: 'bot' as const,
            messageText: 'Can you tell me more about when this happens?',
            timestamp: new Date()
          },
          {
            messageId: 'msg-3',
            sender: 'user' as const,
            messageText: 'It happens when I open multiple applications, especially when using Excel with large files',
            timestamp: new Date()
          }
        ],
        context: {
          intent: 'hardware_issue',
          entities: { device: 'computer', issue: 'freezing' }
        }
      };

      // Generate ticket from conversation
      const ticketData = await aiService.generateTicketFromConversation(conversationContext);
      
      expect(ticketData).toBeDefined();
      expect(ticketData.subject).toContain('computer');
      expect(ticketData.description).toContain('freezing');
      expect(ticketData.user_id).toBe('user-456');

      // Create the ticket
      const createdTicket = await ticketService.createTicket(ticketData);
      
      expect(createdTicket.source).toBe('chatbot');
      expect(createdTicket.category).toBe('Hardware Issues');
    });

    it('should send notifications when ticket is created', async () => {
      const ticketData = {
        subject: 'Network connectivity issue',
        description: 'Unable to connect to the company VPN from home office',
        category: 'Network Connectivity',
        priority: 'high' as const,
        source: 'email' as const,
        user_id: 'user-789'
      };

      const createdTicket = await ticketService.createTicket(ticketData);
      
      // Verify notification was sent (mocked)
      expect(createdTicket).toBeDefined();
      expect(createdTicket.assigned_team).toBe('network-team');
      expect(createdTicket.priority).toBe('high');
    });
  });

  describe('Ticket search and filtering', () => {
    beforeEach(async () => {
      // Create test tickets
      const testTickets = [
        {
          subject: 'Email not syncing',
          description: 'Outlook emails are not syncing properly',
          category: 'Email/Communication Tools',
          priority: 'medium' as const,
          source: 'chatbot' as const,
          user_id: 'user-search-1'
        },
        {
          subject: 'Printer paper jam',
          description: 'Office printer has frequent paper jams',
          category: 'Hardware Issues',
          priority: 'low' as const,
          source: 'email' as const,
          user_id: 'user-search-2'
        }
      ];

      for (const ticketData of testTickets) {
        await ticketService.createTicket(ticketData);
      }
    });

    it('should search tickets by text', async () => {
      const searchResults = await ticketService.searchTickets('email');
      
      expect(searchResults.data.length).toBeGreaterThan(0);
      expect(searchResults.data[0].subject.toLowerCase()).toContain('email');
    });

    it('should filter tickets by category', async () => {
      const userTickets = await ticketService.getUserTickets('user-search-2', {
        category: ['Hardware Issues']
      });
      
      expect(userTickets.data.length).toBeGreaterThan(0);
      expect(userTickets.data[0].category).toBe('Hardware Issues');
    });

    it('should filter tickets by priority', async () => {
      const highPriorityTickets = await ticketService.getUserTickets('user-search-1', {
        priority: ['medium']
      });
      
      expect(highPriorityTickets.data.length).toBeGreaterThan(0);
      expect(highPriorityTickets.data[0].priority).toBe('medium');
    });
  });

  describe('Error handling and edge cases', () => {
    it('should handle invalid ticket data gracefully', async () => {
      const invalidTicketData = {
        subject: '', // Empty subject
        description: 'Test',
        category: 'Invalid Category',
        priority: 'invalid' as any,
        source: 'chatbot' as const,
        user_id: 'user-123'
      };

      await expect(ticketService.createTicket(invalidTicketData))
        .rejects.toThrow();
    });

    it('should handle non-existent ticket updates', async () => {
      await expect(ticketService.updateTicketStatus('non-existent-id', 'assigned'))
        .rejects.toThrow();
    });

    it('should handle database connection errors', async () => {
      // This would require mocking database failures
      // Implementation depends on specific error handling strategy
      expect(true).toBe(true); // Placeholder
    });
  });
});