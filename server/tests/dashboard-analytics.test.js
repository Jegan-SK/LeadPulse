import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { query } from '../src/config/db.js';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Dashboard Overview, Analytics & Demo Data Isolation', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('returns clean zeroed metrics when business has no leads', async () => {
    const { token } = await registerTestUser(app);

    const overview = await request(app)
      .get('/api/overview')
      .set('Authorization', `Bearer ${token}`);
    expect(overview.status).toBe(200);
    expect(overview.body.metrics.total_active_leads).toBe(0);

    const analytics = await request(app)
      .get('/api/analytics')
      .set('Authorization', `Bearer ${token}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.summary.total_leads).toBe(0);
    expect(analytics.body.summary.conversion_rate).toBe(0);
    expect(analytics.body.follow_up_trends).toHaveLength(6);
  });

  it('distinguishes real vs demo leads in analytics and allows deleting only demo data', async () => {
    const { token, business, user } = await registerTestUser(app);

    // Create 1 real converted lead
    await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Real Customer',
        source: 'Referral',
        status: 'converted',
        estimated_value: 1000,
      });

    // Insert 1 demo lead directly marked is_demo = TRUE
    await query(
      `INSERT INTO leads (business_id, created_by, name, source, status, estimated_value, is_demo)
       VALUES ($1, $2, 'Sample Demo Customer', 'WhatsApp', 'new', 500, TRUE)`,
      [business.id, user.id]
    );

    const allAnalytics = await request(app)
      .get('/api/analytics?scope=all')
      .set('Authorization', `Bearer ${token}`);
    expect(allAnalytics.body.summary.total_leads).toBe(2);
    expect(allAnalytics.body.summary.conversion_rate).toBe(50);
    expect(allAnalytics.body.data_composition).toEqual({ real_leads: 1, demo_leads: 1 });

    const realAnalytics = await request(app)
      .get('/api/analytics?scope=real')
      .set('Authorization', `Bearer ${token}`);
    expect(realAnalytics.body.summary.total_leads).toBe(1);
    expect(realAnalytics.body.summary.conversion_rate).toBe(100);

    // Delete demo data preserves the real lead
    const delDemo = await request(app)
      .delete('/api/business/demo-data')
      .set('Authorization', `Bearer ${token}`);
    expect(delDemo.status).toBe(200);
    expect(delDemo.body.deleted_leads_count).toBe(1);

    const afterDelete = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${token}`);
    expect(afterDelete.body.leads).toHaveLength(1);
    expect(afterDelete.body.leads[0].name).toBe('Real Customer');
  });
});
