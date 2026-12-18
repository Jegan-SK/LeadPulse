import { GoogleGenAI, Type } from '@google/genai';
import { getEnv } from '../config/env.js';
import { query } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { formatDurationFromMs, formatInTimezone } from '../utils/timezone.js';
import { aiAnalysisSchema, aiMessageDraftSchema, RECOMMENDED_ACTIONS } from '../validators/aiValidators.js';
import { TONE_VALUES } from '../validators/businessValidators.js';
import { FOLLOW_UP_CHANNELS } from '../validators/followUpValidators.js';

let customGeneratorOverride = null;

/**
 * Allows automated tests to inject a deterministic Gemini response/error simulator.
 */
export function setAiGeneratorForTesting(fn) {
  customGeneratorOverride = fn;
}

export function getAiStatus() {
  const env = getEnv();
  return {
    configured: Boolean(env.geminiApiKey),
    model: env.geminiModel,
    mode: env.geminiApiKey ? 'gemini' : 'fallback',
  };
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    customer_summary: { type: Type.STRING },
    expressed_interest: { type: Type.ARRAY, items: { type: Type.STRING } },
    objections: { type: Type.ARRAY, items: { type: Type.STRING } },
    unresolved_questions: { type: Type.ARRAY, items: { type: Type.STRING } },
    interaction_patterns: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommended_action: { type: Type.STRING, enum: RECOMMENDED_ACTIONS },
    recommended_channel: { type: Type.STRING, enum: FOLLOW_UP_CHANNELS },
    reason: { type: Type.STRING },
    message_draft: { type: Type.STRING },
    confidence_note: { type: Type.STRING },
  },
  required: [
    'customer_summary',
    'expressed_interest',
    'objections',
    'unresolved_questions',
    'interaction_patterns',
    'recommended_action',
    'recommended_channel',
    'reason',
    'message_draft',
    'confidence_note',
  ],
};

const DRAFT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    subject: { type: Type.STRING },
    message_draft: { type: Type.STRING },
    channel: { type: Type.STRING, enum: FOLLOW_UP_CHANNELS },
    tone: { type: Type.STRING, enum: TONE_VALUES },
    rationale: { type: Type.STRING },
  },
  required: ['subject', 'message_draft', 'channel', 'tone', 'rationale'],
};

const GEMINI_TIMEOUT_MS = 30000;

function parseJsonResponse(rawText) {
  if (rawText !== null && typeof rawText === 'object') {
    return rawText;
  }
  if (typeof rawText !== 'string') {
    throw new Error('Empty or non-string AI response.');
  }
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!stripped) {
    throw new Error('Empty AI JSON response.');
  }
  return JSON.parse(stripped);
}

async function invokeGeminiWithTimeout(ai, model, prompt, systemInstruction, responseSchema) {
  let timeoutId;
  try {
    const generatePromise = ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        const timeoutErr = new Error('Gemini API request timed out.');
        timeoutErr.status = 504;
        reject(timeoutErr);
      }, GEMINI_TIMEOUT_MS);
    });

    const response = await Promise.race([generatePromise, timeoutPromise]);
    return response.text;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function callGeminiStructured({ systemInstruction, prompt, responseSchema }) {
  if (customGeneratorOverride) {
    return customGeneratorOverride({ systemInstruction, prompt, responseSchema });
  }

  const env = getEnv();
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });

  try {
    return await invokeGeminiWithTimeout(ai, env.geminiModel, prompt, systemInstruction, responseSchema);
  } catch (err) {
    const status = err?.status || err?.statusCode || err?.code;
    if (status === 503) {
      await new Promise((r) => setTimeout(r, 1000));
      return invokeGeminiWithTimeout(ai, env.geminiModel, prompt, systemInstruction, responseSchema);
    }
    throw err;
  }
}

function mapGeminiError(err) {
  if (err instanceof AppError) return err;
  const status = err?.status || err?.statusCode || err?.code;
  const msg = String(err?.message || '');

  if (status === 429 || /rate\s*limit|quota|resource_exhausted/i.test(msg)) {
    return new AppError(
      429,
      'AI_RATE_LIMITED',
      'Gemini API rate limit reached. Please wait a moment before trying again.'
    );
  }
  return new AppError(
    503,
    'AI_UNAVAILABLE',
    'Gemini AI service is currently unavailable. Please try again later.'
  );
}

