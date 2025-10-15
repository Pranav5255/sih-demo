import { createClient, RedisClientType } from 'redis';
import { config } from './env';

class RedisConnection {
  private static instance: RedisConnection;
  private _client: RedisClientType | null = null;

  private constructor() {}

  public static getInstance(): RedisConnection {
    if (!RedisConnection.instance) {
      RedisConnection.instance = new RedisConnection();
    }
    return RedisConnection.instance;
  }

  public async connect(): Promise<RedisClientType> {
    if (this._client && this._client.isOpen) {
      return this._client;
    }

    try {
      this._client = createClient({
        socket: {
          host: config.redis.host,
          port: config.redis.port,
        },
        password: config.redis.password || undefined,
        database: config.redis.db,
      } as any);

      // Error handling
      this._client.on('error', error => {
        console.error('❌ Redis Client Error:', error);
      });

      this._client.on('connect', () => {
        console.log('🔄 Redis Client connecting...');
      });

      this._client.on('ready', () => {
        console.log('✅ Redis Client connected and ready');
      });

      this._client.on('end', () => {
        console.log('🔌 Redis Client connection ended');
      });

      this._client.on('reconnecting', () => {
        console.log('🔄 Redis Client reconnecting...');
      });

      await this._client.connect();
      return this._client;
    } catch (error) {
      console.error('❌ Redis connection failed:', error);
      throw error;
    }
  }

  public get client(): RedisClientType {
    if (!this._client || !this._client.isOpen) {
      throw new Error('Redis not connected. Call connect() first.');
    }
    return this._client;
  }

  public async disconnect(): Promise<void> {
    if (this._client && this._client.isOpen) {
      await this._client.quit();
      this._client = null;
      console.log('🔌 Redis disconnected');
    }
  }

  public async healthCheck(): Promise<boolean> {
    try {
      if (!this._client || !this._client.isOpen) {
        return false;
      }
      const result = await this._client.ping();
      return result === 'PONG';
    } catch (error) {
      console.error('Redis health check failed:', error);
      return false;
    }
  }

  // Utility methods for common operations
  public async set(key: string, value: string, ttl?: number): Promise<string | null> {
    const client = this.client;
    if (ttl) {
      return await client.setEx(key, ttl, value);
    }
    return await client.set(key, value);
  }

  public async get(key: string): Promise<string | null> {
    return await this.client.get(key);
  }

  public async del(key: string): Promise<number> {
    return await this.client.del(key);
  }

  public async exists(key: string): Promise<number> {
    return await this.client.exists(key);
  }

  public async setHash(key: string, field: string, value: string, ttl?: number): Promise<number> {
    const client = this.client;
    const result = await client.hSet(key, field, value);
    if (ttl) {
      await client.expire(key, ttl);
    }
    return result;
  }

  public async getHash(key: string, field: string): Promise<string | undefined> {
    return await this.client.hGet(key, field);
  }

  public async getAllHash(key: string): Promise<Record<string, string>> {
    return await this.client.hGetAll(key);
  }

  public async deleteHash(key: string, field: string): Promise<number> {
    return await this.client.hDel(key, field);
  }

  public async flushAll(): Promise<string> {
    return await this.client.flushAll();
  }
}

// Export singleton instance
export const redis = RedisConnection.getInstance();

// Export the client getter for direct use
export const getRedisClient = (): RedisClientType => redis.client;
