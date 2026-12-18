import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { closePool, query } from './config/db.js';
import { logger } from './utils/logger.js';

const env = getEnv();
const app = createApp();

let server;

async function start() {
  await query('SELECT 1');
  server = app.listen(env.port, () => {
    logger.info(`LeadPulse API listening on port ${env.port}`, {
      env: env.nodeEnv,
      aiMode: env.geminiApiKey ? 'gemini' : 'fallback',
    });
  });
}

async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closePool();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch((err) => {
  logger.error('Failed to start LeadPulse API', { errorMessage: err.message });
  process.exit(1);
});
