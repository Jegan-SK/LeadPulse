import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const databaseUrl =
    nodeEnv === 'test'
      ? process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
      : process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL (or TEST_DATABASE_URL in test mode) is required.');
  }

  const jwtSecret =
    process.env.JWT_SECRET ||
    (nodeEnv === 'test' ? 'leadpulse-test-secret-key-do-not-use-in-prod' : '');

  if (!jwtSecret) {
    throw new Error('JWT_SECRET is required.');
  }
  if (
    nodeEnv === 'production' &&
    (jwtSecret.length < 32 || jwtSecret.includes('replace-with-a-strong-random'))
  ) {
    throw new Error('JWT_SECRET must be a strong random secret (at least 32 characters) in production.');
  }

  const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT || 4000),
    nodeEnv,
    isTest: nodeEnv === 'test',
    isProduction: nodeEnv === 'production',
    databaseUrl,
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    corsOrigins,
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  };
}
