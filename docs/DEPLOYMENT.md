# Deployment Guide

LeadPulse is structured so the frontend deploys to **Vercel**, the backend deploys to **Render** or **Railway**, and the database runs on any managed **PostgreSQL** provider (Neon, Supabase, Render Postgres, or Railway Postgres).

---

## 1. Hosted PostgreSQL Setup

1. Provision a PostgreSQL 15+ database.
2. Copy the connection string (with `?sslmode=require` if required by your provider; `server/src/config/db.js` automatically enables TLS when `NODE_ENV=production` for non-localhost URLs or when `sslmode=require` is present).
3. Migrations (`server/migrations/*.sql`) run automatically on startup via `render.yaml` (`npm run migrate && npm start`), or can be executed manually ahead of boot:
   ```bash
   DATABASE_URL="postgresql://..." npm run migrate --prefix server
   ```
   *(Do **not** run `npm run seed` in production; `seed.js` enforces `NODE_ENV !== 'production'`.)*

---

## 2. Backend Deployment (Render or Railway)

Use the included [`render.yaml`](../render.yaml) blueprint or configure a Node.js 20+ Web Service pointing to `server/`:
- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `npm run migrate && npm start`
- **Health Check Path:** `/api/health` (returns `200` with `{ "status": "ok", "database": "connected", "ai_mode": "gemini" | "fallback" }`, or `503` if PostgreSQL is unreachable)

---

## 3. Frontend Deployment (Vercel)

1. Import the repository in Vercel with **Root Directory** set to `client`.
2. [`client/vercel.json`](../client/vercel.json) configures SPA rewrites so React Router paths (`/leads/...`, `/radar`, etc.) resolve cleanly.
3. **Build Command:** `npm run build`
4. **Output Directory:** `dist`
5. Set `VITE_API_URL` in Vercel to your deployed backend URL (without a trailing slash).
6. After Vercel assigns your production domain, add that exact `https://...` origin to `CORS_ORIGIN` on the backend.

---

## 4. Required Manual Environment Variables

### Backend (`server`)

| Variable | Required | Example / Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` | Enables production SSL, strict `JWT_SECRET` validation, and disables dev-only defaults |
| `PORT` | Platform | `4000` | HTTP listen port (Render/Railway may inject automatically) |
| `DATABASE_URL` | Yes | `postgresql://user:pass@host:5432/db?sslmode=require` | Hosted PostgreSQL connection string |
| `JWT_SECRET` | Yes | 64-char random hex | Signs/verifies HS256 JWT tokens (`server` refuses to boot in production if `< 32` chars or placeholder) |
| `JWT_EXPIRES_IN` | Recommended | `7d` | JWT token lifetime |
| `CORS_ORIGIN` | Yes | `https://your-app.vercel.app` | Comma-separated allowed frontend origins |
| `GEMINI_API_KEY` | Recommended | *(secret)* | Server-side Google Gemini API key; if omitted, AI endpoints run in deterministic fallback mode |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` | Gemini model ID passed to `@google/genai` |

### Frontend (`client`)

| Variable | Required | Example / Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | Yes (prod) | `https://leadpulse-api.onrender.com` | Backend origin (no trailing slash). Leave empty locally to use Vite's `/api` proxy. |
