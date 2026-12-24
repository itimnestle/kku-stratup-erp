# Phase 1 — Implementation checklist (prompt §10)

`[x]` = done with evidence · `[ ]` = not done, status stated. Evidence paths are relative to the repository root.
T = `docs/plan/phase-1/TEST_REPORT.md`. Last updated 2026-12-24, after the final test run.

**Summary: 89 / 94 done.** Remaining: FDN-04 (PARTIAL), DB-12 (PARTIAL), IAM-01 (BLOCKED: OAuth credentials),
UX-02 (DEVIATION, owner decision), QA-12 (AI part done; owner acceptance pending).

| Epic | Done |
|---|---|
| FDN | 6 / 7 |
| DB | 11 / 12 |
| IAM | 9 / 10 |
| MEM | 12 / 12 |
| ORG | 10 / 10 |
| SKL | 6 / 6 |
| DASH | 5 / 5 |
| IMP | 7 / 7 |
| ADM | 7 / 7 |
| UX | 5 / 6 |
| QA | 11 / 12 |

## EPIC FDN — Foundation
- [x] FDN-01 Repo, dependencies, Git status, existing DB/auth reviewed. Gap analysis is in IMPLEMENTATION_PLAN.md §1. User work in progress was preserved (nothing deleted or overwritten; no commits)
- [x] FDN-02 ADRs in DECISIONS.md (stack, migrations, auth boundary, enums, scopes, dates, invitations, imports, photos, errors, RLS performance)
- [x] FDN-03 TypeScript `strict: true` (0 errors). `npm run lint` = strict typecheck. Build passes. `server/env.ts` validates required env and fails fast. `.env.example` documents every variable without values. *Note:* no ESLint rules or formatter are configured for `src/` (P2; the type check is the lint gate)
- [ ] FDN-04 **PARTIAL.** Local migration workflow is done: `npm run dev:local`, `npm run dev:local -- reset` (local only), `npm run db:check`, embedded PostgreSQL + Supabase shim. **Generated DB types are missing:** there was no Supabase CLI/project in this environment, so client types are hand-written in `src/p1/types.ts` and `src/shared/p1.ts`. Owner/dev can add `supabase gen types` once the project exists
- [x] FDN-05 Feature layout `server/p1/*`, `src/p1/*`. Shared tokens in `src/index.css`, primitives in `src/ui`. Supplied club logo and K icon (`public/brand/`)
- [x] FDN-06 `npm test`, `test:unit`, `test:integration`, `test:e2e`. `.github/workflows/ci.yml` runs typecheck, tests and build on PRs to `test`/`main`. It has not been pushed or run in the cloud
- [x] FDN-07 README quickstart and synthetic demo accounts (`demo.kku-startup.test`). No real secrets

## EPIC DB — Schema & master data
- [x] DB-01 22 application tables with PK/FK/CHECK/UNIQUE/EXCLUDE and indexes (SCHEMA.md table, generated from the catalog)
- [x] DB-02 `updated_at`/`version` triggers. Normalized email/code constraints
- [x] DB-03 6 departments and 30 position types seeded (TH/EN/code/tier verified from the DB, SCHEMA.md)
- [x] DB-04 8 skill categories and 41 skills. Faculties/majors come via admin UI or import template. Demo uses synthetic "(ตัวอย่าง)" faculties only, with no claim of a complete KKU list (OWNER-03)
- [x] DB-05 7 roles, 27 permissions, 81 role_permissions. Seed is idempotent (smoke.test.ts AT-01, seeded twice)
- [x] DB-06 Faculty–major composite FK (AT-04). Member code from a sequence inside the insert (race-safe, unique)
- [x] DB-07 Single CURRENT term (unique partial index), valid dates, no overlap (exclusion constraint). terms.test.ts
- [x] DB-08 Appointment ranges, primary overlap, member+position overlap, capacity with lock, reports_to same term / no self / no cycle. organization.test.ts AT-07/AT-10
- [x] DB-09 Transactional lifecycle RPCs. Constraints verified through direct DB writes and API (organization, terms, iam tests)
- [x] DB-10 RLS on every public table, including legacy (`tables_without_rls = 0`). No client write grants. Safe projections (`directory_search`). Photo access through an authorized proxy (ADR-010)
- [x] DB-11 Clean install (`npm run db:check`, Vitest template DB per run) and seed twice. Upgrade on a populated DB (019 via dev-local). Restore rehearsal. No destructive production operations
- [ ] DB-12 **PARTIAL.** SCHEMA.md (migrations, tables, constraints, invariants, functions, seeds) is generated from the actual catalog. Generated TypeScript DB types are missing (see FDN-04)