function buildLeadContextBundle(business, lead, interactions, followUps) {
  const timezone = business.timezone || 'UTC';
  const sortedInteractions = [...interactions].sort(
    (a, b) => new Date(a.occurred_at) - new Date(b.occurred_at)
  );
  const pendingFollowUps = followUps.filter((f) => f.status === 'pending');

  return {
    business: {
      name: business.name,
      industry: business.industry || 'Not specified',
      description: business.description || 'Not specified',
      preferred_tone: business.preferred_tone,
      timezone,
      follow_up_interval_days: business.follow_up_interval_days,
    },
    lead: {
      name: lead.name,
      status: lead.status,
      source: lead.source,
      interested_service: lead.interested_service || 'Not specified',
      notes: lead.notes || 'None recorded',
      created_at: formatInTimezone(lead.created_at, timezone),
    },
    interactions: sortedInteractions.map((ix) => ({
      type: ix.interaction_type,
      direction: ix.direction,
      occurred_at: formatInTimezone(ix.occurred_at, timezone),
      summary: ix.summary,
    })),
    pending_follow_ups: pendingFollowUps.map((fu) => ({
      title: fu.title,
      channel: fu.channel,
      scheduled_at: formatInTimezone(fu.scheduled_at, timezone),
      overdue: new Date(fu.scheduled_at).getTime() < Date.now(),
    })),
  };
}

function buildFallbackAnalysis(business, lead, interactions, followUps) {
  const sorted = [...interactions].sort(
    (a, b) => new Date(a.occurred_at) - new Date(b.occurred_at)
  );
  const lastIx = sorted[sorted.length - 1] || null;
  const overdue = followUps.find(
    (f) => f.status === 'pending' && new Date(f.scheduled_at).getTime() < Date.now()
  );

  const combinedText = [lead.notes || '', ...sorted.map((i) => i.summary || '')].join(' ');
  const expressedInterest = [];
  const unresolvedQuestions = [];
  const objections = [];
  const patterns = [];

  if (sorted.length === 0) {
    return {
      customer_summary: `Insufficient interaction history for ${lead.name}. Lead is marked as "${lead.status}" for ${lead.interested_service || 'an unspecified service'}.`,
      expressed_interest: ['Insufficient information — no customer interactions recorded yet'],
      objections: [],
      unresolved_questions: ['Insufficient information — initial discovery needed'],
      interaction_patterns: ['No interactions have been logged yet.'],
      recommended_action: 'collect_initial_details',
      recommended_channel: lead.phone ? 'whatsapp' : 'email',
      reason: 'Fallback rule-based summary (GEMINI_API_KEY not configured): no interaction history exists, so initial outreach is recommended to confirm requirements.',
      message_draft: `Hi ${lead.name}, thank you for connecting with ${business.name}${lead.interested_service ? ` regarding ${lead.interested_service}` : ''}. Could you share a bit more about what you are looking for and a good time for a quick chat?`,
      confidence_note: 'Generated by deterministic non-AI fallback because GEMINI_API_KEY is not configured. No facts were invented.',
    };
  }

  if (/\b(pric(e|ing)|quote|cost|fee|package)\b/i.test(combinedText)) {
    expressedInterest.push('Mentioned pricing or package details in recorded history');
  }
  if (/\b(demo|trial|walkthrough)\b/i.test(combinedText)) {
    expressedInterest.push('Requested or discussed a demo/walkthrough');
  }
  if (expressedInterest.length === 0 && lead.interested_service) {
    expressedInterest.push(`Enquired about ${lead.interested_service}`);
  }

  if (/\b(budget|expensive|costly|price\s+concern|cheaper)\b/i.test(combinedText)) {
    objections.push('Recorded notes/messages mention budget or pricing considerations');
  }

  const lastInbound = [...sorted].reverse().find((i) => i.direction === 'inbound');
  if (lastInbound && /(\?|\basked\b|\bwhether\b|\boption)/i.test(lastInbound.summary)) {
    unresolvedQuestions.push(`From ${lastInbound.interaction_type}: "${lastInbound.summary.slice(0, 140)}"`);
  }

  if (lastIx) {
    const gap = formatDurationFromMs(Date.now() - new Date(lastIx.occurred_at).getTime());
    patterns.push(`${sorted.length} interaction(s) recorded; latest was ${lastIx.direction} ${lastIx.interaction_type} ${gap} ago.`);
  }
  if (overdue) {
    patterns.push(`Pending follow-up "${overdue.title}" is currently overdue.`);
  }

  const preferredChannel = overdue?.channel || (lastIx?.interaction_type === 'whatsapp' || lastIx?.interaction_type === 'email' || lastIx?.interaction_type === 'call' ? lastIx.interaction_type : 'whatsapp');
  const recommendedAction = unresolvedQuestions.length > 0
    ? 'answer_question'
    : /\b(demo)\b/i.test(combinedText)
      ? 'schedule_demo'
      : 'send_follow_up';

  const serviceRef = lead.interested_service || 'your enquiry';
  return {
    customer_summary: `${lead.name} has ${sorted.length} recorded interaction(s) regarding ${serviceRef}. Latest recorded note: ${lastIx ? lastIx.summary : 'None'}.`,
    expressed_interest: expressedInterest.length > 0 ? expressedInterest : ['Insufficient information in recorded notes'],
    objections,
    unresolved_questions: unresolvedQuestions,
    interaction_patterns: patterns,
    recommended_action: recommendedAction,
    recommended_channel: preferredChannel,
    reason: overdue
      ? `Fallback rule-based summary (GEMINI_API_KEY not configured): follow-up "${overdue.title}" is overdue and requires owner attention.`
      : `Fallback rule-based summary (GEMINI_API_KEY not configured): based strictly on the ${sorted.length} recorded interaction(s).`,
    message_draft: `Hi ${lead.name}, this is ${business.name} following up on ${serviceRef}. Just checking in to see if you had any questions or would like to take the next step.`,
    confidence_note: 'Generated by deterministic non-AI fallback because GEMINI_API_KEY is not configured. Strictly reflects recorded records.',
  };
}

