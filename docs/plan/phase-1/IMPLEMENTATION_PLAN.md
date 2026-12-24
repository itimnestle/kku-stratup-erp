# Phase 1 — Implementation plan, gap analysis and delivered scope

Source of requirements: `docs/plan/KKU_STARTUP_ERP_Phase1_Claude_Code_Master_Prompt.md` (whole document).
Scope rule: no Phase 2 work until Phase 1 meets its Definition of Done (prompt §12).

## 1. Gap analysis (FDN-01) — state before Phase 1

| Area | Found in repo | Gap vs prompt | Action |
|---|---|---|---|
| Stack | React 19, Vite 8, Tailwind 4, custom router, Express, `postgres`, Supabase Auth (Google) | Prompt suggests a structure but does not require changing the stack | Keep stack (ADR-001) |
| Database | Legacy ERP tables (001–003): profiles, tasks, events, finance, assets, documents, teams; RLS with no policies; server-side role checks | No Phase 1 schema (22 tables), no RBAC/scopes, no terms/appointments history, no audit | Additive migrations 004–019 |
| Auth | Google sign-in; `profiles.role` member/committee/admin; bootstrap admin email in env | No invitation flow, no account↔member linkage, no scoped grants, hard-coded bootstrap email in `.env.example` | Invitations, user_accounts, grants, ops bootstrap; email removed from example |
| Org data | Core-team positions as free fields on profiles | 6 departments / 30 position types as master data; appointments per term | Seeds + appointment model |
| Privacy | Server is the only DB client | Field visibility, contact visibility, private identifiers separated | member_private, visibility columns, safe projections |
| Testing | none | unit, DB integration, RLS, E2E, performance, restore | Vitest + embedded PostgreSQL, Playwright |
| Local dev | Real Supabase only (IPv6 direct; pooler workaround) | Disposable local DB, synthetic data | `npm run dev:local` (embedded PostgreSQL + shim) |

Assumptions (confirm with owner): handbook draft v1.0 (24 Dec 2569) names the departments and positions (OWNER-01). Terms are half-open and one CURRENT at a time (OWNER-02). Allowed sign-in domains are configurable (`ALLOWED_EMAIL_DOMAINS`). The faculty list comes from the owner (OWNER-03).

## 2. Plan (dependency order, as executed)
1. **DB foundation:** 004 extensions and `app` schema → 005 master data → 006 member records → 007 terms/appointments and rules → 008 RBAC → 009 audit, invitations, imports
2. **Authorization:** 010 effective grants, scope helpers, RLS policies, table grants → 014 function privileges
3. **Business operations:** 011 member RPCs → 012 org/IAM/master/import RPCs → 013 read models → 016 photo access
4. **Seeds:** 015 (idempotent) + `server/seeds/demo.sql` (local synthetic only)
5. **Server API** `/api/v1` (`server/p1`): request context, JWT identity, `withActor` (role `authenticated` + claims), validation, error contract, rate limits, audit of denials
6. **Frontend** `src/p1`: session/access states, shell and navigation, pages per module
7. **Quality:** integration suite → fixes (017) → UI integration fixes (018) → E2E → performance (019) → restore rehearsal → docs

## 3. Delivered screens (routes)

| Route | Screen | Who sees it |
|---|---|---|
| `/login` | Google sign-in (+ local demo panel in `dev:local`) | everyone signed out |
| `/accept-invite?token=…` | Invitation acceptance (token removed from URL on capture) | invitee |
| `/dashboard` | Counts, distributions, vacancies, completion, recent activity, shortcuts; term selector | `dashboard.read` (aggregate for core/advisor) |
| `/core-team` | Registry: search, filters, sort, pagination, export | `members.read` (scope-limited) |
| `/core-team/new` | Add member (+ optional appointment) | `members.create` |
| `/core-team/:id` | Member detail: overview, academic, contacts, skills, appointments, account, audit | by scope |
| `/my-profile` | Own profile, privacy settings, photo, skills, contacts, completion | every active account |
| `/organization/chart` · `/departments` · `/positions` · `/terms` · `/appointments` | Org chart as-of date, master data, term lifecycle, appointment lifecycle | `organization.read` / manage perms |
| `/directory`, `/directory/:id` | Member directory (safe projection), profile cards | `directory.read` |
| `/skills` | Skill catalog, member counts, manage catalog | `directory.read` / `skills.catalog.manage` |
| `/admin/users` · `/invitations` · `/roles` · `/master-data` · `/import` · `/audit` | Accounts, invitations, roles & grants, faculties/majors/skills, import/export, audit log | per admin permission |
| Access screens | Pending, not invited, blocked, session error, waiting for appointment | by account state |
| Legacy `/tasks` `/events` `/announcements` `/finance` `/assets` `/documents` `/teams` | Frozen pre-Phase-1 modules | legacy `profiles.role` |