## EPIC IAM — Identity, Authentication, Authorization
- [ ] IAM-01 **BLOCKED (real Google OAuth callback).** Login screen, Supabase session refresh and logout are implemented and work with local identities. The real Google callback needs owner credentials (OWNER-05/10). It is not claimed as passed
- [x] IAM-02 Pending/denied screens for verified but uninvited users. Domain allowlist via `ALLOWED_EMAIL_DOMAINS` (synced to `app.config`). E2E access states
- [x] IAM-03 Invitations: create, revoke, expire, accept with verified email, supersede (audited). iam.test.ts AT-05, E2E journey
- [x] IAM-04 Atomic linkage in `accept_invitation`/`link_account`. One account per member, no wrong-email link, token race (iam.test.ts)
- [x] IAM-05 `npm run ops:bootstrap` (audited, refuses if a SUPER_ADMIN exists unless `--recovery`, requires an existing auth user and a reason). No hard-coded credentials. Refusal paths tested locally. Runbook in HANDOVER.md
- [x] IAM-06 7 roles and scoped grants. Checks in RLS, RPC and routes (RBAC_MATRIX.md, access_matrix.test.ts)
- [x] IAM-07 Permission-aware navigation and guards. 401 → login, 403 Forbidden, 404 NotFound. E2E core-member checks
- [x] IAM-08 Only `roles.grant` may grant/revoke. No self-grant. Last-admin invariant under concurrency. Every change audited (iam.test.ts AT-21/22)
- [x] IAM-09 Block/revoke takes effect immediately (live `effective_grants`). Invalid term/appointment grants denied
- [x] IAM-10 Every matrix cell tested with distinct synthetic actors. Direct SQL as `authenticated`, plus API and forged-token attempts (access_matrix, rls, iam tests; e2e/api.spec.ts)

## EPIC MEM — Member management
- [x] MEM-01 Registry table (desktop) and cards (phone). Server-side search, filter, sort and pagination
- [x] MEM-02 Add Core Team member, advisor or alumni, with an optional appointment in the same transaction (E2E journey)
- [x] MEM-03 Faculty/major/year with master-data validation (AT-02/04)
- [x] MEM-04 Admin edit with version check (409 + reload prompt). Duplicate student ID → 409 with a field message (unique index). Import flags duplicate IDs (error) and same names (warning). Status lifecycle with reason
- [x] MEM-05 Detail tabs: overview, academic, contacts, skills, appointments, account — each gated by permission
- [x] MEM-06 10 contact kinds incl. LINE/Instagram/Facebook, visibility PRIVATE/DEPARTMENT/DIRECTORY (AT-12). Client validator matches the DB CHECK (contact_parity.test.ts)
- [x] MEM-07 Motto, personal vision, club vision, about, interests, skills
- [x] MEM-08 My Profile whitelist. Member code, status and role cannot be changed (AT-11)
- [x] MEM-09 Photo upload: validated, re-encoded, private proxy, replace/remove, old object cleaned up (AT-15 e2e/api.spec.ts)
- [x] MEM-10 Status change requires an explicit reason. History preserved. Archived members hidden from the directory, access follows (AT-24)
- [x] MEM-11 Completion % and missing items. Optional private fields are not penalized
- [x] MEM-12 CRUD success/denied, stale edits and storage covered across integration, API and browser tests

