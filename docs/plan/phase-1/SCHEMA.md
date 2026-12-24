# Phase 1 — Database schema

PostgreSQL 17 (Supabase-compatible). ตัวเลขทั้งหมดในเอกสารนี้ดึงจาก catalog จริงหลัง apply migration 004–020 บน local DB
(`npm run db:check` ตรวจซ้ำบนฐานข้อมูลใหม่ทุกครั้ง)

## Migrations
| File | เนื้อหา |
|---|---|
| `001_erp.sql`–`003_core_team.sql` | legacy modules (ก่อน Phase 1; frozen) |
| `004_p1_extensions_and_types.sql` | extension `btree_gist` (exclusion constraints), schema `app`, `app.config`, helpers |
| `005_p1_master_data.sql` | faculties, majors, departments, positions, skill_categories, skills |
| `006_p1_member_records.sql` | members, member_profiles/academic/private/contacts/skills, `app.valid_contact` |
| `007_p1_org_and_terms.sql` | academic_terms, member_appointments, `tg_appointment_rules` (capacity, reports_to same term/no cycle) |
| `008_p1_rbac_auth.sql` | user_accounts, roles, permissions, role_permissions, user_role_grants |
| `009_p1_audit_and_import.sql` | invitations, audit_logs (append-only), import_jobs |
| `010_p1_authz_and_rls.sql` | `effective_grants`, `perm_scopes`, `has_*_perm`, `member_in_scope`, RLS policies, table grants |
| `011_p1_rpc_members.sql` | create/update member, contacts, skills, verification, photo, status lifecycle |
| `012_p1_rpc_org_iam.sql` | terms, appointments, invitations, accounts, grants, master data, imports |
| `013_p1_read_models.sql` | `my_access`, `completion_for`, `directory_search/profile`, `org_chart`, `dashboard` |
| `014_p1_function_grants.sql` | revoke EXECUTE from PUBLIC; grant RLS predicates + RPC surface only |
| `015_p1_seeds.sql` | 6 departments, 30 positions, 8 skill categories, 41 skills, 7 roles, 28 permissions, 85 role_permissions (idempotent) |
| `016_p1_photo_access.sql` | `app.photo_path_for` (authorized photo lookup) |
| `017_p1_security_fixes.sql` | evidence_url check, legacy table privileges, IAM re-check after lock, org read scope, DEPARTMENT scope = open seats only, early close_term |
| `018_p1_ui_integration_fixes.sql` | master-data edits keep omitted descriptions, audit superseded invitations, "already revoked" message |
| `019_p1_rls_performance.sql` | initPlan-based member policies + `app.members_in_scope` |
| `020_p1_notifications.sql` | notifications, notification_broadcasts, push_subscriptions; permission `notifications.send`; audit-log trigger fan-out + `pg_notify`; notification/push/broadcast RPCs |

