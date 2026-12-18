import { z } from 'zod';
import { isValidTimezone } from '../utils/timezone.js';

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Please provide a valid email address.').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  business_name: z.string().trim().min(2, 'Business name must be at least 2 characters.').max(120).optional(),
  industry: z.string().trim().max(100).optional(),
  timezone: z
    .string()
    .trim()
    .refine((tz) => isValidTimezone(tz), 'Invalid IANA timezone.')
    .optional(),
  currency: z.string().trim().min(3).max(10).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});
