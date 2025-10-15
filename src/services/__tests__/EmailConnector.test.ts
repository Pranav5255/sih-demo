import { EmailConnector } from '../EmailConnector';
import { EmailConfig, EmailMessage } from '../../types/email';
import { EventEmitter } from 'events';

// Mock node-imap
const mockImap = {
  connect: jest.fn(),
  end: jest.fn(),
  openBox: jest.fn(),
  search: jest.fn(),
  fetch: jest.fn(),
  once: jest.fn(),
  on: jest.fn(),
};

const mockFetch = new EventEmitter();

jest.mock('node-imap', () => {
  return jest.fn().mockImplementation(() => mockImap);
});

// Mock mailparser
const mockParsedMail = {
  messageId: 'test-message-id',
  from: {
    value: [{ address: 'user@powergrid.com', name: 'Test User' }]
  },
  to: {
    value: [{ address: 'support@powergrid.com', name: 'Support' }]
  },
  subject: 'Test Email Subject',
  text: 'Test email body content',
  html: '<p>Test email body content</p>',
  date: new Date('2024-01-01T10:00:00Z'),
  attachments: [],
  headers: new Map([['message-id', 'test-message-id']])
};

jest.mock('mailparser', () => ({
  simpleParser: jest.fn().mockResolvedValue(mockParsedMail)
}));

