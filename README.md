# KKU STARTUP ERP

ระบบบริหารชมรม KKU STARTUP: ทะเบียนคณะทำงาน, โครงสร้างองค์กรตามวาระ, สมุดรายชื่อ/ทักษะ, นำเข้า–ส่งออก และสิทธิ์แบบ RBAC + RLS

React 19 + Vite + Tailwind 4 (frontend) served together with an Express API on one port.
Data lives in **PostgreSQL (Supabase)**; sign-in uses **Supabase Auth (Google)**.

```
browser ──(Supabase Auth: Google login)──▶ Supabase Auth
   │
   └── /api/v1/* + Bearer access token ──▶ Express (server/p1) ──▶ PostgreSQL
                                             each request runs as role `authenticated`
                                             with the caller's JWT claims → RLS applies
```

The browser never talks to the database. Phase 1 tables have RLS policies for reads and no client
write privileges; every change goes through audited `SECURITY DEFINER` functions in schema `app`.

> **Phase 1 status:** complete for local/test review. Production use needs the owner steps in
> [docs/plan/phase-1/HANDOVER.md](docs/plan/phase-1/HANDOVER.md) (Supabase project, Google OAuth,
> first administrator, real data import, UAT).

## Quick start (local, no Supabase needed)

**Prerequisites:** Node.js 20+ (24 recommended).

```bash
npm install --legacy-peer-deps
npm run dev:local          # → http://localhost:8090
```

`dev:local` starts an embedded PostgreSQL 17 in `.local/pg-data` (port 54329), applies every migration,
loads **synthetic** demo data on a fresh database and enables local sign-in. Pick a demo account on the
login page (all fictional, domain `demo.kku-startup.test`):

| Account | Shows |
|---|---|
| `admin` | ผู้ดูแลระบบสูงสุด — every screen including Administration |
| `registrar` | ผู้ดูแลทะเบียนสมาชิก — registry, invitations, master data, import |
| `president` | คณะกรรมการบริหาร — whole-club registry, appointments |
| `head.tec`, `head.mkt` | หัวหน้าฝ่าย — own department only |
| `core` | สมาชิกคณะทำงาน — directory, own profile |
| `advisor` | ที่ปรึกษา — dashboard summary, directory |
| `alumni` | ศิษย์เก่า — own profile only |
| `pending`, `blocked`, `outsider` | access states (waiting, suspended, not invited) |

`npm run dev:local -- reset` wipes the local database and reloads the demo data (local only).
Local sign-in is refused in production and against any non-localhost database.

## Connect to Supabase

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` (Session pooler, see below),
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `ALLOWED_EMAIL_DOMAINS`, `PUBLIC_ORIGIN`.
2. Supabase Dashboard → **Authentication → Providers → Google**: enable with your Google OAuth client.
   The client's authorized redirect URI is `https://<PROJECT-REF>.supabase.co/auth/v1/callback`.
   **Authentication → URL Configuration**: add your site URL (e.g. `http://localhost:8080`).
3. Apply migrations: `npm run db:migrate` (additive; tracked in `schema_migrations`).
4. Sign in once with the first administrator's Google account, then:
   `npm run ops:bootstrap -- --email <that address> --reason "ผู้ดูแลระบบคนแรก ตามมติ…"`
5. `npm run dev` → http://localhost:8080

**IPv6 note:** the direct host `db.<ref>.supabase.co` is IPv6-only. If you see `ENOTFOUND`/`ENETUNREACH`,
use the **Session pooler** string (`*.pooler.supabase.com:5432`).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev:local` | Embedded PostgreSQL + synthetic data + local sign-in on :8090 |
| `npm run dev` | Express + Vite (HMR) on `PORT` using `.env` |
| `npm run build` / `npm start` | Build `dist/` / serve it with the API in production mode |
| `npm run db:migrate` | Apply pending `server/migrations/*.sql` |
| `npm run db:check` | Clean install on a throw-away DB + catalog/seed/RLS counts |
| `npm run typecheck` (= `lint`) | `tsc --noEmit` (strict) |
| `npm test` | Unit + DB integration tests (throw-away embedded PostgreSQL) |
| `npm run test:e2e` | Playwright against the local stack (`npx playwright install chromium` once) |
| `npm run push:keys` | Generate Web Push (VAPID) keys into `.env` once (`-- --print` to only print) |
| `npm run ops:bootstrap` | First/recovery administrator (audited, refuses if one exists) |

## Documentation

- [docs/plan/phase-1/IMPLEMENTATION_PLAN.md](docs/plan/phase-1/IMPLEMENTATION_PLAN.md) — gap analysis, plan, routes
- [docs/plan/phase-1/CHECKLIST.md](docs/plan/phase-1/CHECKLIST.md) — EPIC checklist with evidence
- [docs/plan/phase-1/DECISIONS.md](docs/plan/phase-1/DECISIONS.md) — ADRs
- [docs/plan/phase-1/SCHEMA.md](docs/plan/phase-1/SCHEMA.md) — tables, constraints, functions, migrations
- [docs/plan/phase-1/RBAC_MATRIX.md](docs/plan/phase-1/RBAC_MATRIX.md) — roles, permissions, scopes
- [docs/plan/phase-1/TEST_REPORT.md](docs/plan/phase-1/TEST_REPORT.md) — commands and results
- [docs/plan/phase-1/HANDOVER.md](docs/plan/phase-1/HANDOVER.md) — owner tasks, operations, privacy, backup/restore
- [CONTRIBUTING.md](CONTRIBUTING.md) — branches (`main` ← `test` ← `nest`/`boat`/`bank`) and PR rules

## Legacy modules

Tasks, events, announcements, finance, assets, documents and startup teams are the pre-Phase-1 modules.
They are frozen (not extended in Phase 1), keep their own `profiles.role` approval, and appear under
"งานชมรม (ระบบเดิม)" in the menu.
