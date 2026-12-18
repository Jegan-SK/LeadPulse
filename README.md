# LeadPulse — AI-Powered Lead Recovery & Conversion Assistant

LeadPulse is an AI-powered customer-enquiry management and lead recovery platform built for small businesses (1–10 team members), freelancers, consultants, coaching centres, and service providers who currently track enquiries across spreadsheets, notebooks, or messaging apps.

Rather than acting as a bloated CRM, LeadPulse focuses on a single, disciplined recovery workflow:

**Find overlooked customer → Understand context → Recommend action → Prepare communication → Record outcome**

📄 **Full Project Report:** [Project Documentation (PDF)](submission/Project_Documentation.pdf) · ✅ **Submission Checklist:** [Submission Checklist](submission/SUBMISSION_CHECKLIST.md)

---

## Core Features

1. **Follow-up Gap Radar:** Classifies active leads in the business's configured IANA timezone into `overdue_follow_up`, `stale_lead`, and `upcoming_follow_up` without duplicate alerts.
2. **Explainable Priority Scoring:** Computes a transparent `0–100` score (`High` / `Medium` / `Low`) with visible rule weights (`+30`, `+20`, `+15`, `+10`, `+10`) and recorded evidence.
3. **Lead Management:** Full CRUD lifecycle, stage transitions (`new`, `contacted`, `interested`, `on_hold`, `converted`, `lost`), search, stage/scope filtering, multi-column sorting, archive/restore, and global keyboard search (`/`).
4. **Chronological Interaction Timeline:** Logs past interactions (`call`, `email`, `whatsapp`, `meeting`, `note`, `other`) by direction (`inbound`, `outbound`, `internal`), kept strictly separate from future scheduled follow-ups.
5. **Follow-up Planner:** Schedules, edits, completes (with outcome & optional automatic outbound interaction logging), and cancels outreach tasks.
6. **Gemini-Powered Lead Analysis:** Analyzes recorded history server-side using `@google/genai` (`gemini-3.5-flash-lite`) with Zod schema validation and strict non-fabrication instructions.
7. **Next-Best-Action Recommendations:** Surfaces constrained next actions (`send_pricing`, `answer_question`, `schedule_demo`, etc.) with recommended channel and supporting rationale.
8. **Contextual Email & WhatsApp Drafts:** Generates tone-matched drafts (`professional`, `friendly`, `concise`, `persuasive`) for manual owner review, copy, and explicit *Record as Sent* logging—zero automated outbound spam.
9. **Analytics Dashboard:** Real-vs-demo scope toggle (`All Data`, `Real Leads Only`, `Sample Only`), conversion rate, pipeline value, 6-week scheduled vs. completed trend chart, and source conversion table.
10. **Workspace & Data Isolation:** Multi-tenant PostgreSQL schema (`business_memberships`) with HS256 JWT authentication, `X-Business-Id` verification, and owner-only workspace administration guards.

---

## Screenshots

### Overview Dashboard
![Overview Dashboard](submission/screenshots/02_overview_dashboard.png)

### Follow-up Gap Radar
![Follow-up Gap Radar](submission/screenshots/04_followup_gap_radar.png)

### Lead Detail Workspace & AI Message Composer
![Lead Detail Workspace](submission/screenshots/05_lead_detail_workspace.png)

### AI Insights & Analytics
| AI Insights | Analytics Dashboard |
| --- | --- |
| ![AI Insights](submission/screenshots/07_ai_insights.png) | ![Analytics Dashboard](submission/screenshots/08_analytics_dashboard.png) |

<details>
<summary>Additional Screenshots (Login, Leads Directory, Follow-up Planner)</summary>

- [Sign-in Screen](submission/screenshots/01_login.png)
- [Leads Directory](submission/screenshots/03_leads_directory.png)
- [Follow-up Planner](submission/screenshots/06_followup_planner.png)

</details>

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 6, Lucide Icons
- **Backend:** Node.js 20+, Express 4, REST API, HS256 JWT (`bcryptjs` + `jsonwebtoken`), Zod validation, Helmet, CORS, `express-rate-limit`
- **Database:** PostgreSQL 19 (UUID primary keys, `TIMESTAMPTZ`, `JSONB`, normalized schema, versioned SQL migrations)
- **AI Integration:** Google Gemini API via official `@google/genai` SDK (`gemini-3.5-flash-lite`, server-side only, with deterministic rule-based fallback when `GEMINI_API_KEY` is unset)
- **Testing & QA:** Vitest + Supertest (`26` backend tests across `8` suites) and Playwright (`19` headless browser E2E checks)
- **Deployment:** Vercel (`client/vercel.json`) + Render / Railway (`render.yaml`) + Managed PostgreSQL

---

## Project Structure

