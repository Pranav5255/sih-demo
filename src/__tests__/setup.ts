// Test setup file to configure environment variables and mocks

// Set required environment variables for tests
process.env['NODE_ENV'] = 'test';
process.env['DB_HOST'] = 'localhost';
process.env['DB_NAME'] = 'test_db';
process.env['DB_USER'] = 'test_user';
process.env['DB_PASSWORD'] = 'test_password';
process.env['REDIS_HOST'] = 'localhost';
process.env['JWT_SECRET'] = 'test-jwt-secret-key-for-testing-purposes-only';
process.env['EMAIL_HOST'] = 'smtp.test.com';
process.env['EMAIL_USER'] = 'test@test.com';
process.env['EMAIL_PASSWORD'] = 'test_password';
process.env['EMAIL_FROM'] = 'test@test.com';
process.env['GLPI_BASE_URL'] = 'https://glpi.test.com';
process.env['GLPI_API_TOKEN'] = 'test_token';
process.env['GLPI_USER_TOKEN'] = 'test_user_token';
process.env['SOLMAN_BASE_URL'] = 'https://solman.test.com';
process.env['SOLMAN_USERNAME'] = 'test_user';
process.env['SOLMAN_PASSWORD'] = 'test_password';
process.env['OPENAI_API_KEY'] = 'test-openai-key';

// IMAP configuration for tests
process.env['IMAP_HOST'] = 'imap.test.com';
process.env['IMAP_PORT'] = '993';
process.env['IMAP_USER'] = 'test@test.com';
process.env['IMAP_PASSWORD'] = 'test_password';
process.env['IMAP_TLS'] = 'true';
process.env['IMAP_CONN_TIMEOUT'] = '60000';
process.env['IMAP_AUTH_TIMEOUT'] = '5000';
process.env['IMAP_KEEPALIVE'] = 'true';

// Mock console methods to reduce test noise
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

beforeAll(() => {
  console.error = jest.fn();
  console.warn = jest.fn();
});

afterAll(() => {
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
});

// Global test timeout
jest.setTimeout(30000);

// Basic setup test to ensure test environment is working
describe('Test Environment Setup', () => {
  it('should have all required environment variables', () => {
    expect(process.env['NODE_ENV']).toBe('test');
    expect(process.env['JWT_SECRET']).toBeDefined();
    expect(process.env['DB_HOST']).toBeDefined();
  });
});