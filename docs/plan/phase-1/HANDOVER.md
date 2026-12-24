# Phase 1 — Handover

**Status: COMPLETE FOR LOCAL — READY FOR OWNER REVIEW.** Everything runs and is tested on a local database with synthetic
data. Nothing has been deployed. The real Supabase database has **not** been migrated, and no real member data was created.
Google OAuth on a real project is **BLOCKED** until credentials are configured.

## 1. What the owner must do (prompt §12.2)

| ID | Task | Where / how |
|---|---|---|
| OWNER-01 | Confirm the 6 departments, 30 positions and holder limits (`max_concurrent_holders`; currently 1 for President/Heads, unlimited otherwise) | Organization → ตำแหน่ง, or tell the dev team |
| OWNER-02 | Confirm term dates and reporting lines (especially VP/Head) | Organization → วาระ / การแต่งตั้ง |
| OWNER-03 | Provide the approved faculty/major list and the real member data you may use | Admin → ข้อมูลหลัก; Admin → นำเข้า/ส่งออก (template) |
| OWNER-04 | Confirm logo usage and brand: the current build uses **Anuphan** + `#c0361a` (prompt proposed Kanit + `#A83223`) | One token change in `src/index.css` |
| OWNER-05 | Create/confirm the Supabase project, Google OAuth client and provider, authorized domains and redirect URLs. Put credentials **only** in environment settings | Supabase Dashboard, Google Cloud Console, `.env` / host env |
| OWNER-06 | Name the first administrator and a backup. Review the RBAC matrix and who may see LINE/phone/email/student ID | RBAC_MATRIX.md; `npm run ops:bootstrap` |
| OWNER-07 | Approve the privacy notice, the need for each field, retention and the member exit process (§5) | — |
| OWNER-08 | UAT with Core Team representatives of each department; sign off this checklist | CHECKLIST.md |
| OWNER-09 | Choose hosting, environment, backup policy and domain. Explicitly approve the production deployment and production migration | §4, §6 |
| OWNER-10 | Test Google sign-in and invitations on the real system with permitted accounts, then import real data after UAT | §3 |
| OWNER-11 | Generate the Web Push (VAPID) keys **once** per environment and keep them stable (changing them silently drops every device subscription). Set `VAPID_SUBJECT` to a club contact (`mailto:` or the https site) | `npm run push:keys` on the host, or set the three `VAPID_*` variables in host settings |
| OWNER-12 | Test install + notifications on real devices over HTTPS: Android Chrome (install banner, push with screen off), iPhone iOS 16.4+ (Share → Add to Home Screen, then enable inside the installed app), desktop Chrome/Edge. Confirm the wording/frequency of automatic alerts and who may send announcements (`notifications.send`) | §9 |

