# REST API Reference

Base URL (local): `http://localhost:4000/api`

All endpoints except `/api/health`, `/api/auth/register`, and `/api/auth/login` require `Authorization: Bearer <token>`.

## Health

- `GET /api/health` — Returns API status, DB connectivity, and active AI mode (`gemini` or `fallback`).

## Authentication

- `POST /api/auth/register` — Creates user + initial business + owner membership; returns `{ token, user, business }`.
- `POST /api/auth/login` — Authenticates credentials; returns `{ token, user, business, businesses }`.
- `GET /api/auth/me` — Returns current authenticated user and active business.

## Business Profile

- `GET /api/business` — Returns business settings plus `demo_leads_count` and `real_leads_count`.
- `POST /api/business` — Creates an additional business for the user.
- `PATCH /api/business` — Updates name, industry, description, timezone, currency, preferred_tone, follow_up_interval_days, upcoming_window_days.
- `DELETE /api/business/demo-data` — Deletes only leads where `is_demo = TRUE` for the active business.

## Leads

- `GET /api/leads` — Query params: `search`, `status`, `source`, `archived` (`active`|`archived`|`all`), `scope` (`all`|`real`|`demo`), `page`, `limit`.
- `POST /api/leads` — Creates a new lead.
- `GET /api/leads/:id` — Returns `{ lead, priority, interactions, follow_ups, ai_insights }`.
- `PATCH /api/leads/:id` — Updates lead fields or status.
- `POST /api/leads/:id/archive` — Archives a lead.
- `POST /api/leads/:id/restore` — Restores an archived lead.

## Interactions (Past Events)

- `GET /api/leads/:leadId/interactions` — Chronological interaction history.
- `POST /api/leads/:leadId/interactions` — Records a new past interaction (`interaction_type`, `direction`, `summary`, optional `occurred_at`).
- `DELETE /api/interactions/:id` — Deletes an interaction owned by the business.

## Follow-up Planner (Future Actions)

- `GET /api/follow-ups` — Query params: `status` (`all`|`overdue`|`upcoming`|`pending`|`completed`|`cancelled`), `channel`, `lead_id`.
- `POST /api/follow-ups` — Schedules a follow-up (`lead_id`, `title`, `notes`, `channel`, `scheduled_at`).
- `PATCH /api/follow-ups/:id` — Edits a pending follow-up.
- `POST /api/follow-ups/:id/complete` — Marks completed with `outcome` and optional `log_interaction` (default `true`).
- `POST /api/follow-ups/:id/cancel` — Cancels a pending follow-up.

## Follow-up Gap Radar

- `GET /api/radar` — Query params: `category` (`all`|`overdue_follow_up`|`stale_lead`|`upcoming_follow_up`), `priority` (`all`|`high`|`medium`|`low`), `status`, `search`, `sort` (`priority`|`waiting`|`deadline`|`name`).

## Gemini AI & Message Generator

- `GET /api/ai/status` — Returns `{ configured, model, mode }`.
- `GET /api/ai/insights` — Lists saved AI insights (`lead_id`, `insight_type`, `limit`).
- `POST /api/ai/leads/:leadId/analyze` — Runs Gemini (or fallback) structured analysis and saves to `ai_insights`.
- `POST /api/ai/leads/:leadId/draft` — Generates contextual draft (`tone`, `channel`, `recommended_action`, `custom_instruction`).
- `POST /api/ai/leads/:leadId/record-sent` — Records a manually sent follow-up message as an outbound interaction.

## Overview & Analytics

- `GET /api/overview` — Dashboard KPIs, status distribution, top radar items, recent conversions, activities, and AI recommendations.
- `GET /api/analytics?scope=all|real|demo` — Conversion metrics, lead sources, status breakdown, and 6-week follow-up completion trends.
