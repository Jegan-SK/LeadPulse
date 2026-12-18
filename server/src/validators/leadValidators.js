import { z } from 'zod';

export const LEAD_STATUSES = ['new', 'contacted', 'interested', 'on_hold', 'converted', 'lost'];

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid identifier format.'),
});

const nullableEmail = z
  .union([z.string().trim().email('Invalid email address.').max(254), z.literal(''), z.null()])
  .transform((val) => (val === '' ? null : val));

const nullablePhone = z
  .union([z.string().trim().max(40), z.literal(''), z.null()])
  .transform((val) => (val === '' ? null : val));

export const createLeadSchema = z.object({
  name: z.string().trim().min(1, 'Lead name is required.').max(150),
  email: nullableEmail.optional().default(null),
  phone: nullablePhone.optional().default(null),
  source: z.string().trim().min(1).max(80).default('other'),
  interested_service: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(4000).default(''),
  status: z.enum(LEAD_STATUSES).default('new'),
  estimated_value: z.coerce.number().min(0, 'Estimated value cannot be negative.').max(999999999).default(0),
});

export const updateLeadSchema = z
  .object({
    name: z.string().trim().min(1, 'Lead name cannot be empty.').max(150).optional(),
    email: nullableEmail.optional(),
    phone: nullablePhone.optional(),
    source: z.string().trim().min(1).max(80).optional(),
    interested_service: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(4000).optional(),
    status: z.enum(LEAD_STATUSES).optional(),
    estimated_value: z.coerce.number().min(0, 'Estimated value cannot be negative.').max(999999999).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update the lead.',
  });

export const listLeadsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum([...LEAD_STATUSES, 'all']).optional().default('all'),
  source: z.string().trim().max(80).optional(),
  archived: z.enum(['active', 'archived', 'all']).optional().default('active'),
  scope: z.enum(['all', 'real', 'demo']).optional().default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
