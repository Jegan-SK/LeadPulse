# LeadPulse — AI-Powered Lead Recovery & Conversion Assistant

LeadPulse is an AI-powered customer-enquiry management and lead recovery platform built for small businesses (1–10 team members), freelancers, consultants, coaching centres, and service providers who currently track enquiries across spreadsheets, notebooks, or messaging apps.

Rather than acting as a bloated CRM, LeadPulse focuses on a single recovery workflow:

1. **Identify overlooked customers** via the Follow-up Gap Radar (`overdue_follow_up`, `stale_lead`, `upcoming_follow_up`).
2. **Understand interaction history** chronologically, kept strictly separate from future scheduled follow-ups.
3. **Explain priority transparently** using a rule-based priority engine (0–100 score with visible rule weights and evidence).
4. **Analyze enquiries with Google Gemini** (`@google/genai`) on the backend using strict schema validation and zero fact fabrication.
5. **Draft contextual follow-up messages** in the owner's chosen tone and channel, edit/copy them, and record manual sends without automated spam.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons
- **Backend:** Node.js, Express, REST API, JWT authentication (`bcryptjs` + `jsonwebtoken`), Zod validation
- **Database:** PostgreSQL 19 (UUID primary keys, `TIMESTAMPTZ`, `JSONB`, normalized schema, SQL migrations)
- **AI:** Google Gemini API via official `@google/genai` SDK (server-side only, with deterministic fallback when `GEMINI_API_KEY` is unset)
- **Testing:** Vitest + Supertest against an isolated PostgreSQL test database

---

## Project Structure

```text
LeadPulse/
├── client/                  # React + Vite + TypeScript frontend (Vercel-ready)
├── server/                  # Express + PostgreSQL + Gemini backend (Render/Railway-ready)
│   ├── migrations/          # Versioned SQL migrations
│   └── src/
│       ├── config/          # Environment & PG pool
│       ├── controllers/     # Thin HTTP handlers
│       ├── db/              # Migration runner & dev seed script
│       ├── middleware/      # Auth, business isolation, validation, rate limits, error handler
│       ├── routes/          # Express route definitions
│       ├── services/        # Business logic (radar, priority, Gemini AI, analytics, etc.)
│       ├── utils/           # Timezone helpers, logger, AppError
│       └── validators/      # Zod request & AI response schemas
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
- PostgreSQL (local PostgreSQL 19 or hosted Postgres)
- Optional: Google Gemini API key (`GEMINI_API_KEY`)

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` (optional in dev since Vite proxies `/api` to `http://localhost:4000`).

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

## Running Tests

Ensure `TEST_DATABASE_URL` in `server/.env` points to your test PostgreSQL database (`leadpulse_test`), then run:

```bash
npm test
```

The test suite covers authentication, business-level data isolation, lead CRUD, interactions vs. follow-ups, Follow-up Gap Radar classification, explainable priority scoring, Gemini schema validation/error handling/fallback mode, and analytics real-vs-demo scoping.

---

## Documentation Index

- [Architecture Guide](docs/ARCHITECTURE.md)
- [Database Schema & Migrations](docs/DATABASE.md)
- [REST API Reference](docs/API.md)
- [Deployment Guide (Vercel + Render/Railway + Postgres)](docs/DEPLOYMENT.md)

---

## Deployment Readiness Checklist

- **Frontend (`client/`):** Static Vite SPA build (`npm run build`) with [`client/vercel.json`](client/vercel.json) SPA rewrites and `VITE_API_URL` support (no secrets bundled into client assets).
- **Backend (`server/`):** Node 20+ Express API (`render.yaml` configured with `npm run migrate && npm start` and `/api/health` readiness probe), HS256 JWT verification, owner-only workspace admin guards, Zod request/response validation, CORS origin allowlisting, and rate limiting.
- **Database:** PostgreSQL schema and idempotent migrations in `server/migrations/` with automatic TLS in production.
- See [Deployment Guide](docs/DEPLOYMENT.md) for the full list of manual environment variables required on Render/Railway and Vercel.

---

## Known Limitations (V1)

1. **Single active business switcher UI:** Backend supports multiple `business_memberships` and `X-Business-Id` header verification, while the V1 frontend binds to the user's primary business created during registration.
2. **Manual message delivery:** LeadPulse intentionally does not auto-send WhatsApp or email messages; the owner copies the draft and records the send manually.
3. **Rule-based priority weights:** Initial weights (`+30`, `+20`, `+15`, `+10`, `+10`) are transparent product heuristics, not statistically validated conversion probabilities.
4. **AI fallback mode without key:** When `GEMINI_API_KEY` is blank, AI analysis and message drafting use deterministic rule-based summaries/templates clearly labeled as Fallback Mode.