## 22 application tables
| # | Table | Cols | PK | FK | CHECK | UNIQUE | EXCLUDE | Indexes | Triggers | Policies |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 01 | `faculties` | 8 | 1 | 0 | 4 | 1 | 0 | 2 | 2 | 1 |
| 02 | `majors` | 10 | 1 | 1 | 5 | 2 | 0 | 4 | 2 | 1 |
| 03 | `departments` | 10 | 1 | 0 | 6 | 1 | 0 | 2 | 2 | 1 |
| 04 | `positions` | 13 | 1 | 1 | 9 | 1 | 0 | 3 | 3 | 1 |
| 05 | `skill_categories` | 8 | 1 | 0 | 4 | 1 | 0 | 2 | 2 | 1 |
| 06 | `skills` | 10 | 1 | 1 | 4 | 2 | 0 | 5 | 2 | 1 |
| 07 | `members` | 17 | 1 | 1 | 10 | 1 | 0 | 5 | 3 | 1 |
| 08 | `member_profiles` | 18 | 1 | 1 | 14 | 0 | 0 | 1 | 2 | 1 |
| 09 | `member_academic` | 8 | 1 | 3 | 4 | 0 | 0 | 2 | 1 | 1 |
| 10 | `member_private` | 6 | 1 | 2 | 2 | 0 | 0 | 2 | 1 | 1 |
| 11 | `member_contacts` | 9 | 1 | 1 | 3 | 1 | 0 | 4 | 2 | 1 |
| 12 | `member_skills` | 11 | 1 | 3 | 6 | 0 | 0 | 2 | 2 | 1 |
| 13 | `academic_terms` | 12 | 1 | 1 | 6 | 1 | 1 | 4 | 2 | 1 |
| 14 | `member_appointments` | 16 | 1 | 5 | 6 | 1 | 2 | 7 | 3 | 1 |
| 15 | `user_accounts` | 11 | 1 | 2 | 4 | 1 | 0 | 3 | 2 | 1 |
| 16 | `roles` | 9 | 1 | 0 | 4 | 1 | 0 | 2 | 2 | 1 |
| 17 | `permissions` | 4 | 1 | 0 | 2 | 1 | 0 | 2 | 0 | 1 |
| 18 | `role_permissions` | 4 | 1 | 2 | 1 | 0 | 0 | 1 | 0 | 1 |
| 19 | `user_role_grants` | 17 | 1 | 7 | 5 | 0 | 0 | 6 | 3 | 1 |
| 20 | `invitations` | 12 | 1 | 3 | 5 | 1 | 0 | 4 | 1 | 1 |
| 21 | `audit_logs` | 12 | 1 | 1 | 6 | 0 | 0 | 5 | 1 | 1 |
| 22 | `import_jobs` | 15 | 1 | 1 | 8 | 1 | 0 | 2 | 1 | 1 |

### ตารางการแจ้งเตือน (020) — นอกเหนือจาก 22 ตารางของ prompt §7
| # | Table | Cols | PK | FK | CHECK | UNIQUE | EXCLUDE | Indexes | Triggers | Policies |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 23 | `notification_broadcasts` | 11 | 1 | 3 | 7 | 0 | 0 | 3 | 0 | 1 |
| 24 | `notifications` | 14 | 1 | 3 | 6 | 0 | 0 | 4 | 0 | 1 |
| 25 | `push_subscriptions` | 10 | 1 | 1 | 5 | 1 | 0 | 3 | 0 | 0 (ไม่มีสิทธิ์ client; เข้าถึงผ่าน RPC เท่านั้น) |

- `notifications`: ผู้ใช้อ่านได้เฉพาะของตนเอง (`user_id = auth.uid()` และบัญชี ACTIVE/PENDING); คอลัมน์ `push_sent_at` ไม่ grant ให้ client; ลิงก์ต้องเป็น path ภายใน (`app.is_internal_link`)
- `notification_broadcasts`: ผู้ส่ง หรือผู้มี `notifications.send` ระดับองค์กร; audience ALL/DEPARTMENT, priority NORMAL/HIGH
- `push_subscriptions`: endpoint https unique, จำกัด 10 อุปกรณ์/คน, นับ failure_count
- Trigger `audit_logs_notify` (AFTER INSERT บน `audit_logs`) สร้างการแจ้งเตือน; ผิดพลาดแล้วเป็นแค่ WARNING ไม่ย้อนรายการที่ audit แล้ว

ทุกตารางเปิด RLS (`tables_without_rls = 0` รวม legacy). ตารางที่มี `version` ใช้ optimistic concurrency (409 เมื่อ version ไม่ตรง);
`updated_at`/`version` ดูแลโดย trigger

### Exclusion constraints (กันช่วงเวลาทับซ้อนในระดับฐานข้อมูล)
- `academic_terms`.`ex_term_overlap`
- `member_appointments`.`ex_member_position_period`
- `member_appointments`.`ex_member_primary_period`

