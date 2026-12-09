# Purnashish Atroliya — AI Engineer Portfolio & Q&A Platform

A full-stack personal portfolio, private visitor query management system, real email reply dashboard, and selective public Q&A platform (**ASK. LEARN. BUILD.**) built on Node.js, Express, and PostgreSQL (with automatic local SQLite development support).

## Architecture Overview

- **Frontend**: Semantic HTML5, responsive dark charcoal/electric-blue/violet CSS (`styles.css`, `admin.css`), vanilla JavaScript (`script.js`, `projects.js`, `admin.js`), and the integrated 3D semi-realistic developer avatar (`assets/avatar-3d.webp` & `assets/avatar-3d.jpg`).
- **Backend (`src/`, `server.js`)**: Express 5 REST API with Helmet CSP/security headers, strict CORS allowlisting, rate limiting, `scrypt` password hashing, HTTP-only session cookies, and CSRF token protection.
- **Database (`db/migrations/001_init.sql`, `src/db/index.js`)**:
  - **Production**: PostgreSQL (`DATABASE_URL`, e.g., Supabase, Neon, Render, or Railway PostgreSQL), plus optional Supabase RLS policies (`db/supabase-rls.sql`).
  - **Local Development**: Built-in `node:sqlite` (`./data/portfolio.sqlite`) when `DATABASE_URL` is left empty.
- **Email Delivery (`src/services/email.js`)**: Outgoing visitor replies and admin query notifications via **Resend API** (`RESEND_API_KEY`) or **SMTP** (`SMTP_HOST` / `nodemailer`). Delivery status (`sent`, `failed`, `not_configured`) is honestly recorded in the database.

---

## Local Development Setup

### Prerequisites
- Node.js `>= 22.5.0` (tested on `v24.17.0`)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Update `.env` with a strong random `SESSION_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Initialize the database & create your private admin account
Run the interactive admin setup CLI (never commits or hardcodes passwords):
```bash
npm run setup-admin
```

### 4. Start the server
```bash
npm start
```
Open:
- Public Portfolio: `http://localhost:3000/`
- Private Admin Dashboard: `http://localhost:3000/admin`

### 5. Run automated tests
```bash
npm test
```

---

## Database Schema & Migrations

The schema in `db/migrations/001_init.sql` creates 5 normalized tables:
1. `admin_users` — Authorized admin identity (`email`, salted `scrypt` `password_hash`).
2. `admin_sessions` — Hashed session tokens, CSRF tokens, IP/User-Agent metadata, and expiration timestamps.
3. `queries` — Private visitor submissions (`query_id`, `full_name`, `email`, `category`, `subject`, `message`, `status`, `is_read`, `is_archived`, timestamps).
4. `replies` — Chronological reply log (`reply_id`, `query_id`, `sender_type`, `message`, `delivery_status`, `delivery_provider`, `delivery_error`, `provider_message_id`, `sent_at`).
5. `public_qna` — Selectively approved public Q&A (`qna_id`, optional `original_query_id`, `public_question`, `public_answer`, `category`, `tags`, `is_published`, `approved_by`, `published_at`).

Run schema migration manually against PostgreSQL:
```bash
npm run migrate
```
If using **Supabase**, also execute `db/supabase-rls.sql` in the Supabase SQL Editor to lock down direct PostgREST `anon`/`authenticated` table access.

---

## Email Service Setup (Resend or SMTP)

Outgoing replies from `/admin` and new-query notifications are sent through real email providers. **No fake delivery is simulated.**

