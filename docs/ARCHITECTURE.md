# LeadPulse Architecture

## Overview

LeadPulse uses a clean monorepo split into a React SPA (`client/`) and a layered Express REST API (`server/`) backed by PostgreSQL.

```text
Browser (React + Vite + TS)
   │  HTTPS / JSON (Bearer JWT)
   ▼
Express API (server/src/app.js)
   ├── Middleware: helmet, cors, rateLimit, authenticate, validate
   ├── Routes -> Controllers
   ├── Services:
   │     ├── radarService       (Follow-up Gap Radar classification)
   │     ├── priorityService    (Dynamic explainable scoring 0-100)
   │     ├── aiService          (@google/genai + Zod + fallback)
   │     ├── leadService / interactionService / followUpService
   │     └── dashboardService / analyticsService
   └── PostgreSQL (pg Pool + SQL Migrations)
```

## Key Architectural Decisions

1. **Strict Business-Level Data Isolation:** Every business-owned table (`leads`, `interactions`, `follow_ups`, `ai_insights`) includes `business_id`. The `authenticate` middleware resolves the authenticated user's verified membership from `business_memberships` (and rejects forged `X-Business-Id` headers with `403`). Every query scopes by `req.business.id`.
2. **Interactions vs. Follow-ups Separation:** Past interactions (`interactions` table) are immutable historical events (`occurred_at`, `direction`). Planned follow-ups (`follow_ups` table) represent future scheduled actions (`scheduled_at`, `status`, `outcome`). Completing a follow-up optionally logs a corresponding outbound interaction in a single database transaction.
3. **Dynamic Priority & Timezone-Aware Radar:** Priority scores and radar alerts are computed dynamically at request time using the business's IANA `timezone`, `follow_up_interval_days`, and `upcoming_window_days` so scores never become stale.
4. **Mutually Exclusive Radar Classification:** Each active lead (excluding `converted`, `lost`, `on_hold`, and archived leads) produces at most one radar entry (`overdue_follow_up` > `stale_lead` > `upcoming_follow_up`) to prevent duplicate alert fatigue.
5. **Server-Side Gemini AI with Strict Validation:** `@google/genai` runs exclusively on the backend. Responses use `responseMimeType: "application/json"` with `responseSchema` and are validated with Zod (`aiAnalysisSchema`, `aiMessageDraftSchema`) before persisting to `ai_insights`. Malformed outputs return `502` without corrupting stored history. When `GEMINI_API_KEY` is absent, a deterministic non-AI fallback runs and marks `is_fallback = TRUE`.