function buildFallbackDraft(business, lead, interactions, { tone, channel, recommended_action }) {
  const effectiveTone = tone || business.preferred_tone || 'professional';
  const effectiveChannel = channel || (lead.phone ? 'whatsapp' : 'email');
  const service = lead.interested_service || 'our services';
  const lastIx = interactions[interactions.length - 1];

  const greetings = {
    professional: `Hello ${lead.name},`,
    friendly: `Hi ${lead.name}!`,
    concise: `Hi ${lead.name},`,
    persuasive: `Hi ${lead.name},`,
  };

  const closings = {
    professional: `Please let me know a convenient time to connect.\n\nBest regards,\n${business.name}`,
    friendly: `Let me know what works best for you!\n\nWarm regards,\n${business.name}`,
    concise: `Reply whenever works best.\n— ${business.name}`,
    persuasive: `I would love to help you get started smoothly—would tomorrow work for a quick 10-minute chat?\n\nBest,\n${business.name}`,
  };

  const middle = lastIx
    ? `I am following up regarding ${service} after our recent ${lastIx.interaction_type}.`
    : `Thank you for your interest in ${service} with ${business.name}.`;

  const actionLine =
    recommended_action === 'schedule_demo'
      ? 'Would you like me to share a couple of time slots for a quick walkthrough?'
      : 'Happy to answer any remaining questions or share next steps whenever you are ready.';

  const draft =
    effectiveTone === 'concise'
      ? `${greetings[effectiveTone]} Following up on ${service} at ${business.name}. ${actionLine} ${closings[effectiveTone]}`
      : `${greetings[effectiveTone]}\n\n${middle} ${actionLine}\n\n${closings[effectiveTone]}`;

  return {
    subject: effectiveChannel === 'email' ? `Following up on ${service} — ${business.name}` : '',
    message_draft: draft,
    channel: effectiveChannel,
    tone: effectiveTone,
    rationale: 'Generated using deterministic non-AI template fallback (GEMINI_API_KEY not configured) strictly from recorded lead details.',
  };
}

