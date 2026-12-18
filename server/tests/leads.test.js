import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Lead Management CRUD & Boundary Cases', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('handles empty lead list gracefully', async () => {
    const { token } = await registerTestUser(app);
    const res = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.leads).toEqual([]);
    expect(res.body.pagination.total).toBe(0);
  });

  it('rejects empty name and negative estimated_value', async () => {
    const { token } = await registerTestUser(app);

    const emptyRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '   ' });
    expect(emptyRes.status).toBe(400);

    const negativeValRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Valid Name', estimated_value: -100 });
    expect(negativeValRes.status).toBe(400);
  });

  it('supports create, search, filter, update, status transition, archive, and restore', async () => {
    const { token } = await registerTestUser(app);

    const create1 = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Kiran Patel',
        email: 'kiran@example.com',
        phone: '+91-90000-11111',
        source: 'WhatsApp',
        interested_service: 'Website Redesign',
        notes: 'Looking for launch in 3 weeks',
        status: 'new',
        estimated_value: 2500,
      });
    expect(create1.status).toBe(201);
    const leadId = create1.body.lead.id;

    await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Elena Rostova',
        source: 'Referral',
        interested_service: 'SEO Retainer',
        status: 'interested',
        estimated_value: 1500,
      });

    // Search & filter
    const searchRes = await request(app)
      .get('/api/leads?search=Kiran&status=new')
      .set('Authorization', `Bearer ${token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.leads).toHaveLength(1);
    expect(searchRes.body.leads[0].name).toBe('Kiran Patel');

    // Update lead & status (partial PATCH must preserve existing email/phone)
    const updateRes = await request(app)
      .patch(`/api/leads/${leadId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'interested', estimated_value: 3200 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.lead.status).toBe('interested');
    expect(updateRes.body.lead.estimated_value).toBe(3200);
    expect(updateRes.body.lead.email).toBe('kiran@example.com');
    expect(updateRes.body.lead.phone).toBe('+91-90000-11111');

    // Empty PATCH returns 400; clearing email to '' sets email=null while keeping phone
    const emptyPatch = await request(app)
      .patch(`/api/leads/${leadId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(emptyPatch.status).toBe(400);

    const clearEmailRes = await request(app)
      .patch(`/api/leads/${leadId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ email: '' });
    expect(clearEmailRes.status).toBe(200);
    expect(clearEmailRes.body.lead.email).toBeNull();
    expect(clearEmailRes.body.lead.phone).toBe('+91-90000-11111');

    // Archive lead
    const archiveRes = await request(app)
      .post(`/api/leads/${leadId}/archive`)
      .set('Authorization', `Bearer ${token}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.lead.archived_at).toBeTruthy();

    // Active list excludes archived lead
    const activeList = await request(app)
      .get('/api/leads?archived=active')
      .set('Authorization', `Bearer ${token}`);
    expect(activeList.body.leads).toHaveLength(1);
    expect(activeList.body.leads[0].name).toBe('Elena Rostova');

    // Archived list includes archived lead
    const archivedList = await request(app)
      .get('/api/leads?archived=archived')
      .set('Authorization', `Bearer ${token}`);
    expect(archivedList.body.leads).toHaveLength(1);
    expect(archivedList.body.leads[0].id).toBe(leadId);

    // Restore lead
    const restoreRes = await request(app)
      .post(`/api/leads/${leadId}/restore`)
      .set('Authorization', `Bearer ${token}`);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.lead.archived_at).toBeNull();
  });
});
