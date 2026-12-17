# NEARHELP REST API Reference

Base URL: `/api`

## Authentication & Profile Sync
- `POST /api/auth/request-otp` — Request 6-digit email OTP (`email`, `purpose`)
- `POST /api/auth/verify-otp` — Verify OTP, create isolated account if new, set 30-day HTTP-only session cookie
- `POST /api/auth/register` — Password registration with isolated user record
- `POST /api/auth/login` — Email/password login
- `POST /api/auth/logout` — Revoke session & clear cookie
- `GET /api/auth/me` — Current authenticated user + works summary
- `POST /api/auth/onboarding` — Complete fresh onboarding (`role`, `full_name`, `city`, `locality`, `pin_code`)
- `GET /api/profile/sync` / `POST /api/profile/sync` — Dual-tier persistence sync with cross-module isolation
- `GET /api/profile/works` — Works Done (provider) / Ordered Works (seeker) ledger with Date, Price, 2% App Charge Deducted, Net Amount
- `POST /api/profile/export-data` & `POST /api/profile/delete-account` — Data portability & account deletion

## Discovery, Search & Missing Services
- `GET /api/health` — Health check
- `GET /api/professions?lang=en|te|hi` — Database-driven multilingual professions
- `GET /api/locations/suggest` & `GET /api/locations/resolve` — City/locality/PIN coordinate resolution
- `GET /api/search` — Fuzzy, typo-tolerant, multilingual, Haversine distance & multi-signal ranked provider search
- `GET /api/providers/:id` — Provider detail with privacy-gated contact serialization
- `POST /api/service-requests` — "Request a Service Not Listed" with intelligent demand grouping
- `POST /api/ai/assistant` — Auth-gated NearHelp AI Assistant grounded in real DB records

## Provider Management
- `GET /api/provider/dashboard` — Overview, works ledger, bookings, custom submissions
- `PUT /api/provider/profile` — Update bio, availability, phone privacy mode, skills, working hours
- `POST /api/provider/services` — Attach existing profession OR submit a new custom profession
- `POST /api/provider/locations` — Add coverage area (private residential address never exposed publicly)
- `POST /api/provider/portfolio` & `POST /api/provider/verifications` — Portfolio & credentials
- `PUT /api/provider/subscription` — Free / Pro / Business plan selection

## Bookings, Quotations, Reviews & Messages
- `GET /api/customer/dashboard` — Customer bookings, saved providers, quotations, notifications
- `GET /api/bookings` / `POST /api/bookings` — Create booking with automatic 2% app fee calculation
- `PATCH /api/bookings/:id/status` — Update booking lifecycle (`accepted`, `work_started`, `completed`, `cancelled`, reschedule)
- `POST /api/quotations/request` & `POST /api/quotations` & `POST /api/quotations/:id/respond` — Multi-quotation broadcast & comparison
- `GET /api/messages` / `POST /api/messages` — In-platform messaging & callback requests
- `POST /api/reviews` — Verified-booking review strictly gated to completed bookings
- `POST /api/reviews/:id/respond` & `POST /api/reviews/:id/flag` — Provider response & review flagging

## Administrator Control Panel (`role == "admin"`)
- `GET /api/admin/overview` — Platform KPIs, grouped missing-service demand, 2% fee totals
- `GET /api/admin/categories/submissions` & `POST /api/admin/categories/submissions/:id/review` — Approve, reject, merge duplicates, publish & notify requesting customers
- `POST /api/admin/categories` & `PUT /api/admin/categories/:id` — Manage professions, translations & synonyms
- `GET /api/admin/users` & `PATCH /api/admin/users/:id` — Verify providers & suspend/unsuspend users
- `GET /api/admin/bookings`, `GET /api/admin/reviews`, `PATCH /api/admin/reviews/:id`, `GET /api/admin/audit-logs`
