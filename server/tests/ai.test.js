import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import { setAiGeneratorForTesting } from '../src/services/aiService.js';
import { redactSensitive } from '../src/utils/logger.js';
import { getTestApp, registerTestUser, resetDatabase, teardownTestDb } from './helpers.js';

describe('Gemini AI Integration, Schema Validation & Fallback Handling', () => {
  const app = getTestApp();

  beforeEach(async () => {
    await resetDatabase();
    setAiGeneratorForTesting(null);
  });

  afterEach(() => {
    setAiGeneratorForTesting(null);
    delete process.env.GEMINI_API_KEY;
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('uses graceful non-AI fallback when GEMINI_API_KEY is missing without fabricating facts', async () => {
    delete process.env.GEMINI_API_KEY;
    const { token } = await registerTestUser(app);

    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Fresh Lead', interested_service: 'Consulting' });
    const leadId = leadRes.body.lead.id;

    const statusRes = await request(app)
      .get('/api/ai/status')
      .set('Authorization', `Bearer ${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.configured).toBe(false);
    expect(statusRes.body.mode).toBe('fallback');

    const analyzeRes = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(analyzeRes.status).toBe(201);
    expect(analyzeRes.body.insight.is_fallback).toBe(true);
    expect(analyzeRes.body.insight.analysis_payload.customer_summary).toContain('Insufficient interaction history');

    const draftRes = await request(app)
      .post(`/api/ai/leads/${leadId}/draft`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tone: 'concise', channel: 'email' });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.insight.is_fallback).toBe(true);
    expect(draftRes.body.insight.analysis_payload.channel).toBe('email');
    expect(draftRes.body.insight.analysis_payload.tone).toBe('concise');
  });

  it('validates and persists structured Gemini responses and records manually sent messages', async () => {
    const { token } = await registerTestUser(app);
    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Arun Verma', interested_service: 'Automation' });
    const leadId = leadRes.body.lead.id;

    await request(app)
      .post(`/api/leads/${leadId}/interactions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        interaction_type: 'whatsapp',
        direction: 'inbound',
        summary: 'Asked about pricing and payment options.',
      });

    setAiGeneratorForTesting(async () =>
      JSON.stringify({
        customer_summary: 'Customer enquired about Automation pricing and payment options.',
        expressed_interest: ['Asked about Automation pricing'],
        objections: [],
        unresolved_questions: ['Payment options'],
        interaction_patterns: ['Single inbound WhatsApp enquiry awaiting answer'],
        recommended_action: 'answer_question',
        recommended_channel: 'whatsapp',
        reason: 'Customer has not received payment options.',
        message_draft: 'Hi Arun, here are the payment options for our Automation service.',
        confidence_note: 'Based strictly on recorded WhatsApp enquiry.',
      })
    );

    const res = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(201);
    expect(res.body.insight.is_fallback).toBe(false);
    expect(res.body.insight.analysis_payload.unresolved_questions).toEqual(['Payment options']);

    // Record manually sent follow-up message
    const sentRes = await request(app)
      .post(`/api/ai/leads/${leadId}/record-sent`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        channel: 'whatsapp',
        message: 'Hi Arun, here are the payment options for our Automation service.',
      });
    expect(sentRes.status).toBe(201);
    expect(sentRes.body.interaction.direction).toBe('outbound');
  });

  it('rejects malformed or schema-invalid AI responses with 502 without persisting', async () => {
    const { token } = await registerTestUser(app);
    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test Lead' });
    const leadId = leadRes.body.lead.id;

    // Malformed JSON
    setAiGeneratorForTesting(async () => '{not valid json');
    const badJson = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(badJson.status).toBe(502);
    expect(badJson.body.error.code).toBe('AI_INVALID_RESPONSE');

    // Valid JSON, invalid schema
    setAiGeneratorForTesting(async () =>
      JSON.stringify({
        customer_summary: 'Incomplete',
        recommended_action: 'invalid_enum_value',
      })
    );
    const badSchema = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(badSchema.status).toBe(502);

    // Ensure nothing invalid was saved
    const insightsList = await request(app)
      .get('/api/ai/insights')
      .set('Authorization', `Bearer ${token}`);
    expect(insightsList.body.insights).toHaveLength(0);
  });

  it('handles Gemini API rate limits (429) and outages (503) cleanly', async () => {
    const { token } = await registerTestUser(app);
    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Rate Limit Lead' });
    const leadId = leadRes.body.lead.id;

    setAiGeneratorForTesting(async () => {
      const err = new Error('RESOURCE_EXHAUSTED: Rate limit exceeded');
      err.status = 429;
      throw err;
    });
    const rateLimited = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body.error.code).toBe('AI_RATE_LIMITED');

    setAiGeneratorForTesting(async () => {
      throw new Error('Upstream network timeout');
    });
    const unavailable = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(unavailable.status).toBe(503);
    expect(unavailable.body.error.code).toBe('AI_UNAVAILABLE');

    setAiGeneratorForTesting(async () => {
      const err = new Error('Gemini API request timed out.');
      err.status = 504;
      throw err;
    });
    const timedOut = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(timedOut.status).toBe(503);
    expect(timedOut.body.error.code).toBe('AI_UNAVAILABLE');
  });

  it('accepts fenced JSON from Gemini, validates /api/ai/insights query, and redacts secrets in logs', async () => {
    const { token } = await registerTestUser(app);
    const leadRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Fenced Output Lead', interested_service: 'Audit' });
    const leadId = leadRes.body.lead.id;

    setAiGeneratorForTesting(async () =>
      [
        '```json',
        JSON.stringify({
          customer_summary: 'Lead interested in Audit.',
          expressed_interest: ['Audit'],
          objections: [],
          unresolved_questions: [],
          interaction_patterns: ['Initial lead created'],
          recommended_action: 'collect_initial_details',
          recommended_channel: 'email',
          reason: 'No interactions logged yet.',
          message_draft: 'Hi there, thanks for reaching out about our Audit service.',
          confidence_note: 'Based on lead record only.',
        }),
        '```',
      ].join('\n')
    );

    const res = await request(app)
      .post(`/api/ai/leads/${leadId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.insight.analysis_payload.customer_summary).toBe('Lead interested in Audit.');

    const invalidQuery = await request(app)
      .get('/api/ai/insights?lead_id=not-a-uuid')
      .set('Authorization', `Bearer ${token}`);
    expect(invalidQuery.status).toBe(400);

    const dummyKey = ['AIza', 'SyDummySecretValue1234567890'].join('');
    const scrubbed = redactSensitive({
      apiKey: 'secret',
      message: `Failed calling https://example.com?key=${dummyKey} with Bearer tok_12345`,
    });
    expect(scrubbed.apiKey).toBe('[REDACTED]');
    expect(scrubbed.message).not.toContain(dummyKey);
    expect(scrubbed.message).not.toContain('tok_12345');
  });
});
