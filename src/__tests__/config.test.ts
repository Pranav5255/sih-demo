import { config } from '../config/env';

describe('Configuration', () => {
  it('should load environment configuration', () => {
    expect(config.app.env).toBeDefined();
    expect(config.app.port).toBe(3000);
    expect(config.database.host).toBeDefined();
    expect(config.redis.host).toBeDefined();
  });

  it('should have required database configuration', () => {
    expect(config.database.name).toBe('powergrid_ticketing');
    expect(config.database.user).toBeDefined();
    expect(config.database.password).toBeDefined();
    expect(config.database.pool.min).toBeGreaterThan(0);
    expect(config.database.pool.max).toBeGreaterThan(config.database.pool.min);
  });

  it('should have JWT configuration', () => {
    expect(config.jwt.secret).toBeDefined();
    expect(config.jwt.secret.length).toBeGreaterThanOrEqual(32);
    expect(config.jwt.expiresIn).toBeDefined();
  });
});