### Unique constraints / indexes
- `academic_terms`.`academic_terms_code_key`
- `academic_terms`.`uq_academic_terms_current`
- `departments`.`departments_code_key`
- `faculties`.`faculties_code_key`
- `import_jobs`.`uq_import_idempotency`
- `invitations`.`invitations_token_hash_key`
- `invitations`.`uq_invitations_live`
- `majors`.`uq_major_code`
- `majors`.`uq_major_faculty`
- `member_appointments`.`uq_appointment_term`
- `member_contacts`.`uq_member_contact_kind`
- `member_contacts`.`uq_member_contact_primary`
- `member_private`.`uq_member_private_student_id`
- `members`.`members_member_code_key`
- `permissions`.`permissions_code_key`
- `positions`.`positions_code_key`
- `roles`.`roles_code_key`
- `skill_categories`.`skill_categories_code_key`
- `skills`.`skills_code_key`
- `skills`.`uq_skill_category_name`
- `user_accounts`.`user_accounts_member_id_key`
- `user_role_grants`.`uq_user_role_grants_live`

### Business invariants ที่บังคับในฐานข้อมูล (ไม่ใช่แค่ใน API)
- คณะ–สาขาต้องสอดคล้อง (FK คู่ `(major_id, faculty_id)`) — AT-04
- รหัสสมาชิก `KKUS-000000` ออกจาก sequence ภายใน transaction (race-safe)
- วาระ CURRENT ได้ครั้งละหนึ่ง (`uq_academic_terms_current`), ช่วงวาระไม่ทับซ้อน (`ex_term_overlap`)
- ตำแหน่งหลักของสมาชิกไม่ทับซ้อนในช่วงเวลา, สมาชิก–ตำแหน่งเดียวกันไม่ทับซ้อน, capacity (`max_concurrent_holders`) ตรวจใน trigger ด้วย lock
- `reports_to` ต้องอยู่วาระเดียวกัน ไม่ชี้ตัวเอง ไม่เป็นวงจร
- ช่องทางติดต่อ: รูปแบบต่อชนิด (`app.valid_contact`), ชนิดละหนึ่งรายการ, ช่องทางหลักหนึ่งรายการ
- skill ที่แก้ proficiency/evidence → reset เป็น SELF_REPORTED และล้าง verified_* (AT-14)
- `user_role_grants`: scope ตรงกับ role, grant live ซ้ำไม่ได้, appointment ต้องเป็นของสมาชิกที่เชื่อมกับบัญชี
- `audit_logs` append-only (trigger ปฏิเสธ UPDATE/DELETE แม้เจ้าของตาราง); metadata ≤ 4 KB เก็บเฉพาะชื่อฟิลด์/ids/จำนวน
- `invitations`: เก็บ SHA-256 ของ token เท่านั้น, live ได้หนึ่งรายการต่อสมาชิก

## Seeds (015) — ตรวจจาก DB
### 6 ฝ่าย
| Code | ชื่อไทย | English | ตำแหน่ง |
|---|---|---|--:|
| MKT | ฝ่ายการตลาด | Marketing Department | 4 |
| LRN | ฝ่ายวิชาการและการเรียนรู้ | Learning Department | 4 |
| TEC | ฝ่ายเทคโนโลยี | Technology Department | 4 |
| PAR | ฝ่ายพันธมิตรและเครือข่าย | Partnerships Department | 4 |
| PPL | ฝ่ายพัฒนาสมาชิกและชุมชน | People & Community Department | 4 |
| COO | ฝ่ายประสานงานชมรม | Club Coordination Department | 4 |

