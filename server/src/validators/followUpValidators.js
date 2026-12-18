import { z } from 'zod';

export const FOLLOW_UP_CHANNELS = ['call', 'email', 'whatsapp', 'meeting', 'other'];
export const FOLLOW_UP_STATUSES = ['pending', 'completed', 'cancelled'];

export const createFollowUpSchema = z.object({
  lead_id: z.string().uuid('Valid lead_id is required.'),
  title: z.string().trim().min(1, 'Follow-up title is required.').max(200),
  notes: z.string().trim().max(2000).default(''),
  channel: z.enum(FOLLOW_UP_CHANNELS).default('whatsapp'),
  scheduled_at: z.string().datetime({ offset: true, message: 'scheduled_at must be a valid ISO date/time.' }),
});

export const updateFollowUpSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    notes: z.string().trim().max(2000).optional(),
    channel: z.enum(FOLLOW_UP_CHANNELS).optional(),
    scheduled_at: z.string().datetime({ offset: true, message: 'scheduled_at must be a valid ISO date/time.' }).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update the follow-up.',
  });

export const completeFollowUpSchema = z.object({
  outcome: z.string().trim().min(1, 'Please record the outcome of this follow-up.').max(2000),
  log_interaction: z.boolean().optional().default(true),
});

export const cancelFollowUpSchema = z.object({
  outcome: z.string().trim().max(2000).optional().default('Cancelled by owner'),
});

export const listFollowUpsQuerySchema = z.object({
  status: z.enum(['all', 'overdue', 'upcoming', 'pending', 'completed', 'cancelled']).optional().default('all'),
  channel: z.enum(['all', ...FOLLOW_UP_CHANNELS]).optional().default('all'),
  lead_id: z.string().uuid().optional(),
});