```text
LeadPulse/
├── client/                  # React + Vite + TypeScript frontend (Vercel-ready)
├── server/                  # Express + PostgreSQL + Gemini backend (Render/Railway-ready)
│   ├── migrations/          # Versioned SQL migrations
│   ├── tests/               # Vitest + Supertest integration & security suites
│   └── src/
│       ├── config/          # Environment & PG pool
│       ├── controllers/     # Thin HTTP handlers
│       ├── db/              # Migration runner & dev seed script
│       ├── middleware/      # Auth, RBAC, business isolation, validation, rate limits, error handler
│       ├── routes/          # Express route definitions
│       ├── services/        # Business logic (radar, priority, Gemini AI, analytics, etc.)
│       ├── utils/           # Timezone helpers, secret-redacting logger, AppError
│       └── validators/      # Zod request & AI response schemas
├── submission/              # Submission documentation PDF, checklist, and application screenshots
├── docs/                    # Architecture, Database, API, and Deployment guides
├── scripts/                 # Local dev PostgreSQL helper (dev-db.ps1)
├── render.yaml              # Render deployment blueprint for backend
└── .env.example             # Safe environment variable template
```

---

## Local Development Setup

### Prerequisites

- Node.js 20+ (verified on v24.15.0)
- npm 10+
- PostgreSQL 15+ (local PostgreSQL 19 or hosted Postgres)
- Optional: Google Gemini API key (`GEMINI_API_KEY`)

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and (optionally) `client/.env.example` to `client/.env` (optional in dev since Vite proxies `/api` to `http://localhost:4000`). Never commit `.env` files or API keys.

> **Local Windows PostgreSQL Helper:** If your system PostgreSQL on port `5432` requires credentials you do not have handy, run `npm run db:start` to start an isolated local PostgreSQL 19 cluster inside `.pgdata/` on port `5433` with `leadpulse_dev` and `leadpulse_test` pre-created.

### 3. Run Database Migrations & Optional Sample Seed

```bash
npm run migrate
npm run seed
```

`npm run seed` creates a fictional sample workspace (`Apex Craft Advisory`) with **20 fictional demo leads** (`is_demo = TRUE`):
- **Email:** `demo@leadpulse.local`
- **Password:** `DemoPass123!`

You can distinguish sample leads via the **Sample** badge, filter them out in **Analytics**, or delete all sample records cleanly in **Settings → Sample Demo Data**.

### 4. Start Backend & Frontend

In two terminals:

```bash
npm run dev:server
```

```bash
npm run dev:client
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api/health`

---

## Running Tests & Production Build

Ensure `TEST_DATABASE_URL` in `server/.env` points to your test PostgreSQL database (`leadpulse_test`), then run:

```bash
npm test
npm run build
```

The backend test suite (`26` tests across `8` Vitest files) covers authentication, RBAC and business-level data isolation, lead CRUD and partial-update preservation, interactions vs. follow-ups, Follow-up Gap Radar classification, explainable priority scoring, Gemini schema validation/error handling/fallback mode/log redaction, and analytics real-vs-demo scoping.

---

## Documentation Index

- [Project Documentation (PDF)](submission/Project_Documentation.pdf)
- [Submission Checklist](submission/SUBMISSION_CHECKLIST.md)
- [Architecture Guide](docs/ARCHITECTURE.md)
- [Database Schema & Migrations](docs/DATABASE.md)
- [REST API Reference](docs/API.md)
- [Deployment Guide (Vercel + Render/Railway + Postgres)](docs/DEPLOYMENT.md)

---

## Deployment Readiness Checklist

- **Frontend (`client/`):** Static Vite SPA build (`npm run build`) with [`client/vercel.json`](client/vercel.json) SPA rewrites and `VITE_API_URL` support (zero secrets bundled into client assets).
- **Backend (`server/`):** Node 20+ Express API (`render.yaml` configured with `npm run migrate && npm start` and `/api/health` readiness probe), HS256 JWT verification, owner-only workspace admin guards, Zod request/response validation, CORS origin allowlisting, and rate limiting.
- **Database:** PostgreSQL schema and idempotent migrations in `server/migrations/` with automatic TLS in production.
- See [Deployment Guide](docs/DEPLOYMENT.md) for the full list of manual environment variables required on Render/Railway and Vercel.

---

## Known Limitations (V1)

1. **Single active business switcher UI:** Backend supports multiple `business_memberships` and `X-Business-Id` header verification, while the V1 frontend binds to the user's primary business created during registration.
2. **Manual message delivery:** LeadPulse intentionally does not auto-send WhatsApp or email messages; the owner copies the draft and records the send manually.
3. **Rule-based priority weights:** Initial weights (`+30`, `+20`, `+15`, `+10`, `+10`) are transparent product heuristics, not statistically validated conversion probabilities.
4. **AI fallback mode without key:** When `GEMINI_API_KEY` is blank, AI analysis and message drafting use deterministic rule-based summaries/templates clearly labeled as Fallback Mode.
