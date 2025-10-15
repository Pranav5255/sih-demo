#!/usr/bin/env node

/**
 * Health check script for Docker container
 * This script is used by Docker's HEALTHCHECK instruction
 */

import http from 'http';
import { config } from './config/env';

const options = {
  hostname: 'localhost',
  port: config.app.port,
  path: '/health',
  method: 'GET',
  timeout: config.monitoring.healthCheckTimeout,
};

const healthCheck = http.request(options, res => {
  if (res.statusCode === 200) {
    process.exit(0);
  } else {
    console.error(`Health check failed with status code: ${res.statusCode}`);
    process.exit(1);
  }
});

healthCheck.on('error', error => {
  console.error('Health check request failed:', error.message);
  process.exit(1);
});

healthCheck.on('timeout', () => {
  console.error('Health check request timed out');
  healthCheck.destroy();
  process.exit(1);
});

healthCheck.end();
