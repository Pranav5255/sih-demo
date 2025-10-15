import { EmailConnector } from '../EmailConnector';
import { EmailConfig } from '../../types/email';

// Mock node-imap
jest.mock('node-imap', () => {
  return jest.fn().mockImplementation(() => ({
    connect: jest.fn(),
    end: jest.fn(),
    openBox: jest.fn(),
    search: jest.fn(),
    fetch: jest.fn(),
    once: jest.fn(),
    on: jest.fn(),
  }));
});

// Mock mailparser
jest.mock('mailparser', () => ({
  simpleParser: jest.fn().mockResolvedValue({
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
  })
}));

describe('EmailConnector - Simple Test', () => {
  let emailConnector: EmailConnector;
  let mockConfig: EmailConfig;

  beforeEach(() => {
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
  });

  afterEach(async () => {
    if (emailConnector) {
      await emailConnector.disconnect();
    }
  });

  it('should create EmailConnector instance', () => {
    expect(emailConnector).toBeInstanceOf(EmailConnector);
    expect(emailConnector.isConnectedToServer()).toBe(false);
    expect(emailConnector.isCurrentlyMonitoring()).toBe(false);
  });

  it('should return initial stats', () => {
    const stats = emailConnector.getStats();
    expect(stats.totalProcessed).toBe(0);
    expect(stats.successfullyProcessed).toBe(0);
    expect(stats.failed).toBe(0);
    expect(stats.averageProcessingTime).toBe(0);
  });

  it('should reset stats', () => {
    emailConnector.resetStats();
    const stats = emailConnector.getStats();
    expect(stats.totalProcessed).toBe(0);
    expect(stats.successfullyProcessed).toBe(0);
    expect(stats.failed).toBe(0);
    expect(stats.averageProcessingTime).toBe(0);
  });
});