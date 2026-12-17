# 🛠️ NEARHELP — Every Service. Every Skill. Near You.

> *"Find People. Discover Skills. Get Services Done."*

[![Live 24/7 App](https://img.shields.io/badge/LIVE%2024%2F7%20APP-NEARHELP--MU--SEVEN.VERCEL.APP-10b981?style=for-the-badge&logo=vercel&logoColor=white)](https://nearhelp-mu-seven.vercel.app)
[![React 19](https://img.shields.io/badge/REACT-19-0a192f?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript 5](https://img.shields.io/badge/TYPESCRIPT-5-2563eb?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS 4](https://img.shields.io/badge/TAILWIND-4.0-0ea5e9?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Python Flask](https://img.shields.io/badge/PYTHON%20FLASK-3.1-0d9488?style=for-the-badge&logo=flask&logoColor=white)](https://flask.palletsprojects.com/)
[![Neon Postgres](https://img.shields.io/badge/NEON-POSTGRES-16a34a?style=for-the-badge&logo=postgresql&logoColor=white)](https://neon.tech/)

> 🌐 **Live 24/7 Website:** https://nearhelp-mu-seven.vercel.app  
> NearHelp is deployed 24/7 on Vercel's global network with a persistent **Neon Postgres** cloud database and real-time email OTP verification delivered straight to your phone and desktop inbox!

---

## ✨ Features

- 🤖 **Auth-Gated NearHelp AI Assistant:**
  - Floating conversational AI assistant enabled after sign-in across all screens to match everyday problem descriptions (e.g., *"My bathroom tap is leaking"*, *"Need a Class 10 maths tutor"*) directly to real, registered local providers in the database—never fabricating providers, ratings, or prices.
- 🔍 **Universal Fuzzy & Multilingual Search Engine:**
  - Searches across profession names, skills, problem intents, common spelling mistakes (`"plumer"`), and local language terms in **English**, **Telugu (`తెలుగు`)**, and **Hindi (`हिन्दी`)** with voice search and 10 sorting/filtering modes.
- 🧩 **Open-Ended Dynamic Profession System:**
  - Any person providing any legitimate service can register—even if their profession is not in the initial catalog. Providers submit custom professions while Administrators approve, reject with reason, merge duplicates, and publish synonyms/translations.
  - Includes **Request a Service Not Listed** for seekers with automatic demand grouping and notifications when a matching category or provider goes live.
- 📍 **Location-Based Discovery & Interactive Maps:**
  - Browser GPS geolocation, manual city/town/locality/PIN code search, adjustable radius (`1–50+ km`), Haversine distance calculation, and interactive **Leaflet** maps without exposing private residential addresses publicly.
- 💼 **Works Done / Ordered Works Ledger & 2% Transparent App Charge:**
  - Both **Service Provider** and **Service Seeker** profile sections display total **No. of Works Done / Ordered Works** along with every work's **Date**, **Gross Price**, **2% App Charge Deducted**, and **Net Amount**.
- 📅 **Complete Booking, Multi-Quotation & Verified Review Lifecycle:**
  - Broadcast service requests for competitive itemized estimates (labour + material + 2% fee breakdown), track bookings from Pending to Completed, reschedule/cancel, and publish **verified-booking reviews** strictly gated to completed bookings.
- 📱 **Progressive Web App (PWA) & Mobile Installation:**
  - Installable directly to Android/iOS home screens via Chrome/Safari without an app store, opening in standalone mode with native icon and Deep Navy / Teal theme colors.
- 🔒 **30-Day Persistent Login & Multi-User Isolation:**
  - Secure HTTP-only session cookies (`UserSession` in Postgres) paired with Dual-Tier persistence (`localStorage` + `/api/profile/sync`) keep users signed in across days/weeks while isolating every email's onboarding and personal data.
- 🔐 **Real-Time Email OTP Authentication:**
  - Live 6-digit OTP email delivery powered by **Gmail SMTP** with rate limiting, attempt throttling, and salted SHA-256 hashing.
- 🛡️ **Privacy-First Contact & Admin Governance:**
  - Provider phone/WhatsApp links stay protected until explicit consent or qualifying booking; includes QR-code provider business cards, in-platform messaging, callback requests, data export, account deletion, and a full Admin Control Panel with audit logs and Recharts analytics.
- 🌓 **Dark / Light Mode & Premium Gradient UI:**
  - Sleek responsive interface with Deep Navy + Teal accents, dark/light theme toggle, and smooth hover/touch color-gradient highlights.

---

## 🛠️ Tech Stack

- **Frontend:** React 19 + Vite, TypeScript 5
- **Styling:** Tailwind CSS v4, Framer Motion
- **Icons & Maps:** Lucide React, Leaflet (OpenStreetMap), QRCode.react
- **Charts:** Recharts
- **Backend:** Python Flask 3.1, SQLAlchemy 2.0, bcrypt
- **Database:** Persistent Cloud **Neon Postgres** (`psycopg`) + SQLite fallback for local tests
- **Email Delivery:** Real-time Gmail SMTP (`smtplib` with TLS)
- **Hosting:** Vercel Global Network (24/7 Uptime)

---

## 🚀 Live Access & Quick Start

### 🌐 Access Live (No Installation Needed)
Visit **https://nearhelp-mu-seven.vercel.app** from any phone, tablet, or PC.

### Local Development
1. **Clone the repository:**
   ```bash
   git clone https://github.com/sriramganapuram702-beep/nearhelp.git
   cd nearhelp
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your `DATABASE_URL` (optional locally—defaults to SQLite) and Gmail SMTP credentials (`SMTP_EMAIL`, `SMTP_APP_PASSWORD`).
3. **Install dependencies:**
   ```bash
   npm install
   pip install -r requirements.txt
   ```
4. **Run backend & frontend:**
   ```bash
   # Terminal 1 (Flask API on port 5000)
   python -m backend.run

   # Terminal 2 (Vite React on port 5173)
   npm run dev
   ```
   *(Or run `.\start-nearhelp.ps1` on Windows PowerShell.)*
5. **Run verification tests & production build:**
   ```bash
   pytest -v
   npx tsc --noEmit
   npm run build
   ```

---

## 📚 Additional Documentation
- [REST API Reference](docs/API.md)
- [Deployment, Backup & Admin Guide](docs/DEPLOYMENT_AND_ADMIN.md)
