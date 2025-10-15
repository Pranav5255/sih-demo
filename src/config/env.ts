import dotenv from 'dotenv';
import Joi from 'joi';
import path from 'path';

// Load environment variables
dotenv.config();

// Environment validation schema
const envSchema = Joi.object({
  // Application
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().port().default(3000),
  API_VERSION: Joi.string().default('v1'),

  // Database
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_NAME: Joi.string().required(),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_POOL_MIN: Joi.number().min(1).default(2),
  DB_POOL_MAX: Joi.number().min(1).default(10),
  DB_CONNECTION_TIMEOUT: Joi.number().default(60000),

  // Redis
  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').default(''),
  REDIS_DB: Joi.number().min(0).default(0),
  REDIS_TTL: Joi.number().default(3600),

  // JWT
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('24h'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  // Security
  BCRYPT_ROUNDS: Joi.number().min(10).max(15).default(12),
  RATE_LIMIT_WINDOW_MS: Joi.number().default(900000), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: Joi.number().default(100),

  // External APIs
  OPENAI_API_KEY: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  OPENAI_MODEL: Joi.string().default('gpt-4'),
  OPENAI_MAX_TOKENS: Joi.number().default(1000),
  OPENAI_TEMPERATURE: Joi.number().min(0).max(2).default(0.7),

  // Email
  EMAIL_HOST: Joi.string().required(),
  EMAIL_PORT: Joi.number().port().default(587),
  EMAIL_USER: Joi.string().email().required(),
  EMAIL_PASSWORD: Joi.string().required(),
  EMAIL_FROM: Joi.string().email().required(),
  EMAIL_SECURE: Joi.boolean().default(false),

  // IMAP Email Monitoring
  IMAP_HOST: Joi.string().required(),
  IMAP_PORT: Joi.number().port().default(993),
  IMAP_USER: Joi.string().email().required(),
  IMAP_PASSWORD: Joi.string().required(),
  IMAP_TLS: Joi.boolean().default(true),
  IMAP_CONN_TIMEOUT: Joi.number().default(60000),
  IMAP_AUTH_TIMEOUT: Joi.number().default(5000),
  IMAP_KEEPALIVE: Joi.boolean().default(true),

  // GLPI Integration
  GLPI_BASE_URL: Joi.string().uri().required(),
  GLPI_API_TOKEN: Joi.string().required(),
  GLPI_USER_TOKEN: Joi.string().required(),

  // Solman Integration
  SOLMAN_BASE_URL: Joi.string().uri().required(),
  SOLMAN_USERNAME: Joi.string().required(),
  SOLMAN_PASSWORD: Joi.string().required(),

  // Logging
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly')
    .default('info'),
  LOG_FILE: Joi.string().default('logs/app.log'),
  LOG_MAX_SIZE: Joi.string().default('10m'),
  LOG_MAX_FILES: Joi.number().default(5),

  // Monitoring
  HEALTH_CHECK_TIMEOUT: Joi.number().default(5000),
  METRICS_ENABLED: Joi.boolean().default(true),
}).unknown();

// Validate environment variables
const { error, value: envVars } = envSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

// Export validated configuration
export const config = {
  app: {
    env: envVars.NODE_ENV as string,
    port: envVars.PORT as number,
    apiVersion: envVars.API_VERSION as string,
    isDevelopment: envVars.NODE_ENV === 'development',
    isProduction: envVars.NODE_ENV === 'production',
    isTest: envVars.NODE_ENV === 'test',
  },
  database: {
    host: envVars.DB_HOST as string,
    port: envVars.DB_PORT as number,
    name: envVars.DB_NAME as string,
    user: envVars.DB_USER as string,
    password: envVars.DB_PASSWORD as string,
    pool: {
      min: envVars.DB_POOL_MIN as number,
      max: envVars.DB_POOL_MAX as number,
    },
    connectionTimeout: envVars.DB_CONNECTION_TIMEOUT as number,
  },
  redis: {
    host: envVars.REDIS_HOST as string,
    port: envVars.REDIS_PORT as number,
    password: envVars.REDIS_PASSWORD as string,
    db: envVars.REDIS_DB as number,
    ttl: envVars.REDIS_TTL as number,
  },
  jwt: {
    secret: envVars.JWT_SECRET as string,
    expiresIn: envVars.JWT_EXPIRES_IN as string,
    refreshExpiresIn: envVars.JWT_REFRESH_EXPIRES_IN as string,
  },
  security: {
    bcryptRounds: envVars.BCRYPT_ROUNDS as number,
    rateLimit: {
      windowMs: envVars.RATE_LIMIT_WINDOW_MS as number,
      maxRequests: envVars.RATE_LIMIT_MAX_REQUESTS as number,
    },
  },
  openai: {
    apiKey: envVars.OPENAI_API_KEY as string,
    model: envVars.OPENAI_MODEL as string,
    maxTokens: envVars.OPENAI_MAX_TOKENS as number,
    temperature: envVars.OPENAI_TEMPERATURE as number,
  },
  email: {
    host: envVars.EMAIL_HOST as string,
    port: envVars.EMAIL_PORT as number,
    user: envVars.EMAIL_USER as string,
    password: envVars.EMAIL_PASSWORD as string,
    from: envVars.EMAIL_FROM as string,
    secure: envVars.EMAIL_SECURE as boolean,
  },
  imap: {
    host: envVars.IMAP_HOST as string,
    port: envVars.IMAP_PORT as number,
    user: envVars.IMAP_USER as string,
    password: envVars.IMAP_PASSWORD as string,
    tls: envVars.IMAP_TLS as boolean,
    connTimeout: envVars.IMAP_CONN_TIMEOUT as number,
    authTimeout: envVars.IMAP_AUTH_TIMEOUT as number,
    keepalive: envVars.IMAP_KEEPALIVE as boolean,
  },
  glpi: {
    baseUrl: envVars.GLPI_BASE_URL as string,
    apiToken: envVars.GLPI_API_TOKEN as string,
    userToken: envVars.GLPI_USER_TOKEN as string,
  },
  solman: {
    baseUrl: envVars.SOLMAN_BASE_URL as string,
    username: envVars.SOLMAN_USERNAME as string,
    password: envVars.SOLMAN_PASSWORD as string,
  },
  logging: {
    level: envVars.LOG_LEVEL as string,
    file: path.resolve(envVars.LOG_FILE as string),
    maxSize: envVars.LOG_MAX_SIZE as string,
    maxFiles: envVars.LOG_MAX_FILES as number,
  },
  monitoring: {
    healthCheckTimeout: envVars.HEALTH_CHECK_TIMEOUT as number,
    metricsEnabled: envVars.METRICS_ENABLED as boolean,
  },
} as const;

export type Config = typeof config;