### Option A: Resend (Recommended for Production)
1. Create an account at [resend.com](https://resend.com) and verify your domain (or use Resend's sandbox sender during initial testing).
2. Add to `.env` / hosting environment variables:
   ```env
   RESEND_API_KEY=re_xxxxxxxxxxxxx
   EMAIL_FROM=Purnashish Atroliya <hello@yourdomain.com>
   NOTIFY_ADMIN_EMAIL=purnashatroliya0116@gmail.com
   ```

### Option B: SMTP (e.g., Brevo, Postmark, Mailgun, or Gmail App Password)
```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
EMAIL_FROM=Purnashish Atroliya <purnashatroliya0116@gmail.com>
```

> **Note on Inbound Replies**: Outgoing email replies from `/admin` to the visitor's email are delivered with `Reply-To` set to your `ADMIN_EMAIL`, so when a visitor replies back in their email client, it arrives directly in your personal inbox (`purnashatroliya0116@gmail.com`). Automatic inbound webhook parsing back into the dashboard is not enabled by default without a verified inbound domain MX setup.

---

## Production Deployment Guide

> **Important**: Never deploy to serverless or ephemeral cloud hosts using local SQLite (`./data/portfolio.sqlite`). Always set a persistent PostgreSQL `DATABASE_URL` in production.

### Option 1: Render / Railway / Fly.io (Recommended Full-Stack Node Hosting)
1. Provision a managed PostgreSQL database (Supabase, Neon, or Render Postgres).
2. Connect your GitHub repository (`purnashish-portfolio` root).
3. Set Build Command: `npm install` and Start Command: `npm start`.
4. Configure Environment Variables:
   - `NODE_ENV=production`
   - `DATABASE_URL=postgresql://...`
   - `DATABASE_SSL=true`
   - `SESSION_SECRET=<64+ char random hex>`
   - `ADMIN_EMAIL=purnashatroliya0116@gmail.com`
   - `SITE_URL=https://your-domain.com`
   - `ALLOWED_ORIGINS=https://your-domain.com`
   - `RESEND_API_KEY=...` & `EMAIL_FROM=...`
5. Run one-time setup from your deployment shell (or locally pointing `.env` `DATABASE_URL` to production):
   ```bash
   npm run migrate
   npm run setup-admin
   ```

### Option 2: Vercel (`vercel.json` + `api/index.js` included)
1. Import the project into Vercel.
2. Add the same production environment variables (`DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL`, `SITE_URL`, `ALLOWED_ORIGINS`, `RESEND_API_KEY`, `EMAIL_FROM`).
3. Run `npm run migrate` and `npm run setup-admin` once against your `DATABASE_URL`.
4. Deploy! `vercel.json` routes `/`, `/admin`, `/projects/*`, and `/api/*` through `api/index.js`.

### Database Backups
- **Managed PostgreSQL (Supabase / Neon / Render)**: Enable automated daily snapshots and verify point-in-time recovery.
- **Manual `pg_dump` backup**:
  ```bash
  pg_dump "$DATABASE_URL" --no-owner --no-acl -Fc -f backup-$(date +%Y%m%d).dump
  ```

---

## Security & Privacy Highlights

- **Explicit Static Allowlist**: `server.js` / `src/app.js` only serves explicit public frontend files and `/assets` — `server.js`, `.env`, `src/`, `db/`, and SQLite files can never be requested over HTTP.
- **Private-by-Default Queries**: Every submitted query is private (`public_qna` is a separate curated table). Public Q&A responses never expose `full_name`, `email`, or `original_query_id`.
- **Auth & CSRF**: `scrypt` salted password hashes, constant-time token verification (`crypto.timingSafeEqual`), HMAC-SHA256 hashed DB session tokens in `HttpOnly; SameSite=Lax; Secure` cookies, and per-session CSRF tokens on all admin mutations.
- **Abuse Controls**: IP rate limiting on `/api/queries` and `/api/admin/login`, honeypot spam field, and strict server-side length/format validation.

## Verification Notes
- AutoGuard AI uses synthetic telemetry and rules-based demo scoring as documented by its repository.
- MediLens is an informational report-analysis prototype, not a medical diagnosis tool.
- SkillProofAI uses a deterministic taxonomy-based engine per its README, not generative AI.
