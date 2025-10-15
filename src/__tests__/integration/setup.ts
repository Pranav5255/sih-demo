import { db } from '../../database/connection';
import { redis } from '../../config/redis';

// Integration test setup
export async function setupIntegrationTests(): Promise<void> {
  // Set test environment
  process.env.NODE_ENV = 'test';
  
  // Setup test database
  try {
    await db.migrate.latest();
    await db.seed.run();
  } catch (error) {
    console.warn('Database setup failed (expected in CI):', error);
  }
  
  // Setup Redis for testing
  try {
    await redis.client.flushdb();
  } catch (error) {
    console.warn('Redis setup failed (expected in CI):', error);
  }
}

export async function teardownIntegrationTests(): Promise<void> {
  try {
    await db.destroy();
  } catch (error) {
    console.warn('Database teardown failed:', error);
  }
  
  try {
    await redis.client.quit();
  } catch (error) {
    console.warn('Redis teardown failed:', error);
  }
}

// Mock external services for integration tests
export function mockExternalServices(): void {
  // Mock OpenAI API
  jest.mock('openai', () => ({
    OpenAI: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify({
                  intent: 'hardware_issue',
                  confidence: 0.95,
                  entities: { device: 'printer' }
                })
              }
            }]
          })
        }
      }
    }))
  }));
  
  // Mock email services
  jest.mock('nodemailer', () => ({
    createTransporter: jest.fn().mockReturnValue({
      sendMail: jest.fn().mockResolvedValue({
        messageId: 'test-message-id',
        response: '250 OK'
      })
    })
  }));
  
  // Mock IMAP
  jest.mock('node-imap', () => {
    return jest.fn().mockImplementation(() => ({
      connect: jest.fn(),
      openBox: jest.fn(),
      search: jest.fn(),
      fetch: jest.fn(),
      end: jest.fn()
    }));
  });
}