## 2. Environment variables (names only; never commit values)
`PORT`, `DATABASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET` (legacy HS256 only),
`ALLOWED_EMAIL_DOMAINS`, `PUBLIC_ORIGIN`, `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `STORAGE_BUCKET`,
`SUPABASE_SERVICE_ROLE_KEY` (server only, only for `STORAGE_DRIVER=supabase`), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (server only),
`VAPID_SUBJECT`, `BOOTSTRAP_ADMIN_EMAIL` (legacy modules only).
`KKU_LOCAL_AUTH` must **not** be set outside local development. See `.env.example`.

## 3. Go-live runbook (after OWNER-05/06/09 approval)
1. **Back up** the target database (Supabase Dashboard → Database → Backups, or `pg_dump -Fc`) and keep the file off the server.
2. Set the environment variables on the host. Use the Supabase **Session pooler** connection string if the network has no IPv6.
3. Apply migrations: `npm run db:migrate`. They are additive. 004–019 create Phase 1 next to the legacy tables, and 017 locks the legacy tables to server-only access.
4. If photos go to Supabase Storage, create a **private** bucket named `STORAGE_BUCKET`, with no public policies. The server reads and writes it with the service role key.
5. The first administrator signs in once with Google, then the operator runs:
   `npm run ops:bootstrap -- --email <admin address> --reason "ผู้ดูแลระบบคนแรก ตามมติที่ประชุม …"`
   The script refuses if an active SUPER_ADMIN already exists. Use `--recovery` only for an audited lock-out recovery.
6. The administrator grants MEMBER_ADMIN to the registrar(s) (Admin → บทบาทและสิทธิ์) and adds the backup admin (OWNER-06).
7. Import faculties/majors (Admin → ข้อมูลหลัก), then members (template: preview, then commit), then create the current term and its appointments.
8. Send invitations (Admin → คำเชิญ). Each link is single-use, expires after 72 h, and must be opened with the invited Google account.
9. `npm run build && npm start` (production mode: HSTS + CSP, dev login impossible).

## 4. Operations
- **Health/logs:** each API response carries `requestId`. Denied and failed actions are written to `audit_logs` (Admin → บันทึกการใช้งาน).
- **Account problems:** Admin → บัญชีผู้ใช้ (approve/link/block/revoke/unlink, reason required). Blocking takes effect on the next request.
- **New term:** create the next term as DRAFT → appoint (PLANNED) → close the current term (revokes its grants; history stays) → activate the next term. Roles are not carried over automatically.
- **Lost administrator:** another SUPER_ADMIN grants the role. If none is left, the operator runs `ops:bootstrap --recovery` (audited).
- **Local/dev:** `npm run dev:local` (synthetic data), `npm run dev:local -- reset` (local only). Never point local scripts at production.

## 5. Privacy, retention and member exit (ADM-06 — proposal for OWNER-07)
- **Data minimisation:** student ID and internal notes live in `member_private` (MEMBER_ADMIN/SUPER_ADMIN only). Contacts default to PRIVATE. Each member controls the visibility of nickname/introduction, photo, skills and academic data on My profile.
- **Exports:** a field allowlist; sensitive columns need explicit permission per field. Every export is logged (`log_access`). Cells are formula-safe.
- **Audit:** append-only. Metadata holds field names, ids and counts only — never contact values, student IDs or tokens.
- **Exit:** change status to RESIGNED/ALUMNI/ARCHIVED with a reason. The member leaves the active directory, grants stop via the live checks, and appointment history is kept. The account can be revoked or unlinked in Admin.
- **Retention (proposed):** keep member records and appointment history for the life of the club. Remove contacts and private identifiers of ARCHIVED members on request or after 2 years of inactivity. Keep audit logs for 3 years. Import staging rows expire automatically (`import_jobs.expires_at`). *Deletion jobs are not automated in Phase 1:* run them as an audited admin task once the policy is approved.
- **Restore of a single member** after an accidental status change: change the status back (reason required). Historical rows are never deleted by the app.

## 6. Backup and restore
- **Backups:** Supabase scheduled backups (plan dependent) plus a periodic `pg_dump -Fc` kept off-site (OWNER-09).
- **Restore rehearsal (done locally, QA-10):** `pg_dump -h <host> -p <port> -U postgres -d kku_erp -Fc -f kku.dump` → `createdb kku_restore` → `pg_restore -d kku_restore --no-owner --exit-on-error kku.dump` → compare row counts per table, `tables_without_rls = 0`, migration count. Locally: 36 tables / 478 rows identical, 0 tables without RLS, 103 `app` functions.
- On Supabase, restore into a **new** project or branch first, verify, then switch `DATABASE_URL`. Never restore over production without a fresh backup.

## 7. What AI completed vs what remains
**Completed (local/test):** schema and seeds; RLS and grants; all Phase 1 RPCs; `/api/v1`; every Phase 1 screen; invitations and linkage; RBAC with 7 roles and scopes; import/export; audit; bootstrap script; installable PWA + notifications (in-app live alerts, Web Push, announcements); 244 Vitest + 25 Playwright tests passing; performance fix; restore rehearsal; documentation.

**Not done / blocked:**
- Real Google OAuth callback and real invitation flow (OWNER-05/10)
- Applying migrations to the real Supabase database (owner approval, §3)
- Generated Supabase TypeScript types (needs the Supabase CLI/project)
- Kanit vs Anuphan decision (OWNER-04)
- Automated retention jobs (needs policy approval)
- UAT sign-off (OWNER-08)
- Real push delivery on physical devices and VAPID keys for the real environment (OWNER-11/12); migration 020 is not applied to the real database

**Git:** nothing has been committed or pushed. Branch workflow (`main` ← `test` ← `nest`/`boat`/`bank`, PR into `test`) is described in CONTRIBUTING.md. Creating the branches and the first commit is waiting for your go-ahead.

## 9. PWA and notifications (operations)
- **Install:** `public/manifest.webmanifest` + `public/sw.js`. Android/desktop Chrome show an install button (dashboard card and การแจ้งเตือน page);
  iPhone shows Share → Add to Home Screen steps. The service worker never caches `/api/*`; pages fall back to the cached shell, then `offline.html`.
- **Updates:** each build stamps a new service-worker version; open apps show "มีเวอร์ชันใหม่" and reload on tap. `sw.js`, the manifest and
  `offline.html` are served `no-cache`; hashed assets are `immutable`.
- **What triggers an alert:** audited actions (appointment created/activated/ended/cancelled/transferred, role granted/revoked, account approved or linked,
  invitation accepted, new pending sign-in for account managers, record/status changes, verified skills, new term) and announcements from holders of
  `notifications.send`. HIGH priority = red banner that stays until dismissed + `requireInteraction` push.
- **Delivery:** database trigger → `pg_notify('kku_notification')` → server LISTEN → live stream to open windows + Web Push to devices. A 60 s sweep catches
  anything missed. Dead endpoints (404/410) are deleted; 10 consecutive failures remove a device. Each user may register up to 10 devices.
- **Single server instance assumed:** live streams and the in-memory rate limiter are per process. If you run several instances, push still works
  (rows are claimed once in the database) but live streams only reach users connected to the instance that claimed the row — use one instance or add sticky sessions.
- **Retention:** notifications are kept until purged. Suggested monthly job (owner connection): `select app.purge_notifications(180);` — policy decision for OWNER-07.
- **Sign-out on a shared device** unsubscribes that device from push before signing out.

## 8. Suggested next steps
1. Owner reviews this handover, RBAC_MATRIX.md and the screenshots, and answers OWNER-01/02/04/06/07.
2. Approve creating the `test`/dev branches and the initial commit/PR.
3. Configure Supabase + Google OAuth (OWNER-05). Run migrations on a staging project and walk through §3 with a test account.
4. UAT (OWNER-08), import real data (OWNER-03/10), go live (OWNER-09).
5. Phase 2 planning only after acceptance.