## EPIC ORG — Organization management
- [x] ORG-01 Departments page, 6 seeded, master edit
- [x] ORG-02 30-position catalog with TH/EN, tier and department. Positions are never deleted, only deactivated. The appointment trigger refuses new appointments to inactive positions (007 `tg_appointment_rules`)
- [x] ORG-03 Terms: draft, current, closed. Term selector on dashboard, chart and appointments
- [x] ORG-04 Appointment create, then planned → active, with date, capacity and primary checks
- [x] ORG-05 Transfer, end and cancel are atomic and audited. Previous periods retained (AT-08)
- [x] ORG-06 Reporting lines: same term/range, no self, no cycle (AT-10)
- [x] ORG-07 Org chart from real data. Advisors shown as a separate group. Grouped by department. Vacancies and unassigned shown
- [x] ORG-08 Appointment history across terms on member detail and My profile, by scope
- [x] ORG-09 Closing a term revokes term grants and does not carry roles over. An early close shortens the window (terms.test.ts)
- [x] ORG-10 Current vs historical, concurrency, capacity, no orphan links (organization/terms tests)

## EPIC SKL — Directory & skills
- [x] SKL-01 Directory cards with safe visibility. Profile link to the registry only when the record is in scope (`canOpenRecord`)
- [x] SKL-02 Filters: skill, category, minimum proficiency, department, faculty, year, text
- [x] SKL-03 Skill catalog CRUD and deactivation. Categories. Duplicate names prevented
- [x] SKL-04 Member skills: add/edit/remove, proficiency 1–5, self-reported badge
- [x] SKL-05 Scoped verification. Reset to self-reported on edit. Audited (AT-13/14, ui_fixes.test.ts)
- [x] SKL-06 Hidden skills, contacts and photos, and count leakage (directory_dashboard.test.ts AT-16)

## EPIC DASH — Dashboard
- [x] DASH-01 Distinct active Core Team, advisors, departments and position types from the DB
- [x] DASH-02 Department, faculty, year and skill distributions. Profile completion
- [x] DASH-03 Term-aware and permission-aware aggregates. Distinct counting. "Historical" label for closed terms (AT-17)
- [x] DASH-04 Empty, error and loading states. Vacancies. Responsive (screenshots)
- [x] DASH-05 Aggregate accuracy and isolation per role (directory_dashboard.test.ts)

## EPIC IMP — Import & Export
- [x] IMP-01 CSV UTF-8 (BOM) and XLSX templates. Thai headers. Field notes
- [x] IMP-02 Preview with row-level errors named by template column. 5 MB / 1,000-row limits. Formulas never evaluated (unit tests)
- [x] IMP-03 Create-only by default. Explicit UPDATE mode with member code and expected version. Permission checked
- [x] IMP-04 Atomic commit, idempotency key, rollback on error. No raw file stored. Staged rows expire to NULL
- [x] IMP-05 Export uses a field allowlist and filters. Safe default projection. Formula-safe cells
- [x] IMP-06 Sensitive export needs `exports.sensitive` plus a read permission per field. Confirmation in the UI. Audited (`log_access`)
- [x] IMP-07 Invalid, duplicate, partial and repeated imports, malicious formulas, restricted export (imports.test.ts, unit, e2e/api.spec.ts)

## EPIC ADM — Administration
- [x] ADM-01 Accounts: approve, link, block, revoke, unlink (reason required). Linking rules
- [x] ADM-02 Invitations list with statuses. Resend = new invitation that supersedes the old one (audited). Revoke
- [x] ADM-03 Grant UI with scope, eligible appointment, expiry (must be in the future) and reason. Revoke. Last-admin protection
- [x] ADM-04 Master data: faculties, majors, skills, categories (Admin → ข้อมูลหลัก). Departments, positions, terms (Organization)
- [x] ADM-05 Append-only audit log. Restricted to `audit.read`. Search and filters. Metadata redaction (field names/ids only)
- [x] ADM-06 Privacy settings (per-field visibility on My profile). Retention, exit and restore runbook in HANDOVER.md §5–6
- [x] ADM-07 Owner configuration and production approvals listed in HANDOVER.md