### 30 ประเภทตำแหน่ง (2 ที่ปรึกษา + 4 บริหาร + 6 ฝ่าย × 4 ระดับ)
| Code | ชื่อไทย | English | Tier | ฝ่าย | Capacity |
|---|---|---|---|---|--:|
| ADV_CLUB | อาจารย์ที่ปรึกษาชมรม | Club Advisor | ADVISOR | — | ∞ |
| ADV_SENIOR | รุ่นพี่ที่ปรึกษา | Senior Advisor | ADVISOR | — | ∞ |
| EXE_PRESIDENT | ประธานชมรม | President | EXECUTIVE | — | 1 |
| EXE_VP | รองประธานชมรม | Vice President | EXECUTIVE | — | ∞ |
| EXE_SECRETARY | เลขานุการบริหาร | Executive Secretary | EXECUTIVE | — | ∞ |
| EXE_TREASURER | เหรัญญิก | Treasurer | EXECUTIVE | — | ∞ |
| MKT_HEAD | หัวหน้าฝ่ายการตลาด | Head of Marketing | HEAD | MKT | 1 |
| MKT_DEPUTY | รองหัวหน้าฝ่ายการตลาด | Deputy Head of Marketing | DEPUTY_HEAD | MKT | ∞ |
| MKT_SENIOR | สมาชิกอาวุโสฝ่ายการตลาด | Senior Marketing Associate | SENIOR_ASSOCIATE | MKT | ∞ |
| MKT_ASSOC | สมาชิกฝ่ายการตลาด | Marketing Associate | ASSOCIATE | MKT | ∞ |
| LRN_HEAD | หัวหน้าฝ่ายวิชาการและการเรียนรู้ | Head of Learning | HEAD | LRN | 1 |
| LRN_DEPUTY | รองหัวหน้าฝ่ายวิชาการและการเรียนรู้ | Deputy Head of Learning | DEPUTY_HEAD | LRN | ∞ |
| LRN_SENIOR | สมาชิกอาวุโสฝ่ายวิชาการและการเรียนรู้ | Senior Learning Associate | SENIOR_ASSOCIATE | LRN | ∞ |
| LRN_ASSOC | สมาชิกฝ่ายวิชาการและการเรียนรู้ | Learning Associate | ASSOCIATE | LRN | ∞ |
| TEC_HEAD | หัวหน้าฝ่ายเทคโนโลยี | Head of Technology | HEAD | TEC | 1 |
| TEC_DEPUTY | รองหัวหน้าฝ่ายเทคโนโลยี | Deputy Head of Technology | DEPUTY_HEAD | TEC | ∞ |
| TEC_SENIOR | สมาชิกอาวุโสฝ่ายเทคโนโลยี | Senior Technology Associate | SENIOR_ASSOCIATE | TEC | ∞ |
| TEC_ASSOC | สมาชิกฝ่ายเทคโนโลยี | Technology Associate | ASSOCIATE | TEC | ∞ |
| PAR_HEAD | หัวหน้าฝ่ายพันธมิตรและเครือข่าย | Head of Partnerships | HEAD | PAR | 1 |
| PAR_DEPUTY | รองหัวหน้าฝ่ายพันธมิตรและเครือข่าย | Deputy Head of Partnerships | DEPUTY_HEAD | PAR | ∞ |
| PAR_SENIOR | สมาชิกอาวุโสฝ่ายพันธมิตรและเครือข่าย | Senior Partnerships Associate | SENIOR_ASSOCIATE | PAR | ∞ |
| PAR_ASSOC | สมาชิกฝ่ายพันธมิตรและเครือข่าย | Partnerships Associate | ASSOCIATE | PAR | ∞ |
| PPL_HEAD | หัวหน้าฝ่ายพัฒนาสมาชิกและชุมชน | Head of People & Community | HEAD | PPL | 1 |
| PPL_DEPUTY | รองหัวหน้าฝ่ายพัฒนาสมาชิกและชุมชน | Deputy Head of People & Community | DEPUTY_HEAD | PPL | ∞ |
| PPL_SENIOR | สมาชิกอาวุโสฝ่ายพัฒนาสมาชิกและชุมชน | Senior People & Community Associate | SENIOR_ASSOCIATE | PPL | ∞ |
| PPL_ASSOC | สมาชิกฝ่ายพัฒนาสมาชิกและชุมชน | People & Community Associate | ASSOCIATE | PPL | ∞ |
| COO_HEAD | หัวหน้าฝ่ายประสานงานชมรม | Head of Club Coordination | HEAD | COO | 1 |
| COO_DEPUTY | รองหัวหน้าฝ่ายประสานงานชมรม | Deputy Head of Club Coordination | DEPUTY_HEAD | COO | ∞ |
| COO_SENIOR | สมาชิกอาวุโสฝ่ายประสานงานชมรม | Senior Club Coordination Associate | SENIOR_ASSOCIATE | COO | ∞ |
| COO_ASSOC | สมาชิกฝ่ายประสานงานชมรม | Club Coordination Associate | ASSOCIATE | COO | ∞ |