async function fetchLeadWithHistory(businessId, leadId) {
  const leadRes = await query(
    'SELECT * FROM leads WHERE id = $1 AND business_id = $2',
    [leadId, businessId]
  );
  if (leadRes.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
  }

  const [ixRes, fuRes] = await Promise.all([
    query(
      `SELECT * FROM interactions
       WHERE business_id = $1 AND lead_id = $2
       ORDER BY occurred_at ASC`,
      [businessId, leadId]
    ),
    query(
      `SELECT * FROM follow_ups
       WHERE business_id = $1 AND lead_id = $2
       ORDER BY scheduled_at ASC`,
      [businessId, leadId]
    ),
  ]);

  return {
    lead: leadRes.rows[0],
    interactions: ixRes.rows,
    followUps: fuRes.rows,
  };
}

export async function analyzeLeadWithAi(business, leadId, userId) {
  const { lead, interactions, followUps } = await fetchLeadWithHistory(business.id, leadId);
  const env = getEnv();
  const useLiveGemini = Boolean(env.geminiApiKey) || Boolean(customGeneratorOverride);

  let validatedPayload;
  let modelName;
  let isFallback = false;

  if (!useLiveGemini) {
    validatedPayload = aiAnalysisSchema.parse(
      buildFallbackAnalysis(business, lead, interactions, followUps)
    );
    modelName = 'rule-based-fallback';
    isFallback = true;
  } else {
    const contextBundle = buildLeadContextBundle(business, lead, interactions, followUps);
    const systemInstruction = [
      'You are LeadPulse, an honest B2B/SMB customer follow-up analyst.',
      'STRICT RULES:',
      '1. Never invent conversations, customer interests, objections, or dates.',
      '2. Base every statement strictly on the provided lead record, interactions, and pending follow-ups.',
      '3. If evidence is missing or sparse, explicitly state "Insufficient information" or leave arrays empty ([]).',
      '4. Separate recorded facts from your recommended interpretation.',
      '5. Write a clear, concise, respectful follow-up message draft tailored to the business tone and customer context.',
    ].join('\n');

    const prompt = `Analyze this customer enquiry record and return structured JSON matching the schema:\n${JSON.stringify(contextBundle, null, 2)}`;

    let rawText;
    try {
      rawText = await callGeminiStructured({
        systemInstruction,
        prompt,
        responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      });
    } catch (err) {
      throw mapGeminiError(err);
    }

    let parsedJson;
    try {
      parsedJson = parseJsonResponse(rawText);
    } catch {
      throw new AppError(
        502,
        'AI_INVALID_RESPONSE',
        'AI provider returned malformed JSON output. Analysis was not saved.'
      );
    }

    const validation = aiAnalysisSchema.safeParse(parsedJson);
    if (!validation.success) {
      throw new AppError(
        502,
        'AI_INVALID_RESPONSE',
        'AI provider returned an output that failed schema validation.',
        { issues: validation.error.issues }
      );
    }

    validatedPayload = validation.data;
    modelName = env.geminiModel;
    isFallback = false;
  }

  const savedRes = await query(
    `INSERT INTO ai_insights (
      business_id, lead_id, requested_by, insight_type, model_name, analysis_payload, input_interaction_count, is_fallback
    ) VALUES ($1, $2, $3, 'lead_analysis', $4, $5::jsonb, $6, $7)
    RETURNING *`,
    [
      business.id,
      lead.id,
      userId,
      modelName,
      JSON.stringify(validatedPayload),
      interactions.length,
      isFallback,
    ]
  );

  return savedRes.rows[0];
}