## EPIC UX — UI quality
- [x] UX-01 Sidebar (desktop), bottom bar + "เมนู" sheet (phone), term selectors, skip link
- [ ] UX-02 **DEVIATION — owner decision (OWNER-04).** Uses the **Anuphan** font and brand `#c0361a` from the user-approved redesign and the supplied logo, consistently across screens. The prompt proposes Kanit/#A83223; switching is a one-place token change in `src/index.css`
- [x] UX-03 Field-level errors, focus moved to the first invalid field, labelled inputs, keyboard sheets (focus trap, Escape, focus return)
- [x] UX-04 Screenshots at 360, 768 and 1440 (`docs/plan/phase-1/screenshots/`). Thai/EN wrapping checked. E2E phone project
- [x] UX-05 Empty, error, loading and success (toast) states. Reason sheets for sensitive actions
- [x] UX-06 Reviewed on synthetic records incl. long Thai names. Every screen runs on the real local DB, nothing mock-only

## EPIC QA — Quality gates
- [x] QA-01 `npm run typecheck` / `lint` / `build` pass (T)
- [x] QA-02 Unit tests: validation, normalization, date logic, import parsing, contact links, formula escaping (31)
- [x] QA-03 DB integration: constraints, migration/seed, atomic operations (196)
- [x] QA-04 RLS across anon and distinct roles with real `authenticated` role + JWT claims, no bypass (rls, access_matrix)
- [x] QA-05 E2E happy path: login → member + appointment → invitation → acceptance → directory → dashboard (journey.spec.ts)
- [x] QA-06 Negative cases: pending, blocked, outsider, wrong scope (browser). Revoked/expired links and grants (integration). Forged token, SVG with script, fake MIME, formula import (API/unit)
- [x] QA-07 Races: invitation acceptance, appointment capacity, term activation, mutual revoke / last admin
- [x] QA-08 Performance smoke on 2,000 synthetic members. Fixed per-row RLS cost (019): registry page ~2.6 s → ~0.1 s
- [x] QA-09 `npm audit` 0 vulnerabilities. Secret scan clean. `.env` git-ignored. Local auth hard-gated to localhost DB and non-production
- [x] QA-10 Restore rehearsal on an isolated local DB (pg_dump → pg_restore → identical counts). Production backups: OWNER-09
- [x] QA-11 Final run after all fixes: 244/244 Vitest, 25/25 E2E (incl. PWA/notifications), build OK, db:check OK (20 migrations)
- [ ] QA-12 **AI part done:** README, IMPLEMENTATION_PLAN, DECISIONS, SCHEMA, RBAC_MATRIX, TEST_REPORT, HANDOVER. **Pending:** the owner's baseline acceptance (OWNER-08). Nothing deployed to production

## Owner tasks (prompt §12.2) — not done by AI
- [ ] OWNER-01 … OWNER-12 — see HANDOVER.md §1

## Owner request after Phase 1: installable PWA + notifications (not part of the 94 items)
- [x] PWA-01 Installable: manifest (icons any/maskable, badge, screenshots, shortcuts), service worker, offline page; install button (Android/desktop) and iPhone steps — public/manifest.webmanifest, public/sw.js, src/p1/notify/pwa.ts, DeviceSetup.tsx; E2E notifications.spec.ts
- [x] PWA-02 Safe caching: /api never cached; update prompt; no-cache headers for sw.js/manifest — E2E cache check; production header check (T)
- [x] NTF-01 Automatic alerts from audited events to the people affected, never to the actor — 020 tg_audit_notify; notifications.test.ts
- [x] NTF-02 Prominent in-app alerts: HIGH red banner stays, NORMAL banner with countdown, unread badge on bell/nav/tab title/app icon, optional chime + vibration — NotificationsProvider.tsx; E2E live banner tests; screenshots reviewed
- [x] NTF-03 Web Push to closed apps (VAPID), dead-device cleanup, endpoint allowlist — server/p1/push.ts; notifications.test.ts (mocked push service)
- [x] NTF-04 Announcements by holders of notifications.send (club-wide or own department), confirm step, history, limits — NotificationsPage.tsx, 020 send_broadcast; integration + E2E
- [ ] NTF-05 **BLOCKED (owner):** real push on physical devices over HTTPS and real VAPID keys (OWNER-11/12); headless browsers cannot receive real push