## 4. API `/api/v1` (server/p1/routes)

| File | Endpoints |
|---|---|
| `me.ts` | `GET /session`, `POST /auth/accept-invitation`, `GET/PATCH /me/profile`, `PUT /me/contacts`, `PUT/DELETE /me/skills/:skillId`, `POST/DELETE /me/photo`, `POST/DELETE/GET /members/:id/photo` |
| `members.ts` | `GET/POST /members`, `GET/PATCH /members/:id`, `PUT /members/:id/contacts`, `POST /members/:id/status`, `POST /members/:id/skills/:skillId/verify`, `GET /members/:id/audit` |
| `organization.ts` | `GET /organization/chart`, `GET/POST/PATCH /organization/departments`, `…/positions`, `GET/POST/PATCH/DELETE /organization/terms`, `POST …/terms/:id/activate|close`, `GET/POST /appointments`, `POST /appointments/:id/activate|end|cancel|transfer|reports-to` |
| `directory.ts` | `GET /directory`, `GET /directory/:id`, `GET /skills`, `POST/PATCH /skill-categories`, `POST/PATCH /skills`, `GET /academics`, `POST/PATCH /faculties`, `POST/PATCH /majors`, `GET /dashboard` |
| `admin.ts` | `GET /admin/accounts`, `POST /admin/accounts/:userId/status|link|unlink`, `GET/POST /admin/invitations`, `POST /admin/invitations/:id/revoke`, `GET /admin/roles`, `GET/POST /admin/grants`, `POST /admin/grants/:id/revoke`, `GET /admin/audit-logs` |
| `imports.ts` | `GET /imports/template`, `GET /imports`, `POST /imports/preview`, `POST /imports/:id/commit`, `POST /members/export` |
| `dev.ts` (local only) | `GET /dev/users`, `POST /dev/login` — mounted only with `KKU_LOCAL_AUTH=1`, non-production, localhost DB, ≥32-char secret |

Error contract: `{ error: { code, message, fieldErrors? }, requestId }` (ADR-011).

## 5. Files added/changed (Phase 1)
- **Migrations:** `server/migrations/004_…` → `019_…` (16 files)
- **Server:** `server/p1/{core,input,member-input,import-parse,storage,dev,index}.ts`, `server/p1/routes/*.ts` (6), `server/ops/bootstrap.ts`, `server/local/supabase-shim.sql`, `server/seeds/demo.sql`; edits in `server/index.ts`, `server/db.ts`, `server/env.ts`
- **Frontend:** `src/p1/{api,types,session,hooks,Shell,ui}.ts(x)`, `src/p1/pages/{AccessPages,LocalLogin}.tsx`, `src/p1/pages/members/*` (9), `org/*` (12), `directory/*` (5), `admin/*` (9), `src/shared/p1.ts`; edits in `src/App.tsx`, `src/pages/Login.tsx`, `src/lib/supabase.ts`, `src/ui/Sheet.tsx`
- **Scripts:** `scripts/{local-pg,local-db,dev-local,check-migrations}.ts`
- **Tests:** `tests/helpers/*`, `tests/unit/*` (2), `tests/integration/*` (12 + fixtures), `tests/e2e/*` (3), `vitest.config.ts`, `playwright.config.ts`
- **Config/docs:** `tsconfig.json` (strict), `.env.example`, `.gitignore`, `.github/workflows/ci.yml`, `README.md`, `docs/plan/phase-1/*`

## 6. Out of scope (kept out until Phase 1 acceptance)
Prompt §1 "Out of scope": Phase 2 (projects, tasks, cross-department requests, approval workflow), Phase 3 (events, registration, QR attendance, recruitment), Phase 4 (finance, budget, expenses, assets), Phase 5 (partnerships CRM, mentors), Phase 6 (documents, meetings, knowledge base, handover), Phase 7 (performance, executive KPI, startup portfolio). Also excluded: payroll, accounting ledger, public-facing system, AI scoring. No tables or screens were added for future modules; the legacy pre-Phase-1 pages are left frozen, not extended.
