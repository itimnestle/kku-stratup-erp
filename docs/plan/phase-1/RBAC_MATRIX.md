# Phase 1 — RBAC matrix (สร้างจากฐานข้อมูลจริง)

ตารางนี้ดึงจาก `public.roles`, `public.permissions`, `public.role_permissions` บนฐานข้อมูล local หลัง apply migration 004–020
(seed: `server/migrations/015_p1_seeds.sql`). 7 roles × 28 permissions → 85 role_permissions

## Roles
- `SUPER_ADMIN` — ผู้ดูแลระบบสูงสุด
- `MEMBER_ADMIN` — ผู้ดูแลทะเบียนสมาชิก
- `EXECUTIVE` — คณะกรรมการบริหาร
- `DEPARTMENT_HEAD` — หัวหน้าฝ่าย
- `CORE_MEMBER` — สมาชิกคณะทำงาน
- `ADVISOR` — ที่ปรึกษา
- `ALUMNI` — ศิษย์เก่า

## Scope rules
| สัญลักษณ์ | scope_rule | ความหมาย |
|---|---|---|
| ✔ | `GRANT` | ใช้ได้ตามขอบเขตของ grant: ORGANIZATION (ทั้งองค์กร), TERM (สมาชิกที่มีตำแหน่งในวาระนั้น), DEPARTMENT (สมาชิกที่มีตำแหน่ง PLANNED/ACTIVE ในฝ่ายนั้น) |
| ตนเอง | `SELF` | เฉพาะข้อมูลของตนเอง — ไม่นับเป็นสิทธิ์อ่านองค์กร |
| ภายใน | `INTERNAL` | เฉพาะ projection ที่เปิดเผยได้ (สมุดรายชื่อ/ผังองค์กร) ไม่ใช่ทะเบียนเต็ม |
| สรุปรวม | `AGGREGATE` | สถิติรวมเท่านั้น ไม่มีรายชื่อ |
| – | — | ไม่มีสิทธิ์ |

## Matrix
| Permission | คำอธิบาย | SUPER_ADMIN | MEMBER_ADMIN | EXECUTIVE | DEPARTMENT_HEAD | CORE_MEMBER | ADVISOR | ALUMNI |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `academics.manage` | จัดการคณะ/สาขา | ✔ | ✔ | – | – | – | – | – |
| `accounts.manage` | จัดการสถานะและการเชื่อมบัญชี | ✔ | – | – | – | – | – | – |
| `appointments.manage` | สร้าง/อนุมัติ/ย้าย/สิ้นสุด/ยกเลิกการแต่งตั้ง | ✔ | ✔ | ✔ | – | – | – | – |
| `appointments.read` | อ่านประวัติตำแหน่งตามขอบเขต | ✔ | ✔ | ✔ | ✔ | ตนเอง | – | ตนเอง |
| `audit.read` | อ่านบันทึกการตรวจสอบ | ✔ | – | – | – | – | – | – |
| `contacts.private.read` | อ่านช่องทางติดต่อที่ตั้งเป็นส่วนตัว | ✔ | ✔ | – | – | – | – | – |
| `dashboard.read` | อ่านสถิติรวมตามขอบเขต | ✔ | ✔ | ✔ | ✔ | สรุปรวม | สรุปรวม | – |
| `departments.manage` | จัดการฝ่าย | ✔ | ✔ | – | – | – | – | – |
| `directory.read` | อ่านสมุดรายชื่อภายใน (เฉพาะข้อมูลที่เปิดเผยได้) | ภายใน | ภายใน | ภายใน | ภายใน | ภายใน | ภายใน | – |
| `exports.basic` | ส่งออกข้อมูลที่เปิดเผยได้ | ✔ | ✔ | ✔ | ✔ | – | – | – |
| `exports.sensitive` | ส่งออกข้อมูลจำกัด (ต้องมีสิทธิ์อ่านช่องนั้นด้วย) | ✔ | – | – | – | – | – | – |
| `imports.manage` | นำเข้าข้อมูล (preview/commit) | ✔ | ✔ | – | – | – | – | – |
| `invitations.manage` | จัดการคำเชิญ | ✔ | ✔ | – | – | – | – | – |
| `members.archive` | เปลี่ยนสถานะ/เก็บประวัติสมาชิก | ✔ | ✔ | – | – | – | – | – |
| `members.create` | สร้างทะเบียนสมาชิก | ✔ | ✔ | – | – | – | – | – |
| `members.private.read` | อ่านรหัสนักศึกษาและข้อมูลทะเบียนส่วนจำกัด | ✔ | ✔ | – | – | – | – | – |
| `members.read` | อ่านทะเบียนสมาชิกตามขอบเขต | ✔ | ✔ | ✔ | ✔ | – | – | – |
| `members.update` | แก้ไขทะเบียนสมาชิก | ✔ | ✔ | – | – | – | – | – |
| `notifications.send` | ส่งประกาศแจ้งเตือน (ทั้งชมรมเมื่อมี scope องค์กร/วาระ; หัวหน้าฝ่ายส่งได้เฉพาะฝ่ายตน) | ✔ | ✔ | ✔ | ✔ | – | – | – |
| `organization.read` | อ่านผังองค์กรและ master data ภายใน | ✔ | ✔ | ✔ | ภายใน | ภายใน | ภายใน | – |
| `positions.manage` | จัดการ master ตำแหน่ง | ✔ | ✔ | – | – | – | – | – |
| `profile.self.read` | อ่านโปรไฟล์ของตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง |
| `profile.self.update` | แก้ไขโปรไฟล์ของตนเองเฉพาะช่องที่อนุญาต | ตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง | ตนเอง |
| `roles.grant` | มอบ/เพิกถอนสิทธิ์ | ✔ | – | – | – | – | – | – |
| `roles.read` | อ่านบทบาทและการมอบสิทธิ์ | ✔ | – | – | – | – | – | – |
| `skills.catalog.manage` | จัดการรายการทักษะ | ✔ | ✔ | – | – | – | – | – |
| `skills.verify` | ยืนยันทักษะในขอบเขต | ✔ | ✔ | – | ✔ | – | – | – |
| `terms.manage` | จัดการวาระ | ✔ | ✔ | – | – | – | – | – |

