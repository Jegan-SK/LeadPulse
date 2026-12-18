import { z } from 'zod';

export const INTERACTION_TYPES = ['call', 'email', 'whatsapp', 'meeting', 'note', 'other'];
export const INTERACTION_DIRECTIONS = ['inbound', 'outbound', 'internal'];

export const leadIdParamSchema = z.object({
  leadId: z.string().uuid('Invalid lead ID format.'),
});

export const interactionIdParamSchema = z.object({
  id: z.string().uuid('Invalid interaction ID format.'),
});

export const createInteractionSchema = z.object({
  interaction_type: z.enum(INTERACTION_TYPES),
  direction: z.enum(INTERACTION_DIRECTIONS).default('outbound'),
  summary: z.string().trim().min(1, 'Interaction summary is required.').max(4000),
  occurred_at: z
    .string()
    .datetime({ offset: true, message: 'occurred_at must be a valid ISO timestamp.' })
    .optional(),
});
