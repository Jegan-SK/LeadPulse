import { z } from 'zod';
import { LEAD_STATUSES } from './leadValidators.js';

export const radarQuerySchema = z.object({
  category: z
    .enum(['all', 'overdue_follow_up', 'stale_lead', 'upcoming_follow_up'])
    .optional()
    .default('all'),
  priority: z.enum(['all', 'high', 'medium', 'low']).optional().default('all'),
  status: z.enum(['all', ...LEAD_STATUSES]).optional().default('all'),
  search: z.string().trim().max(120).optional().default(''),
  sort: z.enum(['priority', 'waiting', 'deadline', 'name']).optional().default('priority'),
});
