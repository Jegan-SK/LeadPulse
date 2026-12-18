import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Business-Level Data Isolation & Authorization', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('prevents User B from reading, modifying, or acting on Business A records', async () => {
    const userA = await registerTestUser(app, { business_name: 'Alpha Co' });
    const userB = await registerTestUser(app, { business_name: 'Beta Co' });

    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Confidential Client',
        email: 'secret@client.example.com',
        interested_service: 'Audit',
        estimated_value: 5000,
      });
    expect(leadRes.status).toBe(201);
    const leadAId = leadRes.body.lead.id;

    const fuRes = await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        lead_id: leadAId,
        title: 'Call confidential client',
        channel: 'call',
        scheduled_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
    expect(fuRes.status).toBe(201);
    const followUpAId = fuRes.body.follow_up.id;

    // User B tries to read Business A lead
    const readAsB = await request(app)
      .get(`/api/leads/${leadAId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(readAsB.status).toBe(404);

    // User B tries to forge X-Business-Id header to access Business A
    const forgedHeader = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${userB.token}`)
      .set('X-Business-Id', userA.business.id);
    expect(forgedHeader.status).toBe(403);
    expect(forgedHeader.body.error.code).toBe('FORBIDDEN_BUSINESS');

    // User B tries to log interaction on Business A lead
    const ixAsB = await request(app)
      .post(`/api/leads/${leadAId}/interactions`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ interaction_type: 'call', direction: 'outbound', summary: 'Cross-tenant attempt' });
    expect(ixAsB.status).toBe(404);

    // User B tries to complete Business A follow-up
    const fuAsB = await request(app)
      .post(`/api/follow-ups/${followUpAId}/complete`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ outcome: 'Attempted cross-tenant completion' });
    expect(fuAsB.status).toBe(404);

    // User B tries to run AI analysis on Business A lead
    const aiAsB = await request(app)
      .post(`/api/ai/leads/${leadAId}/analyze`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(aiAsB.status).toBe(404);

    // User B's list and radar are completely empty
    const listB = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.leads).toHaveLength(0);
  });
});