describe('EmailConnector', () => {
  let emailConnector: EmailConnector;
  let mockConfig: EmailConfig;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockConfig = {
      host: 'imap.test.com',
      port: 993,
      user: 'test@powergrid.com',
      password: 'testpassword',
      tls: true,
      tlsOptions: { rejectUnauthorized: false },
      connTimeout: 60000,
      authTimeout: 5000,
      keepalive: true
    };

    emailConnector = new EmailConnector(mockConfig);

    // Setup default mock behaviors
    mockImap.once.mockImplementation((event: string, callback: Function) => {
      if (event === 'ready') {
        setTimeout(() => callback(), 10);
      }
    });

    mockImap.openBox.mockImplementation((_mailbox: string, _readOnly: boolean, callback: Function) => {
      callback(null, {
        messages: { total: 10, new: 2 }
      });
    });

    mockImap.search.mockImplementation((_criteria: string[], callback: Function) => {
      callback(null, [1, 2]);
    });

    mockImap.fetch.mockReturnValue(mockFetch);
  });

  afterEach(async () => {
    if (emailConnector) {
      await emailConnector.disconnect();
    }
  });

  describe('Constructor and Initialization', () => {
    it('should create EmailConnector with provided config', () => {
      expect(emailConnector).toBeInstanceOf(EmailConnector);
      expect(emailConnector.isConnectedToServer()).toBe(false);
      expect(emailConnector.isCurrentlyMonitoring()).toBe(false);
    });

    it('should setup IMAP with correct configuration', () => {
      expect(require('node-imap')).toHaveBeenCalledWith({
        user: mockConfig.user,
        password: mockConfig.password,
        host: mockConfig.host,
        port: mockConfig.port,
        tls: mockConfig.tls,
        tlsOptions: mockConfig.tlsOptions,
        connTimeout: mockConfig.connTimeout,
        authTimeout: mockConfig.authTimeout,
        keepalive: mockConfig.keepalive
      });
    });
  });

  describe('Connection Management', () => {
    it('should connect successfully', async () => {
      const connectPromise = emailConnector.connect();
      
      // Simulate successful connection
      const readyCallback = mockImap.once.mock.calls.find(call => call[0] === 'ready')?.[1];
      if (readyCallback) {
        setTimeout(() => readyCallback(), 10);
      }

      await connectPromise;
      expect(mockImap.connect).toHaveBeenCalled();
      expect(emailConnector.isConnectedToServer()).toBe(true);
    });

    it('should handle connection errors', async () => {
      const error = new Error('Connection failed');
      
      mockImap.once.mockImplementation((event: string, callback: Function) => {
        if (event === 'error') {
          setTimeout(() => callback(error), 10);
        }
      });

      await expect(emailConnector.connect()).rejects.toThrow('Connection failed');
    });

    it('should handle connection timeout', async () => {
      // Don't call any callbacks to simulate timeout
      mockImap.once.mockImplementation(() => {});

      const shortTimeoutConfig = { ...mockConfig, connTimeout: 100 };
      const timeoutConnector = new EmailConnector(shortTimeoutConfig);

      await expect(timeoutConnector.connect()).rejects.toThrow('IMAP connection timeout');
    });

    it('should disconnect gracefully', async () => {
      // First connect
      await emailConnector.connect();
      
      // Setup end event handler
      mockImap.once.mockImplementation((event: string, callback: Function) => {
        if (event === 'end') {
          setTimeout(() => callback(), 10);
        }
      });

      await emailConnector.disconnect();
      expect(mockImap.end).toHaveBeenCalled();
    });
  });

  describe('Email Monitoring', () => {
    beforeEach(async () => {
      await emailConnector.connect();
    });

    it('should start monitoring mailbox successfully', async () => {
      await emailConnector.startMonitoring('INBOX');
      
      expect(mockImap.openBox).toHaveBeenCalledWith('INBOX', false, expect.any(Function));
      expect(emailConnector.isCurrentlyMonitoring()).toBe(true);
    });

    it('should handle mailbox opening errors', async () => {
      const error = new Error('Mailbox not found');
      mockImap.openBox.mockImplementation((_mailbox: string, _readOnly: boolean, callback: Function) => {
        callback(error);
      });

      await expect(emailConnector.startMonitoring('INVALID')).rejects.toThrow('Mailbox not found');
    });

    it('should process new messages when mail event is triggered', async () => {
      const emailReceivedSpy = jest.fn();
      emailConnector.on('emailReceived', emailReceivedSpy);

      await emailConnector.startMonitoring();

      // Simulate mail event
      const mailCallback = mockImap.on.mock.calls.find(call => call[0] === 'mail')?.[1];
      if (mailCallback) {
        mailCallback(2);
      }

      expect(mockImap.search).toHaveBeenCalledWith(['UNSEEN'], expect.any(Function));
    });
  });

  describe('Email Processing', () => {
    beforeEach(async () => {
      await emailConnector.connect();
      await emailConnector.startMonitoring();
    });

    it('should process email messages correctly', (done) => {
      const expectedEmail: Partial<EmailMessage> = {
        messageId: 'test-message-id',
        from: 'user@powergrid.com',
        to: ['support@powergrid.com'],
        subject: 'Test Email Subject',
        body: 'Test email body content',
        htmlBody: '<p>Test email body content</p>',
        attachments: []
      };

      emailConnector.on('emailReceived', (emailMessage: EmailMessage) => {
        expect(emailMessage.messageId).toBe(expectedEmail.messageId);
        expect(emailMessage.from).toBe(expectedEmail.from);
        expect(emailMessage.to).toEqual(expectedEmail.to);
        expect(emailMessage.subject).toBe(expectedEmail.subject);
        expect(emailMessage.body).toBe(expectedEmail.body);
        expect(emailMessage.htmlBody).toBe(expectedEmail.htmlBody);
        expect(emailMessage.attachments).toEqual(expectedEmail.attachments);
        expect(emailMessage.receivedAt).toBeInstanceOf(Date);
        done();
      });

      // Simulate message processing
      const mockMessage = new EventEmitter();
      const mockStream = new EventEmitter();

      setTimeout(() => {
        mockFetch.emit('message', mockMessage, 1);
        
        setTimeout(() => {
          mockMessage.emit('body', mockStream);
          
          setTimeout(() => {
            mockStream.emit('data', Buffer.from('raw email content'));
            mockStream.emit('end');
          }, 10);
        }, 10);
      }, 10);
    });

    it('should handle email parsing errors', (done) => {
      const { simpleParser } = require('mailparser');
      simpleParser.mockRejectedValueOnce(new Error('Parsing failed'));

      emailConnector.on('emailProcessingError', (errorInfo) => {
        expect(errorInfo.error.message).toContain('Parsing failed');
        expect(errorInfo.seqno).toBe(1);
        expect(typeof errorInfo.processingTime).toBe('number');
        done();
      });

      // Simulate message processing with error
      const mockMessage = new EventEmitter();
      const mockStream = new EventEmitter();

      setTimeout(() => {
        mockFetch.emit('message', mockMessage, 1);
        
        setTimeout(() => {
          mockMessage.emit('body', mockStream);
          
          setTimeout(() => {
            mockStream.emit('data', Buffer.from('invalid email content'));
            mockStream.emit('end');
          }, 10);
        }, 10);
      }, 10);
    });

    it('should process emails with attachments', (done) => {
      const mockAttachment = {
        filename: 'test.pdf',
        contentType: 'application/pdf',
        size: 1024,
        content: Buffer.from('pdf content'),
        contentId: 'attachment1'
      };

      const mockParsedWithAttachment = {
        ...mockParsedMail,
        attachments: [mockAttachment]
      };

      const { simpleParser } = require('mailparser');
      simpleParser.mockResolvedValueOnce(mockParsedWithAttachment);

      emailConnector.on('emailReceived', (emailMessage: EmailMessage) => {
        expect(emailMessage.attachments).toHaveLength(1);
        expect(emailMessage.attachments[0]).toEqual({
          filename: 'test.pdf',
          contentType: 'application/pdf',
          size: 1024,
          content: Buffer.from('pdf content'),
          contentId: 'attachment1'
        });
        done();
      });

      // Simulate message processing
      const mockMessage = new EventEmitter();
      const mockStream = new EventEmitter();

      setTimeout(() => {
        mockFetch.emit('message', mockMessage, 1);
        
        setTimeout(() => {
          mockMessage.emit('body', mockStream);
          
          setTimeout(() => {
            mockStream.emit('data', Buffer.from('email with attachment'));
            mockStream.emit('end');
          }, 10);
        }, 10);
      }, 10);
    });
  });

  describe('Statistics and Monitoring', () => {
    beforeEach(async () => {
      await emailConnector.connect();
    });

    it('should track processing statistics', () => {
      const initialStats = emailConnector.getStats();
      expect(initialStats.totalProcessed).toBe(0);
      expect(initialStats.successfullyProcessed).toBe(0);
      expect(initialStats.failed).toBe(0);
      expect(initialStats.averageProcessingTime).toBe(0);
    });

    it('should reset statistics', () => {
      emailConnector.resetStats();
      const stats = emailConnector.getStats();
      expect(stats.totalProcessed).toBe(0);
      expect(stats.successfullyProcessed).toBe(0);
      expect(stats.failed).toBe(0);
      expect(stats.averageProcessingTime).toBe(0);
    });

    it('should return connection status', () => {
      expect(emailConnector.isConnectedToServer()).toBe(true);
      expect(emailConnector.isCurrentlyMonitoring()).toBe(false);
    });
  });

  describe('Error Handling and Reconnection', () => {
    it('should handle IMAP errors and attempt reconnection', (done) => {
      const error = new Error('Connection lost');
      
      emailConnector.on('error', (receivedError) => {
        expect(receivedError).toBe(error);
      });

      // Simulate error after connection
      setTimeout(() => {
        const errorCallback = mockImap.once.mock.calls.find(call => call[0] === 'error')?.[1];
        if (errorCallback) {
          errorCallback(error);
        }
        done();
      }, 50);
    });

    it('should emit maxReconnectAttemptsReached when max attempts exceeded', (done) => {
      emailConnector.on('maxReconnectAttemptsReached', () => {
        done();
      });

      // Simulate multiple connection failures
      for (let i = 0; i < 6; i++) {
        setTimeout(() => {
          const errorCallback = mockImap.once.mock.calls.find(call => call[0] === 'error')?.[1];
          if (errorCallback) {
            errorCallback(new Error('Connection failed'));
          }
        }, i * 10);
      }
    });
  });

  describe('Edge Cases', () => {
    it('should handle emails without message ID', (done) => {
      const mockParsedWithoutId = {
        ...mockParsedMail,
        messageId: undefined
      };

      const { simpleParser } = require('mailparser');
      simpleParser.mockResolvedValueOnce(mockParsedWithoutId);

      emailConnector.on('emailReceived', (emailMessage: EmailMessage) => {
        expect(emailMessage.messageId).toMatch(/^generated-\d+$/);
        done();
      });

      // Simulate message processing
      const mockMessage = new EventEmitter();
      const mockStream = new EventEmitter();

      setTimeout(() => {
        mockFetch.emit('message', mockMessage, 1);
        mockMessage.emit('body', mockStream);
        mockStream.emit('data', Buffer.from('email without id'));
        mockStream.emit('end');
      }, 10);
    });

    it('should handle emails with missing fields', (done) => {
      const mockParsedMinimal = {
        messageId: 'minimal-id',
        from: undefined,
        to: undefined,
        subject: undefined,
        text: undefined,
        html: undefined,
        date: undefined,
        attachments: undefined,
        headers: new Map()
      };

      const { simpleParser } = require('mailparser');
      simpleParser.mockResolvedValueOnce(mockParsedMinimal);

      emailConnector.on('emailReceived', (emailMessage: EmailMessage) => {
        expect(emailMessage.from).toBe('');
        expect(emailMessage.to).toEqual([]);
        expect(emailMessage.subject).toBe('');
        expect(emailMessage.body).toBe('');
        expect(emailMessage.htmlBody).toBeUndefined();
        expect(emailMessage.attachments).toEqual([]);
        expect(emailMessage.receivedAt).toBeInstanceOf(Date);
        done();
      });

      // Simulate message processing
      const mockMessage = new EventEmitter();
      const mockStream = new EventEmitter();

      setTimeout(() => {
        mockFetch.emit('message', mockMessage, 1);
        mockMessage.emit('body', mockStream);
        mockStream.emit('data', Buffer.from('minimal email'));
        mockStream.emit('end');
      }, 10);
    });

    it('should handle no unread messages', async () => {
      mockImap.search.mockImplementation((_criteria: string[], callback: Function) => {
        callback(null, []); // No unread messages
      });

      await emailConnector.startMonitoring();
      
      // Should not attempt to fetch any messages
      expect(mockImap.fetch).not.toHaveBeenCalled();
    });
  });
});