## Grant scope eligibility (บังคับใน `app.grant_role` + constraints)
| Role | Scope ที่อนุญาต | เงื่อนไข |
|---|---|---|
| SUPER_ADMIN, MEMBER_ADMIN, ALUMNI | ORGANIZATION | ไม่ผูกตำแหน่ง; SUPER_ADMIN ต้องเหลืออย่างน้อย 1 คนเสมอ (advisory lock + `assert_super_admin_remains`) |
| EXECUTIVE, CORE_MEMBER, ADVISOR | TERM | ผูกกับตำแหน่ง (appointment) ของผู้รับสิทธิ์ในวาระนั้น; หมดผลเมื่อวาระปิด/ตำแหน่งสิ้นสุด |
| DEPARTMENT_HEAD | DEPARTMENT | ผูกตำแหน่งหัวหน้าฝ่ายในวาระ + ฝ่ายเดียวกัน |

กติกาเพิ่มเติม:
- มอบ/เพิกถอนสิทธิ์ได้เฉพาะผู้มี `roles.grant` (SUPER_ADMIN); มอบให้ตนเองไม่ได้; ต้องระบุเหตุผล; ทุกครั้งเขียน `audit_logs`
- Grant มีผลแบบ live: `app.effective_grants()` ตรวจ revoke, expires_at, สถานะวาระ, สถานะ/วันที่ของตำแหน่ง และสถานะบัญชี/สมาชิกทุกครั้งที่เรียก
- บัญชี BLOCKED/REVOKED ไม่มี effective grant ใด ๆ ทันที
- ตำแหน่งในชมรมไม่ให้สิทธิ์ระบบโดยอัตโนมัติ — ต้องมอบ role แยก (ป้องกันการยกระดับโดยไม่ตั้งใจ)

## Enforcement points
1. **RLS policies** (010, 017, 019) — อ่านได้เฉพาะแถวในขอบเขต แม้เรียก SQL ตรงด้วย role `authenticated`
2. **RPC functions** (011, 012, 018) — ตรวจ `has_org_perm` / `has_term_perm` / `member_in_scope` ก่อนเขียนทุกครั้ง และตรวจซ้ำหลัง lock สำหรับ IAM
3. **Express routes** (server/p1) — validation, rate limit, field allowlist (เช่น export), แปลง error; ไม่ใช่ชั้นสิทธิ์หลัก
4. **Notifications** (020) — การแจ้งเตือนอัตโนมัติส่งให้ผู้ที่เกี่ยวข้องตาม audit event เท่านั้น; ทุกคนอ่านได้เฉพาะของตนเอง; ข้อความไม่รวมข้อมูลจำกัด (รหัสนักศึกษา/ช่องทางติดต่อ)
5. **UI** (src/p1/Shell.tsx NAV, `useP1().can/canOrg`) — ซ่อนเมนู/ปุ่ม เพื่อ UX เท่านั้น

หลักฐาน: `tests/integration/access_matrix.test.ts` (ทุก role × ทุก permission ผ่าน `app.my_access`), `rls.test.ts`, `iam.test.ts` — ดู [TEST_REPORT.md](TEST_REPORT.md)

> OWNER-06: ทบทวน matrix นี้ โดยเฉพาะการเห็น LINE/โทรศัพท์/อีเมล/รหัสนักศึกษา ก่อนใช้งานจริง
