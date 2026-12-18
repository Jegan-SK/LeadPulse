import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Interactions & Follow-up Planner', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('records interactions chronologically and keeps them separate from follow-ups', async () => {
    const { token } = await registerTestUser(app);
    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Nadia Khan', interested_service: 'Coaching' });
    const leadId = leadRes.body.lead.id;

    // Older interaction inserted second to test chronological sorting
    await request(app)
      .post(`/api/leads/${leadId}/interactions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        interaction_type: 'whatsapp',
        direction: 'outbound',
        summary: 'Sent welcome message',
        occurred_at: '2026-12-10T10:00:00.000Z',
      });

    await request(app)
      .post(`/api/leads/${leadId}/interactions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        interaction_type: 'call',
        direction: 'inbound',
        summary: 'Customer called earlier with enquiry',
        occurred_at: '2026-12-08T09:00:00.000Z',
      });

    const detail = await request(app)
      .get(`/api/leads/${leadId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(detail.status).toBe(200);
    expect(detail.body.interactions).toHaveLength(2);
    expect(detail.body.interactions[0].interaction_type).toBe('call');
    expect(detail.body.interactions[1].interaction_type).toBe('whatsapp');
    expect(detail.body.follow_ups).toHaveLength(0);
  });

  it('validates follow-up creation, editing, completion (with interaction logging), and cancellation', async () => {
    const { token } = await registerTestUser(app);
    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Samir Rao', interested_service: 'Tax Advisory' });
    const leadId = leadRes.body.lead.id;

    // Missing scheduled_at fails validation
    const missingDate = await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${token}`)
      .send({ lead_id: leadId, title: 'No date', channel: 'call' });
    expect(missingDate.status).toBe(400);

    // Create two follow-ups
    const fu1 = await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lead_id: leadId,
        title: 'Send quote',
        channel: 'email',
        scheduled_at: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(fu1.status).toBe(201);
    const fu1Id = fu1.body.follow_up.id;

    const fu2 = await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lead_id: leadId,
        title: 'Backup call',
        channel: 'call',
        scheduled_at: new Date(Date.now() + 172800000).toISOString(),
      });
    const fu2Id = fu2.body.follow_up.id;

    // Edit fu1
    const editRes = await request(app)
      .patch(`/api/follow-ups/${fu1Id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Send updated quote', channel: 'whatsapp' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.follow_up.title).toBe('Send updated quote');

    // Complete fu1 with outcome and log_interaction=true
    const completeRes = await request(app)
      .post(`/api/follow-ups/${fu1Id}/complete`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'Sent quote via WhatsApp; customer reviewing.', log_interaction: true });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.follow_up.status).toBe('completed');
    expect(completeRes.body.interaction).toBeTruthy();

    // Completing again is rejected with 409
    const duplicateComplete = await request(app)
      .post(`/api/follow-ups/${fu1Id}/complete`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'Duplicate' });
    expect(duplicateComplete.status).toBe(409);

    // Cancel fu2
    const cancelRes = await request(app)
      .post(`/api/follow-ups/${fu2Id}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'No longer needed after WhatsApp quote' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.follow_up.status).toBe('cancelled');
  });
});
