import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { query } from '../src/config/db.js';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Security, Authorization, Validation & Leak Prevention', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('enforces cross-business isolation across all lead, interaction, follow-up, and AI endpoints', async () => {
    const userA = await registerTestUser(app, { business_name: 'Alpha Co' });
    const userB = await registerTestUser(app, { business_name: 'Beta Co' });

    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Private Lead', email: 'private@example.com', estimated_value: 9000 });
    const leadAId = leadRes.body.lead.id;

    const ixRes = await request(app)
      .post(`/api/leads/${leadAId}/interactions`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ interaction_type: 'whatsapp', direction: 'inbound', summary: 'Private inquiry' });
    const ixAId = ixRes.body.interaction.id;

    const fuRes = await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        lead_id: leadAId,
        title: 'Private task',
        channel: 'call',
        scheduled_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
    const fuAId = fuRes.body.follow_up.id;

    // Cross-tenant attempts by User B against Business A resource IDs
    const attempts = [
      request(app).get(`/api/leads/${leadAId}`).set('Authorization', `Bearer ${userB.token}`),
      request(app).patch(`/api/leads/${leadAId}`).set('Authorization', `Bearer ${userB.token}`).send({ status: 'lost' }),
      request(app).post(`/api/leads/${leadAId}/archive`).set('Authorization', `Bearer ${userB.token}`),
      request(app).post(`/api/leads/${leadAId}/restore`).set('Authorization', `Bearer ${userB.token}`),
      request(app).get(`/api/leads/${leadAId}/interactions`).set('Authorization', `Bearer ${userB.token}`),
      request(app).delete(`/api/interactions/${ixAId}`).set('Authorization', `Bearer ${userB.token}`),
      request(app).patch(`/api/follow-ups/${fuAId}`).set('Authorization', `Bearer ${userB.token}`).send({ title: 'Hijack' }),
      request(app).post(`/api/follow-ups/${fuAId}/cancel`).set('Authorization', `Bearer ${userB.token}`).send({}),
      request(app).post(`/api/ai/leads/${leadAId}/draft`).set('Authorization', `Bearer ${userB.token}`).send({}),
      request(app).post(`/api/ai/leads/${leadAId}/record-sent`).set('Authorization', `Bearer ${userB.token}`).send({ channel: 'email', message: 'Spoof' }),
    ];

    const responses = await Promise.all(attempts);
    for (const r of responses) {
      expect(r.status).toBe(404);
    }

    // Filtered list endpoints scoped to User A's lead ID return empty for User B
    const fuFilterB = await request(app)
      .get(`/api/follow-ups?lead_id=${leadAId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(fuFilterB.status).toBe(200);
    expect(fuFilterB.body.follow_ups).toHaveLength(0);

    const aiFilterB = await request(app)
      .get(`/api/ai/insights?lead_id=${leadAId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(aiFilterB.status).toBe(200);
    expect(aiFilterB.body.insights).toHaveLength(0);

    // Manipulated X-Business-Id headers (forged UUID, malformed, empty) are rejected with 403
    for (const badHeader of [userA.business.id, 'not-a-uuid', '']) {
      const res = await request(app)
        .get('/api/leads')
        .set('Authorization', `Bearer ${userB.token}`)
        .set('X-Business-Id', badHeader);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN_BUSINESS');
    }
  });

  it('restricts workspace settings mutation and demo deletion to business owners', async () => {
    const owner = await registerTestUser(app, { business_name: 'Owner Studio' });
    const member = await registerTestUser(app, { business_name: 'Member Own Studio' });

    await query(
      `INSERT INTO business_memberships (business_id, user_id, role)
       VALUES ($1, $2, 'member')`,
      [owner.business.id, member.user.id]
    );

    // Member can read business when passing X-Business-Id
    const readRes = await request(app)
      .get('/api/business')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Business-Id', owner.business.id);
    expect(readRes.status).toBe(200);

    // Member cannot update business settings or delete demo data
    const patchRes = await request(app)
      .patch('/api/business')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Business-Id', owner.business.id)
      .send({ name: 'Hijacked Name' });
    expect(patchRes.status).toBe(403);
    expect(patchRes.body.error.code).toBe('OWNER_REQUIRED');

    const delRes = await request(app)
      .delete('/api/business/demo-data')
      .set('Authorization', `Bearer ${member.token}`)
      .set('X-Business-Id', owner.business.id);
    expect(delRes.status).toBe(403);
    expect(delRes.body.error.code).toBe('OWNER_REQUIRED');
  });

  it('rejects forged, malformed, and alg=none JWTs and never leaks sensitive fields', async () => {
    const userA = await registerTestUser(app);

    const forgedToken = jwt.sign({ sub: userA.user.id, email: userA.user.email }, 'wrong-secret', {
      algorithm: 'HS256',
    });
    const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const unsignedPayload = Buffer.from(JSON.stringify({ sub: userA.user.id })).toString('base64url');
    const noneToken = `${unsignedHeader}.${unsignedPayload}.`;

    for (const badToken of [forgedToken, noneToken, 'not.a.jwt']) {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${badToken}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    }

    // Ensure password_hash / secrets never appear in auth, business, ai status, or health responses
    const [meRes, bizRes, aiStatusRes, healthRes] = await Promise.all([
      request(app).get('/api/auth/me').set('Authorization', `Bearer ${userA.token}`),
      request(app).get('/api/business').set('Authorization', `Bearer ${userA.token}`),
      request(app).get('/api/ai/status').set('Authorization', `Bearer ${userA.token}`),
      request(app).get('/api/health'),
    ]);

    for (const res of [meRes, bizRes, aiStatusRes, healthRes]) {
      const bodyStr = JSON.stringify(res.body);
      expect(bodyStr).not.toContain('password_hash');
      expect(bodyStr).not.toContain('jwtSecret');
      expect(bodyStr).not.toContain('geminiApiKey');
    }
  });

  it('returns 400 for malformed JSON bodies and invalid radar queries, and 403 for disallowed CORS origins', async () => {
    const { token } = await registerTestUser(app);

    const badJson = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{"name": "broken');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    const badRadar = await request(app)
      .get('/api/radar?category=invalid_category')
      .set('Authorization', `Bearer ${token}`);
    expect(badRadar.status).toBe(400);
    expect(badRadar.body.error.code).toBe('VALIDATION_ERROR');

    const badCors = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(badCors.status).toBe(403);
    expect(badCors.body.error.code).toBe('CORS_FORBIDDEN');
  });
});
