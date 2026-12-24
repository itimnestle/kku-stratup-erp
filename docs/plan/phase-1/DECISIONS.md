# Phase 1 — Architecture Decision Records

สถานะทุกข้อ: **Accepted for Phase 1 (local/test)**. ข้อที่ต้องให้เจ้าของยืนยันระบุ OWNER-xx ไว้

## ADR-001 Stack: คง stack เดิมของ repository
- **Context:** repo มี React 19 + Vite 8 + Tailwind 4 + custom router + Express + `postgres` (porsager) + Supabase Auth อยู่แล้ว; prompt §0 ห้ามเปลี่ยน stack โดยพลการ
- **Decision:** ไม่ย้ายไป Next.js/Supabase client-direct. API ใหม่อยู่ที่ `/api/v1` (server/p1), frontend ใหม่อยู่ที่ `src/p1`
- **Consequence:** ทุก request ผ่าน Express → ควบคุม validation/rate limit/audit ได้ที่เดียว; browser ไม่ต้องใช้ Data API
- **Design system:** คงฟอนต์ **Anuphan** และสีแบรนด์ `#c0361a` ตามที่ผู้ใช้อนุมัติในรอบ redesign ก่อนหน้า (prompt เสนอ Kanit/#A83223) → **OWNER-04** ตัดสินขั้นสุดท้าย (เปลี่ยนได้ที่ `src/index.css` tokens จุดเดียว)

## ADR-002 Migrations: SQL ล้วน, additive, ลำดับเลข
- `server/migrations/NNN_*.sql` รันโดย `server/migrations-runner.ts` บันทึกใน `public.schema_migrations`
- Phase 1 = 004–019. 017/018/019 เป็นการแก้แบบ additive (replace function/policy, ไม่ลบข้อมูล)
- ห้ามแก้ไฟล์ migration ที่ apply ไปแล้ว — เพิ่มไฟล์ใหม่เสมอ
- Local: embedded PostgreSQL 17 (`scripts/local-pg.ts`) + Supabase shim (schema `auth`, roles `anon/authenticated`, `auth.uid()`, `auth.jwt()`)

## ADR-003 Legacy modules frozen
- โมดูลเดิม (tasks/events/announcements/finance/assets/documents/teams) ไม่ขยายใน Phase 1, ใช้ `profiles.role` และ API `/api/*` เดิม
- `/members`, `/profile`, `/` redirect ไป `/core-team`, `/my-profile`, `/dashboard`
- 017 ถอนสิทธิ์ anon/authenticated ทุกอย่างบนตาราง legacy และเปิด RLS (เข้าถึงผ่าน server owner connection เท่านั้น)

## ADR-004 Authorization boundary
- ทุกตาราง public เปิด RLS. Client ไม่มีสิทธิ์ INSERT/UPDATE/DELETE เลย
- การแก้ไขทั้งหมดเป็น `SECURITY DEFINER` functions ใน schema `app` พร้อม `set search_path = ''`, ตรวจสิทธิ์ซ้ำภายใน และเขียน audit
- Express รันแต่ละ request ใน transaction: `set local role authenticated` + `request.jwt.claims` → RLS และ `auth.uid()` ทำงานเหมือนเรียกจาก client จริง
- EXECUTE ถูกถอนจาก PUBLIC ทั้ง schema `app` แล้ว grant เฉพาะ predicates ที่ RLS ใช้และ RPC ที่ audit แล้ว (014)

## ADR-005 Enums เป็น text + CHECK
- อ่าน/ขยายง่ายใน migration ถัดไป, ไม่ต้อง `ALTER TYPE`; รายการเดียวกันอยู่ใน `src/shared/p1.ts`

## ADR-006 Scope rules ของ role_permissions
- `GRANT` = ใช้ได้ตาม scope ของ grant (ORGANIZATION / TERM / DEPARTMENT)
- `SELF` = เฉพาะข้อมูลของตนเอง; `INTERNAL` = เฉพาะ projection ที่เปิดเผยได้ (directory); `AGGREGATE` = สถิติรวมเท่านั้น
- SELF ไม่นับเป็นสิทธิ์อ่านองค์กร (017 `can_read_org`)

## ADR-007 วาระและช่วงวันที่แบบ half-open
- ทุกช่วงเป็น `[starts_on, ends_on)`; UI ถาม "วันสุดท้าย" แล้วส่ง `ends_on = วันสุดท้าย + 1`
- ปิดวาระก่อนกำหนด: `ends_on` ถูกตัดเป็นวันปิด+1 → วาระถัดไปเริ่มได้ตั้งแต่วันถัดไป
- สิทธิ์ TERM/DEPARTMENT ผูกกับวาระ CURRENT; ปิดวาระ = เพิกถอนสิทธิ์วาระนั้นทันที ไม่ยกยอดอัตโนมัติ

## ADR-008 Identity linkage ผ่านคำเชิญ
- ผู้ใช้ Google ที่ยืนยันอีเมลแล้วแต่ยังไม่ถูกเชิญ → PENDING (ถ้าโดเมนอยู่ใน `ALLOWED_EMAIL_DOMAINS`) หรือ denied
- คำเชิญเก็บเฉพาะ SHA-256 ของ token (~244 bits), อายุ 72 ชม. (config), ใช้ได้ครั้งเดียว, ต้องตรงอีเมลที่ยืนยันแล้ว
- คำเชิญใหม่แทนที่คำเชิญเดิมของสมาชิกคนเดียวกัน (018 บันทึก audit ทุกครั้ง)
- Real Google OAuth callback: **BLOCKED** จนกว่าเจ้าของตั้ง credentials (OWNER-05/10); ระหว่างนี้ใช้ local identities

## ADR-009 Import แบบ stage → commit
- Preview แปลงไฟล์ในหน่วยความจำ (ไม่เก็บไฟล์ดิบ), เก็บเฉพาะ payload ที่ validate แล้วใน `import_jobs.staged_rows` (หมดอายุแล้วล้างเป็น NULL)
- Commit เป็น transaction เดียว ทั้งชุดหรือไม่บันทึกเลย; idempotency key ต่อไฟล์
- ไม่ประเมินสูตร (CSV อ่านเป็นข้อความ, XLSX ใช้ cached value); export ใส่ `'` นำหน้าค่าที่ขึ้นต้นด้วย `= + - @ \t \r`

## ADR-010 รูปโปรไฟล์ผ่าน API proxy
- `GET /api/v1/members/:id/photo` ตรวจสิทธิ์ด้วย `app.photo_path_for` ก่อนส่งไฟล์ — ไม่มี public URL
- ไฟล์ถูก normalize ด้วย sharp (re-encode เป็น WebP, ตัด metadata, จำกัด 2 MB, ปฏิเสธ SVG/MIME ปลอม)
- Storage: `local` (`.local/storage`) หรือ Supabase private bucket ด้วย `SUPABASE_SERVICE_ROLE_KEY` ฝั่ง server เท่านั้น

## ADR-011 Error contract
- `{ error: { code, message(TH), fieldErrors? }, requestId }`; 400 VALIDATION, 401, 403 FORBIDDEN, 404, 409 CONFLICT/STALE, 422 business rule, 429
- SQLSTATE → HTTP map ใน `server/p1/core.ts`; ข้อความ PostgreSQL ภายในไม่ถูกส่งให้ผู้ใช้; DENIED ถูก audit

## ADR-012 RLS performance (019)
- Predicates ที่ไม่ขึ้นกับแถวถูกห่อเป็น initPlan `(select …)`; scope TERM/DEPARTMENT ใช้ `app.members_in_scope(code)` คืน uuid[] ครั้งเดียวต่อ statement
- หน้า registry 25 แถวบนสมาชิก 2,000 คน: ~2.6 s → ~0.07–0.1 s (tests/integration/perf_smoke.test.ts)

## ADR-013 PWA + notifications (020)
- **Scope:** owner request after Phase 1 (installable app + phone-style alerts). Additive: one migration, no Phase 2 modules.
- **Fan-out from the audit log:** an AFTER INSERT trigger on `audit_logs` writes `notifications`, so every audited RPC can notify without touching its code,
  and nothing is notified that was not audited. The trigger swallows its own errors (WARNING) so alerts never roll back business actions. The actor is never notified.
- **Delivery:** `pg_notify` → server `LISTEN` → claim once (`push_sent_at`) → live stream (fetch + SSE, auth header, max 6 per user) and Web Push (`web-push`, VAPID).
  60 s sweep for anything missed during reconnects. Works on the Supabase session pooler (session mode keeps LISTEN).
- **Security:** push endpoints are limited to the known push services over https:443 (prevents SSRF from a stored URL); notification links must be internal
  paths; push payload has title/body/link only (body trimmed to 280 chars); device table has no client access; VAPID private key is server-only.
  Sign-out unsubscribes the device. Rate limits: test 5/10 min, broadcast 20/day (DB) + per-user API limiter.
- **Service worker:** network-first for pages, cache-first for hashed assets, `/api/*` never cached (personal data must not survive sign-out offline).
  Version stamped at build; update applied only when the user taps "อัปเดต".
- **Prominence:** HIGH = solid red `role=alert` banner that stays + `requireInteraction` push + longer vibration; NORMAL = dark banner, 9 s with countdown,
  pauses on hover. Unread count on the bell, nav, tab title and app icon badge. Optional chime (user switch).
- **iOS:** Web Push only inside the home-screen app (iOS 16.4+); the UI explains the steps instead of showing a broken button.

## ADR-014 ศิษย์เก่าในสมุดรายชื่อ (021)
- **Scope:** owner request 2026-12 — สมุดรายชื่อมีแท็บ "ศิษย์เก่า"
- **Decision:** `app.member_is_listed` รับสถานะ ACTIVE และ ALUMNI; `directory_search` มีกลุ่ม ALUMNI; INACTIVE/RESIGNED/ARCHIVED ยังซ่อน
- **Consequence:** รูปและช่องทางติดต่อระดับ DIRECTORY ของศิษย์เก่าเห็นได้แบบเดียวกับสมาชิกปัจจุบัน (เปลี่ยนจากข้อกำหนดเดิม "ACTIVE เท่านั้น")
- **Status:** apply แล้วบน local เท่านั้น — เจ้าของต้องรัน `npm run db:migrate` บนฐานจริงเอง

## ADR-015 หน้าแรก (Home) สำหรับทุกคน, แดชบอร์ดเฉพาะแอดมิน
- **Decision:** `/` → `/home` (ทักทาย, ค้นหาสมาชิก, ปุ่มบริการ, ทีมบริหาร, แจ้งเตือนล่าสุด); `/dashboard` เปิดได้เฉพาะ SUPER_ADMIN / MEMBER_ADMIN (`useP1().isAdmin`) คนอื่นถูกพาไป `/home`
- **Boundary:** เป็นการซ่อนใน UI เท่านั้น สิทธิ์ `dashboard.read` ใน DB/API ไม่เปลี่ยน

## ADR-016 โมดูลระบบเดิมยึดทะเบียน Phase 1
- **Context:** โมดูลเดิม (งาน/กิจกรรม/ประกาศ/การเงิน/ครุภัณฑ์/เอกสาร/ทีม) ใช้ `profiles.status/role` ของตัวเอง ทุกคนค้าง `pending` จึงเจอ "ใบสมัครสมาชิก" แม้มีตำแหน่งแล้ว
- **Decision:** `server/auth.ts registryStanding` คำนวณสด (ไม่เขียนกลับ) จากทะเบียน Phase 1:
  สมาชิก = บัญชี ACTIVE + สมาชิก ACTIVE + ตำแหน่ง ACTIVE ในวาระ CURRENT วันนี้ หรือ grant SUPER_ADMIN/MEMBER_ADMIN ที่ยังไม่ถูกเพิกถอน;
  บทบาทเดิม: SUPER_ADMIN → admin, ตำแหน่ง tier EXECUTIVE/ADVISOR → committee, อื่น ๆ → member (ไม่ลดบทบาทที่เก็บไว้)
- **UI:** ปุ่ม/เมนูงานชมรมแสดงเมื่อมี `directory.read` (`CLUB_WORK` ใน Shell.tsx); ผู้ที่ไม่ใช่สมาชิกปัจจุบัน (เช่นศิษย์เก่า) เห็นข้อความแทนใบสมัคร
- **Consequence:** สิทธิ์ committee ในโมดูลเดิมของคณะกรรมการบริหาร/ที่ปรึกษาหมดเมื่อพ้นตำแหน่งหรือปิดวาระ; ใบสมัครแบบเดิมเหลือไว้สำหรับบัญชีที่ทะเบียนไม่รู้จักเท่านั้น

## Documented spec interpretations (ต้องให้เจ้าของทบทวนใน OWNER-06)
1. บัญชี BLOCKED ยังอ่านแถวบัญชีของตนเองได้ (เพื่อแสดงหน้าสถานะ) แต่ไม่เห็นข้อมูลชมรม
2. EXECUTIVE (scope ทั้งวาระ) เห็นช่องทางติดต่อระดับ DEPARTMENT ของทุกฝ่าย
3. หลังปิดวาระ สมาชิกที่ไม่มี grant อื่นจะเห็นหน้า "รอการแต่งตั้ง" จนกว่าจะได้รับการแต่งตั้งในวาระใหม่ (ไม่ยกยอดสิทธิ์)
4. `update_member` ตอบ 404 เมื่อไม่มีสิทธิ์เห็นสมาชิกนั้น (ไม่เปิดเผยว่ามีอยู่) และ 403 เมื่อเห็นได้แต่แก้ไม่ได้
5. หัวหน้าฝ่ายเห็นรายการแต่งตั้งในฝ่ายของตนที่สมาชิกอยู่นอกขอบเขต (เช่นปิดไปแล้ว) โดยไม่แสดงชื่อ ("สมาชิก (ไม่แสดงชื่อ)")
6. Department/position master data ไม่มี optimistic version (แก้ไขโดยผู้ดูแลน้อยราย); ฟิลด์ที่ไม่ส่งมาจะคงค่าเดิม (018)