export async function generateFollowUpDraft(business, leadId, userId, options = {}) {
  const { lead, interactions } = await fetchLeadWithHistory(business.id, leadId);
  const env = getEnv();
  const useLiveGemini = Boolean(env.geminiApiKey) || Boolean(customGeneratorOverride);

  const tone = options.tone || business.preferred_tone || 'professional';
  const channel = options.channel || (lead.phone ? 'whatsapp' : 'email');

  const latestInsightRes = await query(
    `SELECT analysis_payload
     FROM ai_insights
     WHERE business_id = $1 AND lead_id = $2 AND insight_type = 'lead_analysis'
     ORDER BY created_at DESC
     LIMIT 1`,
    [business.id, lead.id]
  );
  const latestAnalysis = latestInsightRes.rows[0]?.analysis_payload || null;

  let validatedDraft;
  let modelName;
  let isFallback = false;

  if (!useLiveGemini) {
    validatedDraft = aiMessageDraftSchema.parse(
      buildFallbackDraft(business, lead, interactions, {
        tone,
        channel,
        recommended_action: options.recommended_action || latestAnalysis?.recommended_action,
      })
    );
    modelName = 'rule-based-fallback';
    isFallback = true;
  } else {
    const context = {
      business_name: business.name,
      business_industry: business.industry,
      lead_name: lead.name,
      interested_service: lead.interested_service || 'Not specified',
      lead_notes: lead.notes || '',
      requested_tone: tone,
      requested_channel: channel,
      recommended_action: options.recommended_action || latestAnalysis?.recommended_action || 'send_follow_up',
      unresolved_questions: latestAnalysis?.unresolved_questions || [],
      custom_instruction: options.custom_instruction || '',
      recent_interactions: interactions.slice(-8).map((ix) => ({
        type: ix.interaction_type,
        direction: ix.direction,
        summary: ix.summary,
      })),
    };

    const systemInstruction = [
      'You are writing a personalized follow-up message on behalf of a small business owner.',
      'STRICT RULES:',
      '1. Never invent past conversations, promises, discounts, or facts not present in the context.',
      '2. Match the requested tone (professional, friendly, concise, or persuasive) and channel formatting.',
      '3. Address any recorded unresolved questions if present.',
      '4. If channel is email, include a concise subject; otherwise set subject to empty string "".',
    ].join('\n');

    let rawText;
    try {
      rawText = await callGeminiStructured({
        systemInstruction,
        prompt: `Draft a follow-up message from this context:\n${JSON.stringify(context, null, 2)}`,
        responseSchema: DRAFT_RESPONSE_SCHEMA,
      });
    } catch (err) {
      throw mapGeminiError(err);
    }

    let parsedJson;
    try {
      parsedJson = parseJsonResponse(rawText);
    } catch {
      throw new AppError(502, 'AI_INVALID_RESPONSE', 'AI provider returned malformed JSON draft.');
    }

    const validation = aiMessageDraftSchema.safeParse(parsedJson);
    if (!validation.success) {
      throw new AppError(502, 'AI_INVALID_RESPONSE', 'AI draft failed schema validation.');
    }

    validatedDraft = validation.data;
    modelName = env.geminiModel;
    isFallback = false;
  }

  const savedRes = await query(
    `INSERT INTO ai_insights (
      business_id, lead_id, requested_by, insight_type, model_name, analysis_payload, input_interaction_count, is_fallback
    ) VALUES ($1, $2, $3, 'message_draft', $4, $5::jsonb, $6, $7)
    RETURNING *`,
    [
      business.id,
      lead.id,
      userId,
      modelName,
      JSON.stringify(validatedDraft),
      interactions.length,
      isFallback,
    ]
  );

  return savedRes.rows[0];
}

export async function listBusinessInsights(businessId, filters = {}) {
  const { lead_id, insight_type = 'lead_analysis', limit = 50 } = filters;
  const conditions = ['a.business_id = $1'];
  const params = [businessId];
  let idx = 2;

  if (lead_id) {
    conditions.push(`a.lead_id = $${idx}`);
    params.push(lead_id);
    idx += 1;
  }
  if (insight_type && insight_type !== 'all') {
    conditions.push(`a.insight_type = $${idx}`);
    params.push(insight_type);
    idx += 1;
  }

  params.push(Math.min(100, Number(limit) || 50));

  const res = await query(
    `SELECT a.*, l.name AS lead_name, l.status AS lead_status, l.interested_service, l.is_demo AS lead_is_demo
     FROM ai_insights a
     JOIN leads l ON l.id = a.lead_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY a.created_at DESC
     LIMIT $${idx}`,
    params
  );

  return res.rows;
}

export async function recordSentFollowUpMessage(businessId, leadId, userId, { channel, message }) {
  const leadRes = await query(
    'SELECT id FROM leads WHERE id = $1 AND business_id = $2',
    [leadId, businessId]
  );
  if (leadRes.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
  }

  const res = await query(
    `INSERT INTO interactions (
      business_id, lead_id, recorded_by, interaction_type, direction, summary, occurred_at
    ) VALUES ($1, $2, $3, $4, 'outbound', $5, NOW())
    RETURNING *`,
    [businessId, leadId, userId, channel, `Sent follow-up message: ${message}`]
  );

  return res.rows[0];
}
