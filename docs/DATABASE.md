# Database Documentation

LeadPulse uses PostgreSQL (tested on PostgreSQL 19) with UUID primary keys (`gen_random_uuid()`), `TIMESTAMPTZ` timestamps, `JSONB` AI payloads, and strict `CHECK` / foreign-key constraints.

## Tables

| Table | Purpose | Key Constraints & Indexes |
|-------|---------|---------------------------|
| `users` | Authenticated user accounts | Unique case-insensitive index `idx_users_email_lower` on `LOWER(email)` |
| `businesses` | Business workspace settings | `preferred_tone`, `follow_up_interval_days` (1–90), `upcoming_window_days` (1–30) |
| `business_memberships` | Maps users to businesses | `UNIQUE (business_id, user_id)`, FK cascades |
| `leads` | Customer enquiries | `status IN ('new','contacted','interested','on_hold','converted','lost')`, `estimated_value >= 0`, `is_demo` flag, `archived_at` soft-archive |
| `interactions` | Past events (`call`, `email`, `whatsapp`, `meeting`, `note`, `other`) | `direction IN ('inbound','outbound','internal')`, indexed by `(business_id, lead_id, occurred_at DESC)` |
| `follow_ups` | Planned future actions | `status IN ('pending','completed','cancelled')`, partial index on pending follow-ups `(business_id, scheduled_at ASC)` |
| `ai_insights` | Persisted AI & fallback outputs | `insight_type IN ('lead_analysis','message_draft')`, `analysis_payload JSONB`, `is_fallback BOOLEAN` |
| `schema_migrations` | Tracks applied SQL migrations | Created automatically by `migrate.js` |

## Migrations

Migrations live in `server/migrations/` and are applied idempotently in filename order:

```bash
npm run migrate
```

## Sample Seed Data

`server/src/db/seed.js` refuses to run when `NODE_ENV=production`. In development, it inserts 20 fictional leads under `demo@leadpulse.local` with `is_demo = TRUE` so they can be filtered in Analytics or deleted via `DELETE /api/business/demo-data`.
