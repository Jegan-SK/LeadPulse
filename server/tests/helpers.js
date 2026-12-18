import request from 'supertest';
import { createApp } from '../src/app.js';
import { query, closePool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { getEnv } from '../src/config/env.js';

let migrated = false;

export async function ensureTestDbReady() {
  if (!migrated) {
    const env = getEnv();
    await runMigrations(env.databaseUrl);
    migrated = true;
  }
}

export async function resetDatabase() {
  await ensureTestDbReady();
  await query(`
    TRUNCATE TABLE
      ai_insights,
      follow_ups,
      interactions,
      leads,
      business_memberships,
      businesses,
      users
    RESTART IDENTITY CASCADE
  `);
}

export async function teardownTestDb() {
  await closePool();
}

export function getTestApp() {
  return createApp();
}

export async function registerTestUser(app, overrides = {}) {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = {
    full_name: overrides.full_name || `Owner ${unique}`,
    email: overrides.email || `owner-${unique}@example.com`,
    password: overrides.password || 'StrongPass123!',
    business_name: overrides.business_name || `Business ${unique}`,
    industry: overrides.industry || 'Consulting',
    timezone: overrides.timezone || 'UTC',
    currency: overrides.currency || 'USD',
  };

  const res = await request(app).post('/api/auth/register').send(payload);
  return {
    res,
    token: res.body.token,
    user: res.body.user,
    business: res.body.business,
    credentials: { email: payload.email, password: payload.password },
  };
}
