# NearHelp Deployment, Operations, Backup & Admin Guide

## 1. Production Hosting Architecture (Vercel + PostgreSQL)
- **Frontend**: Built via `npm run build` (`vite build`) into `dist/`, served globally over Vercel Edge CDN as a responsive PWA (`public/manifest.webmanifest` + `public/sw.js`).
- **Backend**: Python Flask app exposed via `/api/index.py` and routed by `vercel.json` (`/api/(.*)` -> `/api/index.py`).
- **Database**: PostgreSQL (`DATABASE_URL=postgresql+psycopg://...`) via Neon, Supabase, or Vercel Postgres so data persists 24/7 across serverless restarts.

## 2. Environment Variables Checklist
Configure these in `.env` (local) and Vercel Project Settings → Environment Variables (production):
- `SECRET_KEY` — 64-char random secret
- `JWT_SECRET_KEY` — 64-char random secret
- `DATABASE_URL` — PostgreSQL connection string (`postgresql+psycopg://...`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_EMAIL`, `SMTP_APP_PASSWORD`, `SMTP_FROM_NAME` — for real 6-digit inbox OTP delivery
- `NEARHELP_DEV_OTP_FALLBACK` — set `false` in production once SMTP is active
- `COOKIE_SECURE` — set `true` in HTTPS production
- `PLATFORM_APP_FEE_PERCENT` — `2.0` (2% transparent app fee deducted per work)
- `GROQ_API_KEY` or `OPENAI_API_KEY` — optional for LLM-enhanced NearHelp AI Assistant (falls back automatically to deterministic local NLU)

## 3. Administrator Setup & Governance
1. Sign in with `admin@nearhelp.in` / `NearHelpAdmin@2026` (update password immediately in production).
2. Review **Categories & Submissions** to approve, reject with reason, or merge duplicate custom professions into canonical categories while adding search aliases and Telugu/Hindi translations.
3. Review **Users & Verification** to approve provider credentials and suspend policy-violating accounts.
4. Monitor **Overview & Demand** for missing-service customer requests and total 2% app charges collected across completed bookings.

## 4. Backup & Recovery Guidance
- Enable automated daily point-in-time recovery (PITR) on your managed PostgreSQL provider.
- Manual logical backup:
  ```bash
  pg_dump --format=custom --no-owner "$DATABASE_URL" -f nearhelp_$(date +%Y%m%d).dump
  ```
- Restore into a clean database:
  ```bash
  pg_restore --clean --if-exists --dbname="$DATABASE_URL" nearhelp_YYYYMMDD.dump
  ```
