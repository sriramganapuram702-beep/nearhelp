# NEARHELP — Universal Local Services Discovery & Booking Platform

**Slogan:** *Every Service. Every Skill. Near You.*  
**Tagline:** *"Find People. Discover Skills. Get Services Done."*

NearHelp is a production-oriented, full-stack, mobile-first PWA local services marketplace built with **React + TypeScript + Tailwind CSS + Framer Motion + Leaflet + Recharts** on the frontend, and **Python Flask + SQLAlchemy + PostgreSQL/SQLite** on the backend.

## Core Capabilities

1. **Open-Ended Dynamic Profession System**: Any legitimate worker, freelancer, tutor, technician, or business can register—even when their profession is not yet in the category catalog. Providers can submit custom professions, and Administrators can approve, reject (with reason), merge duplicates, rename, add subcategories, and publish synonyms/translations (`en`, `te`, `hi`).
2. **Powerful Multilingual & Fuzzy Search Engine**: Supports profession names, skills, problem descriptions (*"My bathroom tap is leaking"*), typos (*"plumer"*), and local-language terms (Telugu `నల్లా`, Hindi `नल`) with Haversine distance filtering, interactive Leaflet map, and 10 sorting/filtering modes.
3. **Request a Service Not Listed**: Customers can request missing professions with locality, urgency, and group request options. Admins view grouped demand analytics, and customers are notified automatically when a requested category is published.
4. **Transparent 2% App Charge & Works Ledger**: Both **Service Provider** and **Service Seeker** profiles display total **No. of Works Done / Ordered Works** and a detailed ledger with **Date, Gross Price, 2% App Charge Deducted, and Net Amount**.
5. **Real Email OTP Auth, Multi-User Isolation & Stay-Signed-In**: Supports 6-digit SMTP email OTP delivery + password auth, 30-day HTTP-only persistent sessions, and strict per-user onboarding & data isolation.
6. **Dual-Tier Persistence Engine**: Server database (PostgreSQL in production via `DATABASE_URL` or persistent local SQLite) paired with user-scoped `localStorage` fallback & `/api/profile/sync` cross-module isolated hydration.
7. **Privacy-Protected Contact & Verified Reviews**: Private residential addresses and phone numbers are never leaked in public APIs; phone/WhatsApp links unlock only under explicit consent or active bookings. Verified-booking reviews are strictly gated to completed bookings.
8. **Auth-Gated NearHelp AI Assistant**: Enabled only after login, strictly grounded in live database records, with deterministic NLU fallback when external LLM API keys are unset.

---

## Local Setup & Running

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your values (especially `DATABASE_URL` for PostgreSQL and `SMTP_EMAIL` / `SMTP_APP_PASSWORD` for real inbox OTP emails).

### 2. Backend (Python Flask)
```powershell
pip install -r requirements.txt
python -m backend.run
```
The Flask API starts on `http://127.0.0.1:5000`.

### 3. Frontend (React + Vite + TypeScript)
```powershell
npm install
npm run dev
```
Open `http://localhost:5173`. Or run the included launcher script:
```powershell
.\start-nearhelp.ps1
```

---

## Automated Tests & Build Verification

```powershell
# Backend integration & security tests
pytest -v

# TypeScript type-check & production bundle
npx tsc --noEmit
npm run build
```

---

## Deployment to Vercel & GitHub

1. Push this repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial NearHelp full-stack platform"
   git branch -M main
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/<REPO_NAME>.git
   git push -u origin main
   ```
2. Import the repository in **Vercel** (or run `vercel --prod`). `vercel.json` automatically builds the Vite SPA (`dist/`) and deploys the Python Flask API at `/api/index.py`.
3. Configure Vercel Environment Variables:
   - `DATABASE_URL` (PostgreSQL connection string, e.g. Neon / Supabase / Vercel Postgres)
   - `SECRET_KEY` and `JWT_SECRET_KEY`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_EMAIL`, `SMTP_APP_PASSWORD`
   - `NEARHELP_DEV_OTP_FALLBACK=false` (recommended once SMTP is configured)
   - `COOKIE_SECURE=true`

---

## Administrator Setup & Backup Guidance

- Default seeded Admin account (change password immediately in production):
  - **Email:** `admin@nearhelp.in`
  - **Password:** `NearHelpAdmin@2026`
- **Demo Showcase Accounts** (clearly marked `Demo Showcase` in UI):
  - Seeker: `customer.demo@nearhelp.in` / `DemoCustomer@2026`
  - Provider: `ramesh.plumber.demo@nearhelp.in` / `DemoProvider@2026`
- **Backup & Recovery**: Enable daily automated snapshots on your managed PostgreSQL provider (`pg_dump --format=custom nearhelp > nearhelp_backup.dump`) and store encrypted backups off-site.
