# Phase 1 — Test report

Environment: Windows 11, Node.js 24, embedded PostgreSQL 17.12 (`embedded-postgres` 17.12.0-beta.19), Playwright 1.66.1 (Chromium headless shell 1260).
All data is synthetic. No test touched the real Supabase project.
Date of the final run: 2026-12-24.

## Summary (final run, after all fixes)

| Gate | Command | Result |
|---|---|---|
| Typecheck (strict) | `npm run typecheck` (= `npm run lint` = `tsc --noEmit`) | ✅ 0 errors |
| Unit tests | `npm run test:unit` (part of `npm test`) | ✅ 31 passed, 0 failed |
| DB integration tests | `npm run test:integration` (part of `npm test`) | ✅ 196 passed, 0 failed |
| All Vitest | `npm test` | ✅ **15 files, 244 passed, 0 failed, 0 skipped** |
| E2E browser + API | `npm run test:e2e` | ✅ **25 passed** (12 browser, 1 full journey, 4 API, 8 PWA/notifications), 0 failed |
| Production build | `npm run build` | ✅ built (main chunk 456 kB / 133 kB gzip); `dist/sw.js` version stamped |
| Migration clean install | `npm run db:check` | ✅ 20 migrations applied on an empty DB; `tables_without_rls = 0` |
| Production headers | `server/index.ts --production` on a spare port | ✅ `sw.js`/manifest/`offline.html` no-cache, manifest `application/manifest+json`, hashed assets immutable, CSP `script-src 'self'` |
| Dependency audit | `npm audit` | ✅ 0 vulnerabilities |
| Secret scan | regex scan of tracked + untracked files (JWTs, `sb_secret_`, service-role, DB URLs with passwords) | ✅ none found; `.env` is git-ignored |
| Restore rehearsal | `pg_dump -Fc` → `pg_restore` into a scratch DB → compare | ✅ 36 tables, 478 rows identical, 0 tables without RLS, 103 `app` functions, 18→18 migrations (before 019) |

`npm run db:check` output (latest, empty database → all migrations → demo seed):
```
migrations 20 · phase1_tables 22 · departments 6 · positions 30 · skill_categories 8 · skills 41
roles 7 · permissions 28 · role_permissions 85 · tables_without_rls 0
demo: members 23 · appointments 24 · grants 15 · accounts 10
```
Upgrade path: 019 was applied to an existing, populated local database by `npm run dev:local` (no reset) without errors; the restore rehearsal also re-created the full schema from a dump.

## Vitest by file

| File | Passed | Covers |
|---|--:|---|
| `tests/unit/shared.test.ts` | 14 | formula-injection escaping, half-open date helpers, contact validation + safe links, display names |
| `tests/unit/server-input.test.ts` | 17 | request validation (trim/null/snake-case/control chars/calendar dates), `parseMember`, import header mapping, row building, error-column mapping, CSV/XLSX reading without formula evaluation |
| `tests/integration/smoke.test.ts` | 2 | AT-01 clean install + seed twice |
| `tests/integration/access_matrix.test.ts` | 7 | every role × permission through `app.my_access` |
| `tests/integration/members.test.ts` | 31 | AT-02/03/04/11/13/14/20/23/24 |
| `tests/integration/organization.test.ts` | 22 | AT-07 (capacity, races), AT-08 transfer, AT-10 reporting lines |
| `tests/integration/terms.test.ts` | 14 | AT-09 term lifecycle, early close, grants revoked |
| `tests/integration/iam.test.ts` | 38 | AT-05/06/21/22, invitation races, last-admin invariant under concurrent revokes |
| `tests/integration/rls.test.ts` | 30 | AT-12/23 RLS per actor, direct table access, legacy tables locked |
| `tests/integration/directory_dashboard.test.ts` | 18 | AT-16/17 directory leakage, dashboard aggregates per scope |
| `tests/integration/imports.test.ts` | 12 | AT-19 stage/commit/idempotency/rollback |
| `tests/integration/contact_parity.test.ts` | 11 | client validator ≡ database CHECK for all 10 contact kinds |
| `tests/integration/ui_fixes.test.ts` | 5 | 017 head scope on closed seats; 018 descriptions/invitation audit/double revoke |
| `tests/integration/perf_smoke.test.ts` | 6 | QA-08 with 2,000 synthetic members |
| `tests/integration/notifications.test.ts` | 17 | audit-trigger fan-out per event, actor not self-notified, RLS (own rows only, no `push_sent_at`, no client access to devices), read state, internal-link validation, test-send rate limit, device cap/reassignment, broadcast scope (org vs department vs core member), daily limit, history visibility, `deliver()` claim-once + dead-endpoint cleanup with a mocked push sender, endpoint allowlist (SSRF) |

