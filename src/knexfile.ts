import type { Knex } from 'knex';
import { config } from './config/env';

const knexConfig: { [key: string]: Knex.Config } = {
  development: {
    client: 'postgresql',
    connection: {
      host: config.database.host,
      port: config.database.port,
      database: config.database.name,
      user: config.database.user,
      password: config.database.password,
      // Connection-level optimizations
      application_name: 'powergrid-ticketing-dev',
      statement_timeout: 30000, // 30 seconds
      query_timeout: 30000,
      connectionTimeoutMillis: 10000,
    },
    pool: {
      min: config.database.pool.min || 2,
      max: config.database.pool.max || 20,
      acquireTimeoutMillis: config.database.connectionTimeout || 60000,
      createTimeoutMillis: 30000,
      destroyTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      reapIntervalMillis: 1000,
      createRetryIntervalMillis: 200,
      propagateCreateError: false,
      // Enhanced pool settings for better performance
      afterCreate: (conn: any, done: any) => {
        // Set connection-level optimizations
        conn.query(`
          SET statement_timeout = '30s';
          SET lock_timeout = '10s';
          SET idle_in_transaction_session_timeout = '60s';
        `, (err: any) => {
          done(err, conn);
        });
      },
    },
    migrations: {
      directory: '../database/migrations',
      tableName: 'knex_migrations',
      extension: 'ts',
    },
    seeds: {
      directory: '../database/seeds',
      extension: 'ts',
    },
    debug: config.app.isDevelopment,
    // Query optimization settings
    asyncStackTraces: config.app.isDevelopment,
    log: {
      warn(message: string) {
        console.warn('Knex Warning:', message);
      },
      error(message: string) {
        console.error('Knex Error:', message);
      },
      deprecate(message: string) {
        console.warn('Knex Deprecation:', message);
      },
      debug(message: string) {
        if (config.app.isDevelopment) {
          console.debug('Knex Debug:', message);
        }
      },
    },
  },

  test: {
    client: 'postgresql',
    connection: {
      host: config.database.host,
      port: config.database.port,
      database: `${config.database.name}_test`,
      user: config.database.user,
      password: config.database.password,
    },
    pool: {
      min: 1,
      max: 5,
    },
    migrations: {
      directory: '../database/migrations',
      tableName: 'knex_migrations',
      extension: 'ts',
    },
    seeds: {
      directory: '../database/seeds',
      extension: 'ts',
    },
  },

  production: {
    client: 'postgresql',
    connection: {
      host: config.database.host,
      port: config.database.port,
      database: config.database.name,
      user: config.database.user,
      password: config.database.password,
      ssl: { rejectUnauthorized: false },
      // Production connection optimizations
      application_name: 'powergrid-ticketing-prod',
      statement_timeout: 60000, // 60 seconds for production
      query_timeout: 60000,
      connectionTimeoutMillis: 15000,
    },
    pool: {
      min: config.database.pool.min || 5,
      max: config.database.pool.max || 50,
      acquireTimeoutMillis: config.database.connectionTimeout || 60000,
      createTimeoutMillis: 30000,
      destroyTimeoutMillis: 5000,
      idleTimeoutMillis: 300000, // 5 minutes in production
      reapIntervalMillis: 1000,
      createRetryIntervalMillis: 500,
      propagateCreateError: false,
      // Production pool optimizations
      afterCreate: (conn: any, done: any) => {
        conn.query(`
          SET statement_timeout = '60s';
          SET lock_timeout = '30s';
          SET idle_in_transaction_session_timeout = '300s';
          SET work_mem = '4MB';
          SET maintenance_work_mem = '64MB';
        `, (err: any) => {
          done(err, conn);
        });
      },
    },
    migrations: {
      directory: '../database/migrations',
      tableName: 'knex_migrations',
      extension: 'ts',
    },
    seeds: {
      directory: '../database/seeds',
      extension: 'ts',
    },
    // Production logging
    log: {
      warn(message: string) {
        console.warn('Knex Warning:', message);
      },
      error(message: string) {
        console.error('Knex Error:', message);
      },
      deprecate(message: string) {
        console.warn('Knex Deprecation:', message);
      },
    },
  },
};

export default knexConfig;
