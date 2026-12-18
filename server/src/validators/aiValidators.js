import { z } from 'zod';
import { TONE_VALUES } from './businessValidators.js';
import { FOLLOW_UP_CHANNELS } from './followUpValidators.js';

export const RECOMMENDED_ACTIONS = [
  'send_follow_up',
  'answer_question',
  'schedule_demo',
  'send_pricing',
  'request_clarification',
  'close_or_archive',
  'collect_initial_details',
];

// Validates Gemini / fallback structured lead analysis
export const aiAnalysisSchema = z.object({
  customer_summary: z.string().trim().min(1).max(1000),
  expressed_interest: z.array(z.string().trim().min(1).max(300)).max(15),
  objections: z.array(z.string().trim().min(1).max(300)).max(15),
  unresolved_questions: z.array(z.string().trim().min(1).max(300)).max(15),
  interaction_patterns: z.array(z.string().trim().min(1).max(300)).max(15),
  recommended_action: z.enum(RECOMMENDED_ACTIONS),
  recommended_channel: z.enum(FOLLOW_UP_CHANNELS),
  reason: z.string().trim().min(1).max(1000),
  message_draft: z.string().trim().min(1).max(3000),
  confidence_note: z.string().trim().min(1).max(500),
});

// Validates Gemini / fallback contextual follow-up message generation
export const aiMessageDraftSchema = z.object({
  subject: z.string().trim().max(200).optional().default(''),
  message_draft: z.string().trim().min(1).max(3000),
  channel: z.enum(FOLLOW_UP_CHANNELS),
  tone: z.enum(TONE_VALUES),
  rationale: z.string().trim().min(1).max(500),
});

export const generateDraftRequestSchema = z.object({
  tone: z.enum(TONE_VALUES).optional(),
  channel: z.enum(FOLLOW_UP_CHANNELS).optional(),
  recommended_action: z.string().trim().max(120).optional(),
  custom_instruction: z.string().trim().max(400).optional(),
});

export const recordSentMessageSchema = z.object({
  channel: z.enum(FOLLOW_UP_CHANNELS),
  message: z.string().trim().min(1, 'Message content cannot be empty.').max(3000),
});

export const listInsightsQuerySchema = z.object({
  lead_id: z.string().uuid('Invalid lead_id format.').optional(),
  insight_type: z.enum(['lead_analysis', 'message_draft', 'all']).optional().default('lead_analysis'),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});