## E2E (Playwright, local stack)

`tests/e2e/phase1.spec.ts` (browser, Desktop Chrome 1440×900 + Pixel 7):
access states for signed-out, pending, blocked and outsider users; admin sees every admin section; core member has no admin menu and gets 403 screens;
registrar adds a member and lands on the record; required-field errors with focus on the first invalid field; My profile completion;
org chart; directory search with no results; phone bottom bar.

`tests/e2e/journey.spec.ts` (QA-05 happy path, unique synthetic identity per run):
registrar adds a member **with an appointment** in one form → invitation link → invitee opens it signed out, signs in for the first time,
acceptance succeeds and the token leaves the URL → My profile shows the record → reusing the link is refused →
another member finds the new member in the directory → dashboard.

`tests/e2e/api.spec.ts` (API):
anonymous and forged tokens → 401; **AT-15** valid photo 200, fake MIME/SVG/oversize 400, re-encoded WebP, alumni 404, anonymous 401;
**AT-18** head without sensitive permission → 403, unknown column → 400, CSV with BOM and no cell starting `= + - @`, core → 403, admin sensitive → 200;
core → 403 on registry/audit/accounts.

`tests/e2e/notifications.spec.ts` (PWA + notifications):
manifest, icons and service worker served and valid; no `/api` responses in any cache; a HIGH alert arrives live as a red banner that stays until dismissed and
opens the target; a NORMAL banner + unread badge + mark-all-read; department head sends a department announcement (confirm → toast → history);
core member has no composer and the API refuses; push subscription endpoint validation (non-allowlisted host → 400); phone header bell with count.

## Performance smoke (QA-08)

2,000 synthetic members, each with 3 skills, an ACTIVE appointment and academic data (`tests/integration/perf_smoke.test.ts`):

| Query | Before 019 | After 019 |
|---|--:|--:|
| Registry page (25 rows, offset 1000, count + completion) as SUPER_ADMIN | ~2,600–4,300 ms | 66–108 ms |
| Head of department reading members + profiles (scoped RLS) | — | 37 ms |
| `directory_search` (text filter) | 35–42 ms | 41 ms |
| `dashboard` | 86–119 ms | 102 ms |
| `org_chart` | 39–53 ms | 39 ms |

## Acceptance matrix (prompt §11)

| ID | Status | Evidence |
|---|---|---|
| AT-01 | ✅ | smoke.test.ts, `npm run db:check` |
| AT-02 | ✅ | members.test.ts; E2E "registrar adds a synthetic member" |
| AT-03 | ✅ | members.test.ts |
| AT-04 | ✅ | members.test.ts (service 400 + DB FK) |
| AT-05 | ✅ | iam.test.ts (valid once, wrong email, reuse, expiry, race) |
| AT-06 | ✅ | iam.test.ts; E2E pending/blocked/outsider |
| AT-07 | ✅ | organization.test.ts (concurrent sessions) |
| AT-08 | ✅ | organization.test.ts |
| AT-09 | ✅ | terms.test.ts |
| AT-10 | ✅ | organization.test.ts (direct DB + RPC) |
| AT-11 | ✅ | members.test.ts |
| AT-12 | ✅ | rls.test.ts |
| AT-13 | ✅ | members.test.ts, ui_fixes.test.ts |
| AT-14 | ✅ | members.test.ts |
| AT-15 | ✅ | e2e/api.spec.ts |
| AT-16 | ✅ | directory_dashboard.test.ts; screenshots |
| AT-17 | ✅ | directory_dashboard.test.ts |
| AT-18 | ✅ | e2e/api.spec.ts; unit escapeCell |
| AT-19 | ✅ | imports.test.ts |
| AT-20 | ✅ | members.test.ts |
| AT-21 | ✅ | iam.test.ts |
| AT-22 | ✅ | iam.test.ts |
| AT-23 | ✅ | members.test.ts, rls.test.ts |
| AT-24 | ✅ | members.test.ts |
| AT-25 | ✅ (manual + E2E) | screenshots at 360/768/1440 in `screenshots/`; E2E phone project; keyboard: sheet focus trap, Escape, first-invalid focus |
| AT-26 | ✅ (local) | clean `dev:local -- reset`, `npm test`, `npm run build`, README steps. Owner must repeat on their machine/CI |
| Google OAuth callback | ⛔ BLOCKED | No OAuth credentials in this environment (OWNER-05/10). Local identities exercised instead |

