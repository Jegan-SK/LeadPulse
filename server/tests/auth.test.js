import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Authentication & Business Profile', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('registers a user, creates an initial business, and returns JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      full_name: 'Maya Lin',
      email: 'Maya.Lin@Example.com',
      password: 'SecurePassword99!',
      business_name: 'Lin Studio',
      industry: 'Design',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user.email).toBe('maya.lin@example.com');
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.business.name).toBe('Lin Studio');
    expect(res.body.business.timezone).toBe('Asia/Kolkata');
  });

  it('rejects case-insensitive duplicate email registration with 409', async () => {
    await registerTestUser(app, { email: 'alice@example.com' });
    const dup = await request(app).post('/api/auth/register').send({
      full_name: 'Alice Two',
      email: 'ALICE@example.com',
      password: 'SecurePassword99!',
      business_name: 'Other Biz',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('rejects empty or invalid registration forms with 400', async () => {
    const res = await request(app).post('/api/auth/register').send({
      full_name: '',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    const { credentials } = await registerTestUser(app, {
      email: 'bob@example.com',
      password: 'CorrectPassword1!',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: credentials.email,
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const okLogin = await request(app).post('/api/auth/login').send({
      email: 'BOB@example.com',
      password: credentials.password,
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.token).toBeTypeOf('string');
    expect(okLogin.body.business).toBeTruthy();
  });

  it('protects /api/auth/me and business settings against missing or invalid tokens', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/business')
      .set('Authorization', 'Bearer not.a.real.jwt');
    expect(badToken.status).toBe(401);

    const { token } = await registerTestUser(app);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBeTypeOf('string');
    expect(me.body.business.id).toBeTypeOf('string');
  });

  it('updates business profile settings with timezone and follow-up interval validation', async () => {
    const { token } = await registerTestUser(app);

    const badTz = await request(app)
      .patch('/api/business')
      .set('Authorization', `Bearer ${token}`)
      .send({ timezone: 'Mars/Olympus_Mons' });
    expect(badTz.status).toBe(400);

    const updated = await request(app)
      .patch('/api/business')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Updated Advisory',
        preferred_tone: 'concise',
        follow_up_interval_days: 5,
        timezone: 'America/New_York',
      });

    expect(updated.status).toBe(200);
    expect(updated.body.business.name).toBe('Updated Advisory');
    expect(updated.body.business.preferred_tone).toBe('concise');
    expect(updated.body.business.follow_up_interval_days).toBe(5);
    expect(updated.body.business.timezone).toBe('America/New_York');
  });
});
