import { z } from 'zod';
import { isValidTimezone } from '../utils/timezone.js';

export const TONE_VALUES = ['professional', 'friendly', 'concise', 'persuasive'];

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters.').max(120),
  industry: z.string().trim().max(120).default(''),
  description: z.string().trim().max(1000).default(''),
  timezone: z
    .string()
    .trim()
    .refine((tz) => isValidTimezone(tz), 'Invalid IANA timezone.')
    .default('UTC'),
  currency: z.string().trim().min(3).max(10).default('USD'),
  preferred_tone: z.enum(TONE_VALUES).default('professional'),
  follow_up_interval_days: z.coerce.number().int().min(1).max(90).default(3),
  upcoming_window_days: z.coerce.number().int().min(1).max(30).default(3),
});

export const updateBusinessSchema = z
  .object({
    name: z.string().trim().min(2, 'Business name must be at least 2 characters.').max(120).optional(),
    industry: z.string().trim().max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    timezone: z
      .string()
      .trim()
      .refine((tz) => isValidTimezone(tz), 'Invalid IANA timezone.')
      .optional(),
    currency: z.string().trim().min(3).max(10).optional(),
    preferred_tone: z.enum(TONE_VALUES).optional(),
    follow_up_interval_days: z.coerce.number().int().min(1).max(90).optional(),
    upcoming_window_days: z.coerce.number().int().min(1).max(30).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required to update the business profile.',
  });