## Defects found and fixed during testing

| # | Found by | Defect | Fix |
|---|---|---|---|
| 1 | integration | evidence_url regex over PostgreSQL's limit | 017 D1 |
| 2 | integration | legacy tables kept default anon/authenticated grants (incl. TRUNCATE) | 017 D2 |
| 3 | integration | `current_departments` executable by clients (department leak) | 017 D3 |
| 4 | integration | IAM change could complete after the actor lost SUPER_ADMIN concurrently | 017 D4 (re-check after lock) |
| 5 | integration | ALUMNI could read the org structure via a SELF-scoped permission | 017 D5 |
| 6 | UI agent | head could verify skills of a member whose dept seat was CLOSED | 017 `member_in_scope` (open seats only); regression test |
| 7 | API smoke | jsonb double encoding (`JSON.stringify` bound to `::jsonb`) | `jb()` helper everywhere |
| 8 | unit | `2026-02-30` accepted as a date | `isCalendarDate` round-trip |
| 9 | review | master-data PATCH wrote NULL to omitted descriptions | 018 E1 |
| 10 | review | superseded invitations not audited | 018 E2 |
| 11 | review | double revoke reported "stale version" | 018 E3 |
| 12 | perf smoke | registry page ~3 s at 2,000 members (per-row RLS) | 019 + page-first completion |
| 13 | E2E | signed-in user on `/login` saw "page not found" | redirect to `/dashboard` |
| 14 | E2E | long-form validation errors off-screen | focus first invalid field |
| 15 | visual | account/import meta lines misaligned when wrapped | left-aligned |
| 16 | visual | dashboard activity showed raw entity type | shared Thai labels |
| 17 | review | org chart accepted dates outside the term; past grant expiry gave generic 422; import errors named internal keys; export filename used the UTC date | route validation, column labels, Asia/Bangkok date |
| 18 | E2E journey | after accepting an invitation the user was stuck on the success panel (token re-stored from the URL on re-render) | token removed from the address bar on capture |
| 19 | integration | link check regex `{0,299}` exceeded PostgreSQL's repetition limit | `*` + `char_length <= 300` (020) |
| 20 | E2E | department head saw "ไม่มีสิทธิ์" on the announcement tab (history query used an owner-only helper) | `app.broadcast_history` SECURITY DEFINER (020) |
| 21 | build | service-worker version placeholder replaced in a comment, not the constant | `replaceAll` in the Vite stamp plugin |
| 22 | E2E | users behind one IP shared one rate-limit bucket (429 on broadcasts) | limiter keyed per signed-in user |
| 23 | E2E | `networkidle` never fired because the live notification stream stays open | tests wait on UI state instead |
| 24 | visual | dashboard device card's × overlapped its button on desktop; stacked phone banners covered the header | padding fix; older banners collapse to the title |

## Not covered / known gaps
- Real Google OAuth and real email delivery: BLOCKED (owner credentials).
- Appointment management dialogs on the Organization page (transfer/end/cancel/reports-to) are covered at DB/API level (organization/terms tests), not by a browser script; appointment creation is covered in the browser via the new-member form.
- ESLint rules are not configured for `src/`; "lint" is the strict TypeScript check.
- **Real Web Push delivery** (FCM/Mozilla/Apple/Windows) and the OS notification UI cannot run in headless CI: headless Chromium always reports permission
  "denied". Covered instead by the mocked sender in `notifications.test.ts` + the live in-app stream in E2E. Owner must test on real devices over HTTPS (OWNER-12).
- Load testing beyond the 2,000-member smoke test, and production-infrastructure testing: owner/hosting dependent.
