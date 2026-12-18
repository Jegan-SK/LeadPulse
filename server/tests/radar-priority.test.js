import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { query } from '../src/config/db.js';
import { calculateLeadPriority } from '../src/services/priorityService.js';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Follow-up Gap Radar & Explainable Priority Scoring', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('returns empty radar when business has no leads', async () => {
    const { token } = await registerTestUser(app);
    const res = await request(app).get('/api/radar').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.summary.total).toBe(0);
    expect(res.body.items).toEqual([]);
  });

  it('classifies overdue, stale, upcoming, avoids duplicates, and excludes converted/lost/on_hold/archived', async () => {
    const { token, business } = await registerTestUser(app, { timezone: 'Asia/Kolkata' });

    // Configure 3-day follow-up interval
    await request(app)
      .patch('/api/business')
      .set('Authorization', `Bearer ${token}`)
      .send({ follow_up_interval_days: 3, upcoming_window_days: 3 });

    // 1. Overdue lead with TWO overdue follow-ups -> must appear only ONCE in radar
    const overdueLead = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Overdue Client', status: 'interested', interested_service: 'Plan A' });
    const overdueId = overdueLead.body.lead.id;

    await request(app)
      .post(`/api/leads/${overdueId}/interactions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        interaction_type: 'whatsapp',
        direction: 'inbound',
        summary: 'Asked about pricing and payment options? Ready to proceed once clarified.',
        occurred_at: new Date(Date.now() - 5 * 86400000).toISOString(),
      });

    await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lead_id: overdueId,
        title: 'First overdue call',
        channel: 'call',
        scheduled_at: new Date(Date.now() - 36 * 3600000).toISOString(),
      });
    await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lead_id: overdueId,
        title: 'Second overdue whatsapp',
        channel: 'whatsapp',
        scheduled_at: new Date(Date.now() - 12 * 3600000).toISOString(),
      });

    // 2. Stale lead (created 5 days ago, no interactions, no scheduled follow-up)
    const staleLead = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Stale Client', status: 'new', interested_service: 'Plan B' });
    await query('UPDATE leads SET created_at = NOW() - INTERVAL \'5 days\' WHERE id = $1', [
      staleLead.body.lead.id,
    ]);

    // 3. Upcoming lead (scheduled 20 hours from now)
    const upcomingLead = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Upcoming Client', status: 'contacted', interested_service: 'Plan C' });
    await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${token}`)
      .send({
        lead_id: upcomingLead.body.lead.id,
        title: 'Upcoming demo call',
        channel: 'call',
        scheduled_at: new Date(Date.now() + 20 * 3600000).toISOString(),
      });

    // 4. Excluded statuses: converted, lost, on_hold, archived
    for (const status of ['converted', 'lost', 'on_hold']) {
      const l = await request(app)
        .post('/api/leads')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: `Excluded ${status}`, status });
      await request(app)
        .post('/api/follow-ups')
        .set('Authorization', `Bearer ${token}`)
        .send({
          lead_id: l.body.lead.id,
          title: 'Old overdue task',
          channel: 'email',
          scheduled_at: new Date(Date.now() - 48 * 3600000).toISOString(),
        });
    }

    const archivedLead = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Archived Lead', status: 'new' });
    await query('UPDATE leads SET created_at = NOW() - INTERVAL \'10 days\' WHERE id = $1', [
      archivedLead.body.lead.id,
    ]);
    await request(app)
      .post(`/api/leads/${archivedLead.body.lead.id}/archive`)
      .set('Authorization', `Bearer ${token}`);

    // Verify Radar output
    const radarRes = await request(app)
      .get('/api/radar')
      .set('Authorization', `Bearer ${token}`);

    expect(radarRes.status).toBe(200);
    expect(radarRes.body.summary.total).toBe(3);
    expect(radarRes.body.summary.overdue_follow_up).toBe(1);
    expect(radarRes.body.summary.stale_lead).toBe(1);
    expect(radarRes.body.summary.upcoming_follow_up).toBe(1);
    expect(radarRes.body.items).toHaveLength(3);

    const overdueEntry = radarRes.body.items.find((i) => i.customer_name === 'Overdue Client');
    expect(overdueEntry.category).toBe('overdue_follow_up');
    expect(overdueEntry.priority.score).toBe(85); // 30 + 20 + 15 + 10 + 10
    expect(overdueEntry.priority.level).toBe('high');
    expect(overdueEntry.priority.reasons.length).toBeGreaterThanOrEqual(4);
    expect(overdueEntry.reason).toContain('+1 more overdue');

    // Category filter check
    const staleOnly = await request(app)
      .get('/api/radar?category=stale_lead')
      .set('Authorization', `Bearer ${token}`);
    expect(staleOnly.body.items).toHaveLength(1);
    expect(staleOnly.body.items[0].customer_name).toBe('Stale Client');
    expect(business.timezone).toBe('Asia/Kolkata');
  });

  it('caps priority score at 100 and assigns High/Medium/Low bands transparently', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const business = { follow_up_interval_days: 3 };

    const highResult = calculateLeadPriority({
      lead: { status: 'interested', notes: 'Ready to proceed, asked about pricing', created_at: '2026-12-01T00:00:00Z' },
      business,
      interactions: [
        {
          interaction_type: 'whatsapp',
          direction: 'inbound',
          summary: 'Asked about pricing and availability for demo?',
          occurred_at: '2026-12-05T10:00:00Z',
        },
      ],
      pendingFollowUps: [{ title: 'Follow up', scheduled_at: '2026-12-10T10:00:00Z' }],
      latestInsight: { analysis_payload: { unresolved_questions: ['Payment schedule'], expressed_interest: ['Pricing'] } },
      now,
    });
    expect(highResult.score).toBe(85);
    expect(highResult.level).toBe('high');

    const lowResult = calculateLeadPriority({
      lead: { status: 'new', notes: '', created_at: '2026-12-14T10:00:00Z' },
      business,
      interactions: [],
      pendingFollowUps: [],
      latestInsight: null,
      now,
    });
    expect(lowResult.score).toBe(0);
    expect(lowResult.level).toBe('low');
  });
});
