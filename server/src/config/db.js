import pg from 'pg';
import { getEnv } from './env.js';

const { Pool } = pg;

let poolInstance = null;

export function getPool() {
  if (!poolInstance) {
    const env = getEnv();
    const useSsl =
      env.databaseUrl.includes('sslmode=require') ||
      (env.isProduction && !env.databaseUrl.includes('127.0.0.1') && !env.databaseUrl.includes('localhost'));

    poolInstance = new Pool({
      connectionString: env.databaseUrl,
      max: env.isTest ? 5 : 15,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });
  }
  return poolInstance;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function withTransaction(callback) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
