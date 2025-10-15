import { NotificationService } from '../NotificationService';
import nodemailer from 'nodemailer';

// Mock nodemailer
jest.mock('nodemailer');
const mockedNodemailer = nodemailer as jest.Mocked<typeof nodemailer>;

describe('NotificationService', () => {
  let notificationService: NotificationService;
  let mockTransporter: any;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockTransporter = {
      verify: jest.fn().mockResolvedValue(true),
      sendMail: jest.fn().mockResolvedValue({
        messageId: 'test-message-id',
        response: '250 OK'
      }),
      close: jest.fn()
    };

    mockedNodemailer.createTransport.mockReturnValue(mockTransporter);
    
    notificationService = new NotificationService();
  });

  describe('sendEmail', () => {
    it('should send email successfully', async () => {
      const notification = {
        to: 'user@powergrid.com',
        subject: 'Test Subject',
        body: 'Test body content',
        ticketId: 'ticket-123',
        priority: 'medium' as const
      };

      const result = await notificationService.sendEmail(notification);

      expect(result.success).toBe(true);
      expect(result.messageId).toBe('test-message-id');
      expect(result.recipient).toBe('user@powergrid.com');
      expect(result.timestamp).toBeInstanceOf(Date);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: expect.objectContaining({
            name: 'POWERGRID IT Support',
            address: expect.any(String)
          }),
          to: 'user@powergrid.com',
          subject: 'Test Subject',
          text: 'Test body content',
          html: expect.any(String),
          headers: expect.objectContaining({
            'X-Priority': '3 (Normal)',
            'X-Ticket-ID': 'ticket-123',
            'X-Mailer': 'POWERGRID Unified Ticketing System'
          })
        })
      );
    });

    it('should handle email sending failure', async () => {
      mockTransporter.sendMail.mockRejectedValue(new Error('SMTP error'));

      const notification = {
        to: 'user@powergrid.com',
        subject: 'Test Subject',
        body: 'Test body content'
      };

      const result = await notificationService.sendEmail(notification);

      expect(result.success).toBe(false);
      expect(result.error).toBe('SMTP error');
      expect(result.recipient).toBe('user@powergrid.com');
    });

    it('should set correct priority headers', async () => {
      const testCases = [
        { priority: 'critical' as const, expected: '1 (Highest)' },
        { priority: 'high' as const, expected: '2 (High)' },
        { priority: 'medium' as const, expected: '3 (Normal)' },
        { priority: 'low' as const, expected: '4 (Low)' }
      ];

      for (const testCase of testCases) {
        mockTransporter.sendMail.mockClear();
        
        await notificationService.sendEmail({
          to: 'user@powergrid.com',
          subject: 'Test',
          body: 'Test',
          priority: testCase.priority
        });

        expect(mockTransporter.sendMail).toHaveBeenCalledWith(
          expect.objectContaining({
            headers: expect.objectContaining({
              'X-Priority': testCase.expected
            })
          })
        );
      }
    });

    it('should handle multiple recipients', async () => {
      const notification = {
        to: ['user1@powergrid.com', 'user2@powergrid.com'],
        subject: 'Test Subject',
        body: 'Test body content'
      };

      const result = await notificationService.sendEmail(notification);

      expect(result.success).toBe(true);
      expect(result.recipient).toBe('user1@powergrid.com'); // First recipient

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: ['user1@powergrid.com', 'user2@powergrid.com']
        })
      );
    });
  });

  describe('sendBulkEmails', () => {
    it('should send multiple emails successfully', async () => {
      const notifications = [
        {
          to: 'user1@powergrid.com',
          subject: 'Subject 1',
          body: 'Body 1'
        },
        {
          to: 'user2@powergrid.com',
          subject: 'Subject 2',
          body: 'Body 2'
        }
      ];

      mockTransporter.sendMail
        .mockResolvedValueOnce({ messageId: 'msg-1' })
        .mockResolvedValueOnce({ messageId: 'msg-2' });

      const results = await notificationService.sendBulkEmails(notifications);

      expect(results).toHaveLength(2);
      expect(results[0]?.success).toBe(true);
      expect(results[0]?.messageId).toBe('msg-1');
      expect(results[1]?.success).toBe(true);
      expect(results[1]?.messageId).toBe('msg-2');
      expect(mockTransporter.sendMail).toHaveBeenCalledTimes(2);
    });

    it('should handle partial failures in bulk sending', async () => {
      const notifications = [
        {
          to: 'user1@powergrid.com',
          subject: 'Subject 1',
          body: 'Body 1'
        },
        {
          to: 'user2@powergrid.com',
          subject: 'Subject 2',
          body: 'Body 2'
        }
      ];

      mockTransporter.sendMail
        .mockResolvedValueOnce({ messageId: 'msg-1' })
        .mockRejectedValueOnce(new Error('SMTP error'));

      const results = await notificationService.sendBulkEmails(notifications);

      expect(results).toHaveLength(2);
      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(false);
      expect(results[1]?.error).toBe('SMTP error');
    });
  });

  describe('sendTicketCreatedNotification', () => {
    it('should send ticket creation notification', async () => {
      const result = await notificationService.sendTicketCreatedNotification(
        'ticket-123',
        'user@powergrid.com',
        'Password reset request',
        'Access Management',
        'high'
      );

      expect(result.success).toBe(true);
      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@powergrid.com',
          subject: 'Ticket Created: Password reset request - #ticket-123',
          text: expect.stringContaining('ticket-123'),
          headers: expect.objectContaining({
            'X-Ticket-ID': 'ticket-123',
            'X-Priority': '2 (High)'
          })
        })
      );
    });
  });

  describe('sendTicketStatusUpdateNotification', () => {
    it('should send status update notification', async () => {
      const result = await notificationService.sendTicketStatusUpdateNotification(
        'ticket-123',
        'user@powergrid.com',
        'Password reset request',
        'open',
        'resolved',
        'Password has been reset successfully'
      );

      expect(result.success).toBe(true);
      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@powergrid.com',
          subject: 'Ticket Update: Password reset request - #ticket-123',
          text: expect.stringMatching(/open → resolved.*Password has been reset successfully/s)
        })
      );
    });

    it('should send status update without notes', async () => {
      const result = await notificationService.sendTicketStatusUpdateNotification(
        'ticket-123',
        'user@powergrid.com',
        'Password reset request',
        'open',
        'assigned'
      );

      expect(result.success).toBe(true);
      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.not.stringContaining('Update Notes:')
        })
      );
    });
  });

  describe('sendTeamAssignmentNotification', () => {
    it('should send team assignment notification', async () => {
      const result = await notificationService.sendTeamAssignmentNotification(
        'ticket-123',
        'security@powergrid.com',
        'Password reset request',
        'Access Management',
        'high',
        'user@powergrid.com'
      );

      expect(result.success).toBe(true);
      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'security@powergrid.com',
          subject: 'New Ticket Assignment: Password reset request - #ticket-123',
          text: expect.stringContaining('user@powergrid.com'),
          headers: expect.objectContaining({
            'X-Priority': '2 (High)'
          })
        })
      );
    });
  });

  describe('healthCheck', () => {
    it('should return true when transporter is healthy', async () => {
      mockTransporter.verify.mockResolvedValue(true);
      
      const isHealthy = await notificationService.healthCheck();
      
      expect(isHealthy).toBe(true);
      expect(mockTransporter.verify).toHaveBeenCalled();
    });

    it('should return false when transporter fails verification', async () => {
      mockTransporter.verify.mockRejectedValue(new Error('Connection failed'));
      
      const isHealthy = await notificationService.healthCheck();
      
      expect(isHealthy).toBe(false);
    });
  });

  describe('close', () => {
    it('should close the transporter connection', async () => {
      await notificationService.close();
      
      expect(mockTransporter.close).toHaveBeenCalled();
    });
  });
});