Capacity `∞` = ไม่จำกัดใน seed → **OWNER-01** ยืนยันนโยบายจำนวนผู้ดำรงตำแหน่งพร้อมกัน (แก้ได้ที่หน้า "ตำแหน่ง")

### ข้อมูลอื่น
- 8 หมวดทักษะ / 41 ทักษะเริ่มต้น
- คณะ/สาขา: **ไม่ได้ seed รายชื่อจริง** (ไม่มีแหล่งอ้างอิงที่อนุมัติ) — demo ใช้ข้อมูลสมมติที่ลงท้าย "(ตัวอย่าง)"; ข้อมูลจริงนำเข้าผ่านหน้า "ข้อมูลหลัก" หรือ import template (**OWNER-03**)
- Demo data (`server/seeds/demo.sql`, เฉพาะ local): สมาชิก 23, ตำแหน่ง 24, grants 15, บัญชี 10 — บุคคลสมมติทั้งหมด

## Functions (schema `app`)
- **RLS predicates** (ผู้เรียก = role `authenticated`): `uid`, `my_member_id`, `effective_grants`, `perm_scopes`, `has_perm`, `has_org_perm`, `has_term_perm`, `has_dept_perm`, `member_in_scope`, `members_in_scope`, `appointment_in_scope`, `is_self`, `shares_department`, `member_is_listed`, `can_read_org`, `can_read_roles`, `in_my_history`, `today`
- **RPC (audited, SECURITY DEFINER):** members — `create_member`, `update_member`, `update_own_profile`, `set_member_contacts`, `set_member_skill`, `remove_member_skill`, `verify_member_skill`, `set_member_photo`, `change_member_status`; organization — `create_term`, `update_term`, `activate_term`, `close_term`, `delete_draft_term`, `create_appointment`, `activate_appointment`, `end_appointment`, `cancel_appointment`, `transfer_appointment`, `set_reports_to`; IAM — `ensure_user_account`, `create_invitation`, `revoke_invitation`, `accept_invitation`, `set_account_status`, `link_account`, `unlink_account`, `grant_role`, `revoke_role`; master data — `save_faculty`, `save_major`, `save_department`, `save_position`, `save_skill_category`, `save_skill`; import — `stage_import`, `commit_import`, `fail_import`; `log_access`
- **Notifications (020):** `mark_notifications_read`, `save_push_subscription`, `delete_push_subscription`, `my_push_device_count`, `send_test_notification` (5/10 นาที), `broadcast_targets`, `send_broadcast` (20/วัน), `broadcast_history`; internal — `notify`, `tg_audit_notify`, `users_with_perm`, `member_name`, `purge_notifications`
- **Read models:** `my_access`, `completion_for`, `current_term_id`, `directory_search`, `directory_profile`, `org_chart`, `dashboard`, `photo_path_for`
- **Internal (owner-only):** `grants_for`, `audit`, `write_*`, `appointment_guard`, `assert_super_admin_remains`, `revoke_appointment_grants`, …

## Generated types
ยังไม่ได้ใช้ `supabase gen types` (ไม่มี Supabase CLI/project ในงานนี้). Types ฝั่ง client เขียนด้วยมือใน `src/p1/types.ts`, `src/p1/pages/*/types.ts`
และค่าคงที่ร่วมใน `src/shared/p1.ts` (enum lists ตรงกับ CHECK constraints) — ดู CHECKLIST FDN-04/DB-12
