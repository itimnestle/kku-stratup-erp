# KKU STARTUP ERP — Phase 1
## Claude Code Master Prompt
**Core Team Management • Organization Management • Identity & Access Management**

> วิธีใช้: วางไฟล์นี้ไว้ใน repository เช่น `docs/plan/KKU_STARTUP_ERP_Phase1_Claude_Code_Master_Prompt.md` แล้วสั่ง Claude Code ให้อ่านไฟล์ทั้งฉบับและทำงานตาม Checklist หรือคัดลอกเนื้อหาตั้งแต่ “MASTER PROMPT” ไปสั่งโดยตรง
>
> เอกสารนี้เป็นข้อกำหนดในการพัฒนา ไม่ใช่ migration ที่ผ่านการทดสอบบนฐานข้อมูลจริง; ให้ Claude Code ตรวจสอบเทคโนโลยีและสร้าง migration ที่รันได้จริงตามข้อกำหนดด้านล่าง

---

# MASTER PROMPT

คุณคือ Senior Full-stack Engineer, Software Architect, Database Engineer, UX/UI Designer, Security Engineer และ QA Engineer ที่รับผิดชอบการพัฒนา **KKU STARTUP ERP** ระบบบริหารจัดการชมรม KKU Startup Club มหาวิทยาลัยขอนแก่น

ทำงานกับ repository จริง ไม่ใช่ตอบแผนหรือสร้าง mockup อย่างเดียว คุณต้องวิเคราะห์ วางแผน เขียนโค้ด ทดสอบ แก้ปัญหา จัดทำเอกสาร และสรุปหลักฐานการทำงานตาม Definition of Done ในตอนท้าย

## 0. กติกาการทำงานกับ Repository

1. อ่าน `AGENTS.md`, `CLAUDE.md`, README, โครงสร้าง repository, package.json/lockfile, schema, migrations, environment examples, tests, `docs/` และ `docs/plan/` ถ้ามี รวมถึงคู่มือ `KKU_Startup_Club_Operations_Handbook.docx` (หากเจ้าของ repo นำมาใส่) ก่อนเริ่มแก้ไข
2. หาก repository มี Graphify หรือเครื่องมือวิเคราะห์ dependency อยู่แล้ว ให้ใช้กราฟและ workflow ที่มีจริงตามคู่มือของ repo; ห้ามสร้างคำสั่งที่ไม่มีอยู่จริง
3. ตรวจ Git status ก่อนแก้ไข ไม่ลบหรือทับงานที่ผู้ใช้แก้ค้างอยู่ และไม่เปลี่ยน stack โดยพลการ หากมีระบบอยู่แล้ว ให้ทำ gap analysis, ใช้โครงสร้างเดิมที่เหมาะสม, เก็บ compatibility และเพิ่ม migration แบบไม่ทำลายข้อมูล
4. หาก repo ว่าง ให้ scaffold ตาม Stack ในข้อ 3. เลือก stable version ที่เข้ากันได้จริง ตรวจ package docs/lockfile และบันทึก version ที่เลือก; ไม่ใช้คำว่า latest โดยไม่มีการตรวจสอบ
5. สร้างและอัปเดต `docs/plan/phase-1/IMPLEMENTATION_PLAN.md`, `CHECKLIST.md`, `DECISIONS.md`, `SCHEMA.md`, `RBAC_MATRIX.md`, `TEST_REPORT.md`, `HANDOVER.md`; สามารถปรับ path ตามมาตรฐาน repo แต่ต้องมีสาระครบ
6. แตกงานตาม dependency และทำทีละ vertical slice: database → authorization → service/action → UI → tests. อย่าทำเฉพาะหน้า UI แล้วใช้ข้อมูล mock แทน backend
7. หลังแต่ละกลุ่มงาน รัน validation ที่เกี่ยวข้องและแก้ regression ก่อนดำเนินงานต่อ. เช็ก [x] เมื่อมีหลักฐานเท่านั้น; ใช้ [ ] + BLOCKED พร้อมสาเหตุ หากยังทำไม่ได้
8. ทำต่อเนื่องด้วย assumptions ที่ระบุใน DECISIONS.md เมื่อความเสี่ยงต่ำ; หยุดถามผู้ใช้เฉพาะการตัดสินใจที่มีผลต่อการสูญหายของข้อมูล, สิทธิ์จริง, ค่าใช้จ่าย, deployment จริง, secret หรือการเปลี่ยน requirement สำคัญ
9. ห้ามอ่าน/แสดง secret ในรายงาน, commit .env จริง, เปิด service-role key ใน client, ปิด RLS เพื่อแก้ error, สมัครบริการเสียเงิน, deploy production, reset DB จริง หรือแก้ข้อมูลสมาชิกจริงโดยพลการ
10. ใช้ข้อมูล synthetic สำหรับ seed/demo/test เท่านั้น ห้ามประดิษฐ์ข้อมูลบุคคลจริงขึ้นมาอ้างว่าเป็นสมาชิกชมรม
11. ถ้างานติด credentials หรือบริการภายนอก ให้พัฒนาและทดสอบใน local/test environment เท่าที่ทำได้ ระบุส่วนที่ยังไม่ตรวจสอบจริง ห้ามรายงานว่าเสร็จ 100% หากยังไม่ครบ
12. ไม่ commit/push ขึ้น remote หรือเปิด PR เว้นแต่ได้รับอนุญาต; ส่งรายการไฟล์และคำสั่งสำหรับผู้ใช้ทำต่อในรายงาน

## 1. Product vision และ scope

ชื่อระบบ: **KKU STARTUP ERP**
เป้าหมาย: เป็นฐานข้อมูลและระบบบริหารองค์กรของชมรม ที่ส่งต่อข้อมูลและหน้าที่จากคณะทำงานรุ่นหนึ่งไปยังอีกรุ่นหนึ่งได้ ไม่ต้องสร้างข้อมูลซ้ำเมื่อสมาชิกเปลี่ยนฝ่ายหรือวาระ

### Phase 1 (ต้องทำให้เสร็จ)

- Member Management: ฐานข้อมูล Core Team และคณะที่ปรึกษา, โปรไฟล์, รูป, ข้อมูลศึกษา, ช่องทางติดต่อ, คติ, Vision, ความถนัด
- Organization Management: 6 ฝ่าย, 30 ประเภทตำแหน่ง, วาระ, การแต่งตั้ง/ย้ายฝ่าย/สิ้นสุดตำแหน่ง, สายรายงานและ Org Chart
- Member & Skills Directory: ค้นหา/กรองสมาชิกและทักษะ, หน้าโปรไฟล์, สิทธิ์ตามข้อมูลและฝ่าย
- Authentication & Authorization: Google OAuth ผ่านอีเมล KKU หรือบัญชีที่ได้รับเชิญ, เชื่อมบัญชีเข้ากับสมาชิก, RBAC + RLS + scope, audit log
- Import/Export: onboarding และแก้ไขทะเบียนอย่างปลอดภัย พร้อม preview และ validation
- Dashboard: สถิติจาก DB จริง, ความครบถ้วนโปรไฟล์, การกระจายฝ่าย/คณะ/ชั้นปี/ทักษะ
- Administration: จัดการ master data, สิทธิ์, invitations, account status, การเก็บประวัติ, backup/restore guide, documentation

### Out of scope (ห้ามขยายจน Phase 1 ไม่จบ)

- Phase 2: Projects, Tasks, Cross-department Requests และ workflow อนุมัติ
- Phase 3: Events, Registration, QR Attendance, Recruitment
- Phase 4: Finance, Budget, Expenses, Assets
- Phase 5: Partnerships CRM, Mentors
- Phase 6: Documents, Meetings, Knowledge Base, Handover
- Phase 7: Performance, Executive KPI, Startup Portfolio

ใน Phase 1 ไม่ต้องสร้าง tables/หน้าจอที่ยังใช้งานไม่ได้สำหรับ modules อนาคต; ให้ออกแบบ identifiers, term, appointment, audit และ permission ที่ขยายต่อได้. ไม่สร้าง payroll, accounting ledger, ระบบสาธารณะหรือ AI scoring ใน Phase นี้

## 2. Business rules — ต้องถือเป็นข้อกำหนดหลัก

### 2.1 โครงสร้างองค์กร

ระบบมีคณะที่ปรึกษา + คณะกรรมการบริหาร + 6 ฝ่าย. คณะที่ปรึกษาเป็นสายให้คำแนะนำ ไม่ใช่ผู้บังคับบัญชาทั่วไปของฝ่าย และตำแหน่งในชมรมไม่เท่ากับสิทธิ์ใน ERP.

| รหัสฝ่าย | English | ภาษาไทย |
|---|---|---|
| MKT | Marketing Department | ฝ่ายการตลาด |
| LRN | Learning Department | ฝ่ายวิชาการและการเรียนรู้ |
| TEC | Technology Department | ฝ่ายเทคโนโลยี |
| PAR | Partnerships Department | ฝ่ายพันธมิตรและเครือข่าย |
| PPL | People & Community Department | ฝ่ายพัฒนาสมาชิกและชุมชน |
| COO | Club Coordination Department | ฝ่ายประสานงานชมรม |

### 2.2 Seed ตำแหน่งครบ 30 ประเภท (ใช้ชื่อในคู่มือเป็นหลัก)

| Position code | English | ภาษาไทย | Department code | Tier |
|---|---|---|---|---|
| ADV_CLUB | Club Advisor | อาจารย์ที่ปรึกษาชมรม | NULL | ADVISOR |
| ADV_SENIOR | Senior Advisor | รุ่นพี่ที่ปรึกษา | NULL | ADVISOR |
| EXE_PRESIDENT | President | ประธานชมรม | NULL | EXECUTIVE |
| EXE_VP | Vice President | รองประธานชมรม | NULL | EXECUTIVE |
| EXE_SECRETARY | Executive Secretary | เลขานุการบริหาร | NULL | EXECUTIVE |
| EXE_TREASURER | Treasurer | เหรัญญิก | NULL | EXECUTIVE |
| MKT_HEAD | Head of Marketing | หัวหน้าฝ่ายการตลาด | MKT | HEAD |
| MKT_DEPUTY | Deputy Head of Marketing | รองหัวหน้าฝ่ายการตลาด | MKT | DEPUTY_HEAD |
| MKT_SENIOR | Senior Marketing Associate | สมาชิกอาวุโสฝ่ายการตลาด | MKT | SENIOR_ASSOCIATE |
| MKT_ASSOC | Marketing Associate | สมาชิกฝ่ายการตลาด | MKT | ASSOCIATE |
| LRN_HEAD | Head of Learning | หัวหน้าฝ่ายวิชาการและการเรียนรู้ | LRN | HEAD |
| LRN_DEPUTY | Deputy Head of Learning | รองหัวหน้าฝ่ายวิชาการและการเรียนรู้ | LRN | DEPUTY_HEAD |
| LRN_SENIOR | Senior Learning Associate | สมาชิกอาวุโสฝ่ายวิชาการและการเรียนรู้ | LRN | SENIOR_ASSOCIATE |
| LRN_ASSOC | Learning Associate | สมาชิกฝ่ายวิชาการและการเรียนรู้ | LRN | ASSOCIATE |
| TEC_HEAD | Head of Technology | หัวหน้าฝ่ายเทคโนโลยี | TEC | HEAD |
| TEC_DEPUTY | Deputy Head of Technology | รองหัวหน้าฝ่ายเทคโนโลยี | TEC | DEPUTY_HEAD |
| TEC_SENIOR | Senior Technology Associate | สมาชิกอาวุโสฝ่ายเทคโนโลยี | TEC | SENIOR_ASSOCIATE |
| TEC_ASSOC | Technology Associate | สมาชิกฝ่ายเทคโนโลยี | TEC | ASSOCIATE |
| PAR_HEAD | Head of Partnerships | หัวหน้าฝ่ายพันธมิตรและเครือข่าย | PAR | HEAD |
| PAR_DEPUTY | Deputy Head of Partnerships | รองหัวหน้าฝ่ายพันธมิตรและเครือข่าย | PAR | DEPUTY_HEAD |
| PAR_SENIOR | Senior Partnerships Associate | สมาชิกอาวุโสฝ่ายพันธมิตรและเครือข่าย | PAR | SENIOR_ASSOCIATE |
| PAR_ASSOC | Partnerships Associate | สมาชิกฝ่ายพันธมิตรและเครือข่าย | PAR | ASSOCIATE |
| PPL_HEAD | Head of People & Community | หัวหน้าฝ่ายพัฒนาสมาชิกและชุมชน | PPL | HEAD |
| PPL_DEPUTY | Deputy Head of People & Community | รองหัวหน้าฝ่ายพัฒนาสมาชิกและชุมชน | PPL | DEPUTY_HEAD |
| PPL_SENIOR | Senior People & Community Associate | สมาชิกอาวุโสฝ่ายพัฒนาสมาชิกและชุมชน | PPL | SENIOR_ASSOCIATE |
| PPL_ASSOC | People & Community Associate | สมาชิกฝ่ายพัฒนาสมาชิกและชุมชน | PPL | ASSOCIATE |
| COO_HEAD | Head of Club Coordination | หัวหน้าฝ่ายประสานงานชมรม | COO | HEAD |
| COO_DEPUTY | Deputy Head of Club Coordination | รองหัวหน้าฝ่ายประสานงานชมรม | COO | DEPUTY_HEAD |
| COO_SENIOR | Senior Club Coordination Associate | สมาชิกอาวุโสฝ่ายประสานงานชมรม | COO | SENIOR_ASSOCIATE |
| COO_ASSOC | Club Coordination Associate | สมาชิกฝ่ายประสานงานชมรม | COO | ASSOCIATE |

คง English/Thai สองภาษาและ code ที่เสถียร. ถ้าชื่อตำแหน่งในคู่มือมีการเปลี่ยนภายหลัง ให้เพิ่ม migration หรือ data update ที่ชัดเจน ไม่สร้างตำแหน่งซ้ำเพราะสะกดชื่อแตกต่างกัน

### 2.3 Member, term และ appointment

- บุคคลหนึ่งมี member_id เดียวตลอดอายุการเป็นสมาชิก; member_code ใช้ภายในชมรม เช่น KKUS-000001 เป็น unique และไม่ใช้รหัสนักศึกษาเป็น PK
- สมาชิกอาจไม่มีบัญชี login (ทะเบียนที่ผู้ดูแลเพิ่มไว้ก่อน), แต่บัญชีปกติที่เข้าถึงข้อมูลต้อง link บุคคลที่ตรวจสอบแล้ว
- Member Type: STUDENT, FACULTY_ADVISOR, ALUMNI_ADVISOR, ALUMNI, OTHER (เสนอเป็นค่าเริ่มต้น)
- Member Status: ACTIVE, INACTIVE, ALUMNI, RESIGNED, ARCHIVED. แยกจาก account status และ appointment status
- วาระการบริหารเก็บช่วงเริ่ม/สิ้นสุดแบบ date; ไม่ hardcode คำว่า 2027. มีสถานะ DRAFT, CURRENT, CLOSED; กำหนด CURRENT ได้เพียงหนึ่งวาระโดย transaction
- แยก appointments ออกจาก member. ตำแหน่งมาจาก positions และฝ่าย derive จาก positions.department_id; อย่าเก็บ department/position เป็น string ซ้ำใน members
- สมาชิกหนึ่งคนมีหลาย appointment ได้; ในเวลาเดียวกันมี primary appointment ได้ไม่เกินหนึ่งรายการต่อวาระ. การเลือก secondary ต้องไม่ grant สิทธิ์โดยอัตโนมัติ
- ตำแหน่ง President และหัวหน้าฝ่ายเป็น singleton ต่อช่วงเวลาในวาระ (เสนอ; ให้ผู้ใช้ยืนยันหากอยากมี co-head). รอง/สมาชิกมีหลายคนได้; ตำแหน่งผู้บริหารอื่นจะจำกัดจำนวนได้ผ่าน master data เมื่อมีนโยบายชัดเจน
- เมื่อย้ายฝ่ายหรือเลื่อนตำแหน่ง: ปิด appointment เดิม ณ วัน effective, สร้าง appointment ใหม่แบบ transaction เดียว และเก็บประวัติ. ห้าม update ตำแหน่งทับประวัติหรือสร้างสมาชิกใหม่
- คำนวณ appointment effective จาก status + term + start/end date. ใช้ end date แบบ exclusive [starts_on, ends_on) ให้ชัดเจน; UI แสดงคำอธิบาย. สถานะ ACTIVE ต้องมีช่วงที่สอดคล้องกัน
- Appointment DRAFT/PLANNED ไม่ให้สิทธิ์, CLOSED/CANCELLED ไม่ให้สิทธิ์. เก็บ cancelled records ไม่ลบทิ้ง. Approval/activation ทำโดยผู้มีสิทธิ์
- เก็บ reports_to_appointment_id (optional) เพื่อสร้างสายรายงาน. บังคับ same term, ไม่อ้างตัวเอง, ไม่เกิด cycle, ไม่โยง advisor เป็นหัวหน้าปฏิบัติงานโดยอัตโนมัติ. ใช้ advisor layer แบบเส้นประ/กลุ่มให้คำแนะนำ แยกจาก official reporting tree
- ห้ามสร้างตำแหน่ง imaginary เช่น Head of Executive ใน DB. Executive/Advisor เป็นกลุ่มตำแหน่ง ไม่ใช่ฝ่ายที่ 7 หรือ 8
- การปิดวาระต้องไม่ลบสมาชิก, ตำแหน่งหรือประวัติ; ถอนสิทธิ์ที่ผูกกับวาระ/appointment เดิม. วาระใหม่เริ่มโดย explicit appointment/grant ไม่ copy สิทธิ์อัตโนมัติ
- โปรไฟล์ที่เป็นข้อมูลศึกษาให้แก้ไขข้อมูลปัจจุบัน; ประวัติตำแหน่งยังคงตามจริง หากต้องการประวัติการศึกษาในอนาคตให้เพิ่ม versioned records
- คณะ/สาขาใช้ master data ที่ผู้ดูแลตรวจสอบแล้ว. ห้ามอ้างว่ามีรายชื่อคณะ/สาขา KKU ครบถ้วนหากยังไม่มีแหล่งข้อมูลที่อนุมัติ. เริ่มด้วย import template และ demo data synthetic เท่านั้น

## 3. Architecture & Technology Stack

สำหรับ greenfield ให้ใช้แนวทางนี้ หาก repo มี stack อื่นอยู่แล้วให้ประเมินและบันทึก ADR ก่อนปรับ

- Next.js (App Router), TypeScript strict, React; package manager ตาม lockfile หรือเลือก pnpm
- Tailwind CSS, shadcn/ui, Lucide icons, Kanit (ภาษาไทยและอังกฤษ) พร้อม fallback; UX responsive
- Supabase Auth (Google OAuth/บัญชีที่ได้รับเชิญ), PostgreSQL + Supabase migrations, RLS ทุกตารางที่สัมผัส API; Supabase Storage private bucket
- ให้ใช้ server-side Supabase client ที่ทำงานในบริบท session ของผู้ใช้, Zod สำหรับ payload validation, server actions/route handlers หรือ layer เดิมของ repo, generate DB types จาก schema จริง
- Server-first: query/mutation sensitive data ผ่าน server และ RLS; ไม่โหลดข้อมูลลับลง browser แล้วค่อยซ่อน
- React Hook Form + Zod (ถ้าเหมาะสม), TanStack Table สำหรับ list, Recharts สำหรับ aggregate, React Flow (หรือ lib ที่เหมาะสม) สำหรับ Org Chart; ใช้ package ที่เข้ากันได้จริง
- Unit/integration test ตาม tooling ของ repo; ถ้าใหม่เสนอ Vitest, SQL/RLS integration test + Playwright E2E
- เก็บ favicon/brand assets ของชมรมที่ผู้ใช้อนุมัติใน public assets; ถ้าไม่มีไฟล์โลโก้ให้ใช้ wordmark ชั่วคราวพร้อม TODO ไม่วาดโลโก้ใหม่แทน
- Deployment target ที่เสนอ: Vercel + Supabase แต่ Phase 1 ต้องรัน local ได้; ไม่เปิด production อัตโนมัติ

### 3.1 โครงสร้างโค้ดเสนอ (ไม่บังคับย้าย repo เดิม)

```text
src/
  app/
    (auth)/login/
    (auth)/accept-invitation/
    auth/callback/
    (erp)/dashboard/
    (erp)/members/
    (erp)/members/[id]/
    (erp)/organization/{chart,departments,positions,terms}/
    (erp)/directory/
    (erp)/skills/
    (erp)/my-profile/
    (erp)/admin/{users,roles,audit,master-data,imports}/
  components/{layout,ui,shared,forms}/
  features/{members,organization,skills,auth,admin,analytics}/
  lib/{supabase,auth,permissions,validation,logging,utils}/
  types/database.generated.ts
supabase/
  migrations/
  seed.sql
  tests/
tests/{unit,integration,e2e}/
docs/plan/phase-1/
.env.example
README.md
```

- แยก layers: presentation → application services → repositories/data access. Avoid giant component/route handlers
- สร้าง shared authorization helpers และ validation schemas; backend เป็นแหล่งตัดสินสิทธิ์ ไม่ใช่ sidebar
- สำหรับ server privileged operations ใช้ RPC/transaction ที่จำกัดสิทธิ์อย่างละเอียด; service role เฉพาะ job/bootstrap/auth-admin/storage cleanup ที่จำเป็นจริงเท่านั้น และต้อง authorize actor, validate scope, audit และจำกัดการเรียก
- หน้า sensitive ห้าม cache แบบ shared across user. Validate session ทุกการเรียก privileged server action; ห้ามเชื่อ header, request body, URL role หรือ client-provided user id
- ใช้ `.env.example` ใส่ชื่อ env และคำอธิบายเท่านั้น เช่น NEXT_PUBLIC_SUPABASE_URL, public/anon key ที่ตรงกับ SDK จริง, server-only service key เมื่อจำเป็น; ห้ามใส่ secret

## 4. Functional requirements — Screen & workflow

### 4.1 Auth และ onboarding

**FR-AUTH-01 Login:** Google OAuth ผ่านบัญชีที่ชมรมอนุมัติ (เช่นอีเมล KKU; ไม่อนุมานโดเมนจากชื่อมหาวิทยาลัย ให้ผู้ดูแลยืนยัน allowlist); บุคคลนอกโดเมนใช้การเชิญ. การผ่าน OAuth ไม่เท่ากับสิทธิ์ใช้งาน
**FR-AUTH-02 Invitation:** Admin ที่ได้รับสิทธิ์สร้างคำเชิญสำหรับ member record ที่มีอยู่และอีเมลเป้าหมาย; token random/จัดการโดย Supabase Auth ตาม flow ที่เลือก, ใช้ครั้งเดียว, expire/revoke ได้, ไม่เก็บ plaintext token ใน DB/log. รับเฉพาะ verified email ที่ตรง invitation; check atomically, race-safe.
**FR-AUTH-03 Account linkage:** 1 auth user ต่อ member และกลับกัน; ห้าม auto-link จากชื่อ/รหัสนักศึกษา/อีเมลที่ client ส่งโดยไม่ verify. ผู้ไม่มี invitation/ไม่ผ่าน allowlist ไปหน้า Access Pending/Denied ไม่เห็น data. ให้ใช้ explicit approval/link แม้อยู่โดเมน KKU
**FR-AUTH-04 Session:** sign out, callback state/security ตาม SDK, allowlisted redirect ไม่ open redirect, refresh session; account blocked/revoked ต้องถูกปฏิเสธทุก privilege check แม้ยังถือ access token
**FR-AUTH-05 Bootstrap:** ทำครั้งเดียวผ่าน documented operator command หรือ manual setup สำหรับผู้ดูแลที่ verify แล้ว; ไม่ seed credentials จริง, ไม่เปิด public endpoint ที่ตั้ง admin ได้, มี recovery/runbook

### 4.2 Dashboard (/dashboard)

- Cards: Active Core Team (distinct members with active appointment in selected term, tier HEAD/DEPUTY/SENIOR/ASSOCIATE หรือ EXECUTIVE), Active Advisors (separate), Active departments, distinct positions filled vs 30 position types, profile completion
- Filter term; แสดง count ตาม scope และระบุหน่วยชัดเจน. สำหรับหลายฝ่าย member อาจนับในแต่ละฝ่ายได้ แต่ total ต้อง distinct ไม่ใช่บวก subtotals
- Member distribution ตามฝ่าย/คณะ/ชั้นปี, top skills, vacancies (singleton positions ที่ว่างตาม ณ วันที่เลือก), recent authorized activity
- ใช้ aggregate query ที่ enforce authorization; show loading, zero data, error/ retry; ห้ามใส่ fake totals
- จัดการผู้มี primary appointment คนเดียวเพื่อใช้ default group และแสดง secondary แยก

### 4.3 Core Team management (/members)

- List table + compact card view, pagination server-side, stable sorting, debounce search, filter term/department/position/faculty/major/year/status/skill
- Columns: รูป ชื่อจริง นามสกุล ชื่อเล่น member code ตำแหน่งหลัก/ฝ่าย คณะ สาขา ชั้นปี สถานะ; เลือก columns ได้
- Search ภาษาไทย/อังกฤษ/ชื่อเล่น/member code; ห้ามใช้ private contact เป็นช่อง search สำหรับผู้ไม่มีสิทธิ์
- Add form แบ่ง sections Personal, Academic, Contacts, Identity, Skills, Assignment; validate required fields, duplicate member codes, faculty-major consistency, URL, length, date
- Edit profile และ admin edit แยก permissions. Member record อาจสร้างก่อน invitation, appointment และ photo
- Detail /members/[id]: tabs Overview, Academic, Contact, Skills, Position History, (Audit history เฉพาะ authorized users). แสดง masked/hidden fields ตาม visibility และ RBAC โดย backend ไม่คืนค่า raw ที่ไม่อนุญาต
- Archive/resign (confirm + reason), ไม่ hard delete โดยทั่วไป; workflow deactivate account/revoke access เมื่อสถานะไม่ active ตามนโยบาย. Preserve history และเก็บ log
- แก้ conflict จาก stale edit ด้วย optimistic concurrency `version` หรือ `updated_at`, ไม่ทับข้อมูลที่ผู้ใช้อื่นเพิ่งแก้ silently

### 4.4 My Profile (/my-profile)

สมาชิกแก้รูป ชื่อเล่น ช่องทางติดต่อ คติประจำตัว Vision ความถนัด About Me ความสนใจ เป้าหมายพัฒนา และ field visibility ของตนเองได้
- ชื่อจริง/ข้อมูลศึกษาหรือสถานะที่เป็นทะเบียนหลัก อาจกำหนดให้ admin แก้หรืออนุมัติผ่าน operational process; Phase 1 ให้ admin เป็นผู้แก้ (ค่าเริ่มต้น)
- ห้าม user ปรับ role, permissions, master data, member code, status, faculty/major/year ที่กำหนดให้ admin หรือ appoint ตำแหน่งเอง
- แสดง profile completion จาก defined fields และสิ่งที่ยังกรอกได้; optional fields ไม่บังคับเปิดเผย

### 4.5 Organization (/organization/*)

- Departments: list 6 ฝ่าย + counts + head/current members + detail, master fields description/status/sort order; deactivate (ไม่ลบหากถูกอ้างอิง)
- Positions: list 30 seed position types; filter by tier/department; master management จำกัดสิทธิ์
- Terms: create/draft/current/close, prevent overlapping term windows (default policy), activate transactionally, retained history
- Appointment Manager: create planned, validate vacancy, primary/secondary, set reporting line, activate, transfer, end, cancel; confirm action with effective date & reason, show conflict messages
- Organization Chart: filter term + as-of date; Advisor groupแยก; President, Executive, department teams, reporting lines from actual appointments; รองรับ vacant seats, multiple appointments, unassigned member, no supervisor, cyclic data rejection; zoom/pan/fit/mobile list fallback
- การกด node เปิด member profile (permission-aware), ห้ามสร้าง node ของข้อมูลที่ถูกจำกัด/ไม่ควรเปิดเผย
- ห้ามแก้ report line ด้วย drag-and-drop ที่ bypass server validation; ถ้าทำ ให้ใช้ same authorized transaction

### 4.6 Directory & Skills (/directory, /skills)

- Directory เน้นใช้งานภายใน: card/avatar, name/nickname, primary position/department, approved visible skills และ contact links ตาม visibility
- Search/filter ตาม role/faculty/major/year/skills; click ไปหน้า profile
- Skills catalog + categories จัดการโดย admin/coordinator ที่ได้รับสิทธิ์. Default categories: Technology, Business, Marketing, Design, Research, Management, Communication, Innovation
- Member skill: proficiency 1–5 (Beginner, Basic, Intermediate, Advanced, Expert) self-assessed; optional evidence link, years experience, verification state separate
- Head ตรวจ/ยืนยัน skill ของสมาชิกในฝ่ายได้เฉพาะ permission grant, record verifier/time. เปลี่ยน proficiency/evidence ต้อง reset VERIFIED → SELF_REPORTED; ไม่รับ client ส่ง verified_by/verified_at
- Skill labels รองรับ EN/TH; add from controlled catalog, tags searchable, ไม่สร้าง duplicate (case-normalized code/name)
- ไม่มีคะแนนประเมิน AI หรือจัดอันดับสมาชิกแบบ public

### 4.7 Import / Export

- Import template CSV UTF-8 และ .xlsx; header ตรง field mapping, sample synthetic data, mapping codes for master entities
- Admin upload → parse with size/row limits (เสนอ 5 MB/1,000 rows) → preview + row errors → explicit confirmation → transaction
- Reject duplicate member_code, unknown master code, invalid status/position/term, unsafe URL, invalid type; validate ทั้งชุดก่อน write. ไม่ auto-create master data/roles จาก arbitrary spreadsheet
- Default create-only; update mode explicit by member_code, diff preview, version/stale detection. ไม่ใช้ name เป็น unique matching key; ไม่สร้าง auth accounts/invitations โดยอัตโนมัติ
- Batch idempotency key/file hash + mode/actor หรือ request id; repeated confirm ไม่สร้าง duplicate. Rollback whole batch เมื่อ error (MVP limit)
- Export scoped rows/columns server-side; default exclude private fields; authorized sensitive export ต้อง explicit select + confirm + audit
- Escape spreadsheet formula injection (เซลล์ข้อความขึ้นต้น =,+,-,@ และ control chars), ห้าม evaluator/macros, ไม่ log uploaded row PII; raw file retention สั้น/ตามนโยบาย
- Photo import ไม่อยู่ใน scope; upload ทีละรูปใน profile. ใช้ signed access แทนใส่ image URLs แบบ public ใน exports

### 4.8 Administration

- Users & Invitations: link/unlink (controlled), invite/revoke, activate/block account, status history
- Roles & permissions: read-only system permission catalog, assign/revoke grants แบบ scoped; จำกัดการ grant ตามผู้มีสิทธิ์, ป้องกัน self-escalation and last admin lockout, mandatory reason
- Master data: faculties/majors/departments/positions/skills/terms
- Audit log: filter by time, action, entity, actor, outcome, request id; append-only จาก trusted server/DB; redacted details; pagination/export restricted
- Error pages: 401/403/404/500, no unauthorized data in messages, accessible feedback, unsaved change confirmation

---

# 5. Database Schema Specification (PostgreSQL / Supabase)

นี่คือ schema contract ที่ต้องนำไปเขียน SQL migrations จริง ไม่ใช่ ORM-only model. ตรวจชื่อ schema/extensions ของ environment ก่อนลงมือ. ใช้ PostgreSQL UUID PK, FK, CHECK, UNIQUE, indexes, constraints และ transactional RPC. ชี้แจงหากต้องเปลี่ยนชื่อ/โครงสร้างเพราะ repo เดิม

## 5.1 Conventions และ security boundary

- Database tables ใช้ snake_case. Primary key ของ entity หลัก `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, timestamp `timestamptz NOT NULL DEFAULT now()` เป็น UTC, date ใช้ calendar date Asia/Bangkok ใน business rules.
- ในรายการด้านล่าง `uuid PK` หมายถึง convention ข้างต้น; `NN` = NOT NULL, `UQ` = unique, '?' = nullable, FK = foreign key. Enum ใช้ PostgreSQL enum หรือ text + CHECK (เลือกและบันทึกเหตุผล; ไม่ปล่อย arbitrary strings)
- ให้ทุก mutable entity มี created_at, updated_at และ updated_at trigger; audit/append-only tables ใช้ created_at/event_at อย่างเดียวตามความเหมาะสม. เพิ่ม `version bigint NN DEFAULT 1` ให้สมาชิก/โปรไฟล์/contact/term/appointment/grant ที่มี optimistic concurrency และเพิ่ม version ทุก update ที่สำเร็จ
- เก็บ private attributes ในตารางแยก; RLS filter rows ไม่ใช่ field masking. ใช้ safe views/RPC/read projections และ deny SQL grants กับ base table ที่ต้อง mask columns. ห้ามมี SELECT policy กว้างบนตาราง private แล้วค่อยซ่อน UI
- แยก public-safe directory (authenticated internal only) vs restricted fields. คำว่า directory ไม่ได้หมายถึง world-readable
- FK ON DELETE RESTRICT/NO ACTION เป็นค่าเริ่มต้นสำหรับ members, terms, positions, grants, histories. อนุมัติ hard delete เฉพาะ cleanup ที่ไม่มี reference หรือ privacy workflow ที่ออกแบบและยืนยันแล้ว. Auth deletion ใช้ FK SET NULL สำหรับ actor history เมื่อเหมาะสม ไม่ cascade ลบ member/history
- Master codes immutable หลังใช้งาน. Normalize trimming/case ด้วย constraint/index และ validation ที่สอดคล้องกัน. จำกัด string size ด้วย CHECK/validation, ไม่ใช้ varchar limit เพื่อแก้ security โดยลำพัง
- SQL runs in transaction where supported, deterministic seed, idempotent data seed (ไม่ reset DB จริง)
- Migration sequence: 001_extensions_and_types → 002_master_data → 003_member_records → 004_org_and_terms → 005_rbac_auth → 006_audit_and_import → 007_functions_rls_grants → 008_indexes_storage → 009_seeds/reconciliation. ปรับ dependency order ตามจริงและรันจาก clean DB

## 5.2 ERD

```mermaid
erDiagram
  AUTH_USERS ||--o| USER_ACCOUNTS : links
  MEMBERS ||--o| USER_ACCOUNTS : identified_by
  MEMBERS ||--|| MEMBER_PROFILES : owns
  MEMBERS ||--o| MEMBER_ACADEMIC : studies
  MEMBERS ||--o{ MEMBER_CONTACTS : contacts
  FACULTIES ||--o{ MAJORS : includes
  FACULTIES ||--o{ MEMBER_ACADEMIC : faculty
  MAJORS ||--o{ MEMBER_ACADEMIC : major
  DEPARTMENTS o|--o{ POSITIONS : contains
  MEMBERS ||--o{ MEMBER_APPOINTMENTS : serves
  POSITIONS ||--o{ MEMBER_APPOINTMENTS : assigned
  ACADEMIC_TERMS ||--o{ MEMBER_APPOINTMENTS : in_term
  MEMBER_APPOINTMENTS o|--o{ MEMBER_APPOINTMENTS : reports_to
  SKILL_CATEGORIES ||--o{ SKILLS : contains
  SKILLS ||--o{ MEMBER_SKILLS : describes
  MEMBERS ||--o{ MEMBER_SKILLS : has
  USER_ACCOUNTS ||--o{ USER_ROLE_GRANTS : granted
  ROLES ||--o{ USER_ROLE_GRANTS : role
  ROLES ||--o{ ROLE_PERMISSIONS : contains
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : includes
  ACADEMIC_TERMS o|--o{ USER_ROLE_GRANTS : scope
  DEPARTMENTS o|--o{ USER_ROLE_GRANTS : scope
  MEMBER_APPOINTMENTS o|--o{ USER_ROLE_GRANTS : bound_to
  MEMBERS ||--o{ INVITATIONS : invited
  USER_ACCOUNTS o|--o{ AUDIT_LOGS : actor
  USER_ACCOUNTS ||--o{ IMPORT_JOBS : initiated
```

`auth.users` เป็น table ของ Supabase Auth; ห้ามสร้างซ้ำ. `user_accounts` เป็น application identity และการจัดการสถานะ. ไม่มี cross-table data leak ผ่าน relation auto-fetch

## 5.3 Data dictionary — 22 application tables

### A. Master data (6)

#### 01 `faculties`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| code | text NN UQ (immutable) |
| name_th, name_en | text NN, 1–200 chars (ระบุ clearly หากยังไม่มีชื่อ EN ที่ยืนยัน) |
| is_active | boolean NN DEFAULT true |
| sort_order | integer NN DEFAULT 0, >=0 |

#### 02 `majors`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| faculty_id | uuid NN FK faculties |
| code | text NN |
| name_th, name_en | text NN, 1–200 chars |
| degree_level | text ? CHECK BACHELOR/MASTER/DOCTORATE/OTHER |
| is_active | boolean NN DEFAULT true |
| sort_order | int NN DEFAULT 0 |
Constraints: UQ(faculty_id, code), UQ(id, faculty_id) สำหรับ composite FK จาก member_academic. Index faculty_id + is_active

#### 03 `departments`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| code | text NN UQ |
| name_th, name_en | text NN |
| description_th, description_en | text ? |
| sort_order | int NN DEFAULT 0 |
| is_active | boolean NN DEFAULT true |

Seed MKT/LRN/TEC/PAR/PPL/COO ตามข้อ 2.1.

#### 04 `positions`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| department_id | uuid ? FK departments |
| code | text NN UQ |
| name_th, name_en | text NN |
| tier | text NN CHECK ADVISOR/EXECUTIVE/HEAD/DEPUTY_HEAD/SENIOR_ASSOCIATE/ASSOCIATE |
| description_th, description_en | text ? |
| max_concurrent_holders | smallint ? (>0, NULL=unlimited) |
| sort_order | int NN DEFAULT 0 |
| is_active | boolean NN DEFAULT true |

CHECK: ADVISOR/EXECUTIVE ต้อง department_id NULL; ที่เหลือต้องไม่ NULL. Seed 30 ตำแหน่ง; President + HEAD max=1, อื่น NULL เว้นแต่ผู้ใช้กำหนดนโยบาย. Position tier ไม่ใช่ system role. ห้ามเปลี่ยน department/tier ของตำแหน่งที่มี appointment history โดยตรง; ใช้ position ใหม่หรือ revision ที่ preserve history.

#### 05 `skill_categories`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| code | text NN UQ |
| name_th, name_en | text NN |
| is_active | boolean NN DEFAULT true |
| sort_order | int NN DEFAULT 0 |

#### 06 `skills`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| category_id | uuid NN FK skill_categories |
| code | text NN UQ |
| name_th, name_en | text NN |
| normalized_name | text NN (derive by application/DB consistently) |
| description | text ? |
| is_active | boolean NN DEFAULT true |

UQ(category_id, normalized_name); indexes category, active, name. Seed skill catalog ที่เสนออย่างน้อย 5 รายการต่อหมวด 8 หมวดเป็น configurable initial catalog (ไม่ใช่ข้อมูลความถนัดจริงของบุคคล)

### B. Member data (6)

#### 07 `members` — identity และ directory-safe attributes
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| member_code | text NN UQ (generate safely, เช่น KKUS-000001 ด้วย sequence; ไม่ MAX+1) |
| first_name_th | text NN, trimmed nonempty, <=100 |
| last_name_th | text NN, trimmed nonempty, <=100 |
| first_name_en | text ?, <=100 |
| last_name_en | text ?, <=100 |
| nickname | text ?, <=100 |
| honorific | text ? (เช่น ผศ./รศ. สำหรับ advisor, not required) |
| member_type | text NN CHECK STUDENT/FACULTY_ADVISOR/ALUMNI_ADVISOR/ALUMNI/OTHER |
| status | text NN DEFAULT ACTIVE, CHECK ACTIVE/INACTIVE/ALUMNI/RESIGNED/ARCHIVED |
| joined_on | date ? |
| archived_at | timestamptz ? |
| created_by | uuid ? FK auth.users(id) ON DELETE SET NULL |
| version | bigint NN DEFAULT 1 |

มี UNIQUE(member_code) และ index status/member_type/search normalized name. ไม่ใส่ passwords, roles, contact, student ID, arbitrary department/position ในตารางนี้. archived_at สอดคล้องกับสถานะ ARCHIVED; status transitions ทำผ่าน service/RPC. Admission of a student record ไม่ได้ grant login. ห้ามใช้ member_code เป็น authorization secret.

#### 08 `member_profiles` — personal identity
| Column | Type/constraints |
|---|---|
| member_id | uuid PK/FK members (no default random UUID) |
| photo_object_path | text ? (server-generated private Storage key; not public URL) |
| about_me | text ? <=2000 |
| personal_motto | text ? <=300 |
| personal_vision | text ? <=2000 |
| club_vision | text ? <=2000 |
| interests | text ? <=2000 |
| experience | text ? <=3000 |
| achievements | text ? <=3000 |
| development_goals | text ? <=2000 |
| working_preferences | text ? <=1000 |
| identity_visibility | text NN DEFAULT DIRECTORY CHECK PRIVATE/DIRECTORY |
| photo_visibility | text NN DEFAULT DIRECTORY CHECK PRIVATE/DIRECTORY |
| skills_visibility | text NN DEFAULT DIRECTORY CHECK PRIVATE/DIRECTORY |
| academic_visibility | text NN DEFAULT DIRECTORY CHECK PRIVATE/DIRECTORY |
| updated_at | timestamptz NN |

Optional fields; private by user choice. Display plain text, no raw HTML. Directory viewers must receive only authorized projections. Keep one profile per member, created in same transaction as members (or safe upsert backfill).

#### 09 `member_academic` — academic (separate from directory projection)
| Column | Type/constraints |
|---|---|
| member_id | uuid PK/FK members |
| faculty_id | uuid ? FK faculties |
| major_id | uuid ? |
| degree_level | text ? CHECK BACHELOR/MASTER/DOCTORATE/OTHER |
| year_of_study | smallint ? CHECK 1..10 (configurable if programs require) |
| admission_year | smallint ? (Gregorian year, validate sensible range) |

FK (major_id, faculty_id) REFERENCES majors(id, faculty_id); CHECK major_id IS NULL OR faculty_id IS NOT NULL. Index faculty/major/year. Row optional for advisor/alumni. Directory projection only exposes selected Faculty/Major/Year when allowed. UI Thai academic labels and BE/CE conversion must not silently change DB year.

#### 10 `member_private` — restricted student/administrative identifiers
| Column | Type/constraints |
|---|---|
| member_id | uuid PK/FK members |
| student_id | text ?, <=50 (keep leading zeros) |
| internal_note | text ? <=2000 |
| updated_by | uuid ? FK auth.users ON DELETE SET NULL |

Partial UQ on normalized student_id where not null (decide single KKU institution assumption; for external institution require namespace). No general directory SELECT. Restrict internal_note further to authorized registrar/admin; do not use it to record sensitive opinions or health data. May omit internal_note if not necessary. Keep explicit visibility separate from members. Do not collect national ID/address/birth date.

#### 11 `member_contacts`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| member_id | uuid NN FK members |
| kind | text NN CHECK KKU_EMAIL/PERSONAL_EMAIL/PHONE/LINE/INSTAGRAM/FACEBOOK/DISCORD/LINKEDIN/GITHUB/PORTFOLIO |
| value | text NN, trimmed, <=500, format per kind |
| visibility | text NN DEFAULT PRIVATE CHECK PRIVATE/DEPARTMENT/DIRECTORY |
| is_primary | boolean NN DEFAULT false |
| version | bigint NN DEFAULT 1 |

UQ(member_id, kind) in MVP (one value per channel; can expand later); no global uniqueness for social handles unless verified requirement. Optional primary meaning preferred contact; if used, partial UQ(member_id) WHERE is_primary. No contact value used as login identity without verified Auth linkage. Instagram/Facebook/LINE ID accept appropriate handle/URL forms; normalize safely, links only https/allowed hosts per type, external portfolio https, don't fetch arbitrary URLs from server. Index member_id, visibility. Self can change value/visibility; admin access to private contacts requires explicit permission + reason on export. DEPARTMENT = viewer who currently shares active department in current term, subject to read capability; executives do not inherit private contact access by title alone.

#### 12 `member_skills`
| Column | Type/constraints |
|---|---|
| member_id | uuid NN FK members |
| skill_id | uuid NN FK skills |
| proficiency | smallint NN CHECK 1..5 |
| evidence_url | text ? <=500 (https) |
| years_experience | numeric(4,1) ? CHECK >=0 AND <=80 |
| note | text ? <=1000 |
| verification_status | text NN DEFAULT SELF_REPORTED CHECK SELF_REPORTED/VERIFIED |
| verified_by | uuid ? FK auth.users ON DELETE SET NULL |
| verified_at | timestamptz ? |
| created_at, updated_at | timestamptz NN |

PK(member_id, skill_id). Index skill_id/proficiency/verification_status. Verified requires verified_at and normally actor; actor nullable only if account deleted while retaining audit. Skill edit resets verification atomically. Evidence/note excluded from default directory unless explicitly approved projection. No client privilege mutation of verified fields.

### C. Organization and lifecycle (2)

#### 13 `academic_terms`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| code | text NN UQ (e.g. 2027, TERM-2027; format not hardcoded) |
| name_th, name_en | text NN |
| starts_on | date NN |
| ends_on | date NN (exclusive) |
| status | text NN DEFAULT DRAFT CHECK DRAFT/CURRENT/CLOSED |
| closed_at | timestamptz ? |
| created_by | uuid ? FK auth.users |
| version | bigint NN DEFAULT 1 |

CHECK starts_on < ends_on; unique partial index on status='CURRENT' for at most one; overlap prevention for all term statuses (DRAFT/CURRENT/CLOSED) per rule; หากต้องยกเลิก draft ให้สร้าง explicit cancellation policy ก่อน ไม่ลบ term ที่มี history. Validate create/activate/close through atomic RPC with locks. No implicit CURRENT term creation during migration. A draft term can be used for planned appointments but no permissions. CURRENT term date ranges and effective business date both must match.

#### 14 `member_appointments`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| member_id | uuid NN FK members |
| term_id | uuid NN FK academic_terms |
| position_id | uuid NN FK positions |
| reports_to_appointment_id | uuid ? FK member_appointments |
| starts_on | date NN |
| ends_on | date NN exclusive |
| status | text NN DEFAULT PLANNED CHECK PLANNED/ACTIVE/CLOSED/CANCELLED |
| is_primary | boolean NN DEFAULT true |
| appointment_note | text ? <=1000 |
| appointed_by | uuid ? FK auth.users |
| activated_at | timestamptz ? |
| ended_reason | text ? <=500 |
| version | bigint NN DEFAULT 1 |

Rules/constraints:
- CHECK starts_on < ends_on; start/end within term; FK existence and active master on new appointment, existing historic refs survive.
- UQ(id,term_id) + composite FK (reports_to_appointment_id,term_id) → appointment(id,term_id). CHECK reports_to_appointment_id IS DISTINCT FROM id. Validate reporting interval overlap/active supervisor, permitted tiers, no cycles (including concurrent updates; lock by term when editing lines).
- Prevent overlapping periods for same member+position+term for non-CANCELLED, and overlapping primary appointments for same member+term. Preserve CLOSED history in range constraints so historical records cannot overlap improperly. Draft/cancel behavior explicitly document. Prefer GiST exclusion with btree_gist if enabled; alternative transaction locks + database constraints/trigger tests. Check maximum holders for PLANNED/ACTIVE/CLOSED temporal overlap at each boundary with transaction lock per position+term (do not merely COUNT current rows; future scheduling matters; singleton exclusion or capacity-safe trigger).
- ACTIVE appointments mean approved, and become effective on starts_on inclusive; CLOSED history included in historical snapshots if the chosen date is within interval, but never grants current access. Activation deliberately authorizes grant creation only separately.
- Term end/date/status, member active, grant scope/status, and appointment effectiveness checked on privileged request; cancel/close/transfer revoke tied grants in same transaction or deny dynamically. Historical edits with audit restricted to admins.
- Index (term_id, position_id, status), (member_id,term_id, starts_on,ends_on), reports_to_appointment_id.

### D. Authentication and RBAC (5)

#### 15 `user_accounts`
| Column | Type/constraints |
|---|---|
| user_id | uuid PK/FK auth.users(id) ON DELETE CASCADE |
| member_id | uuid ? UQ FK members |
| status | text NN DEFAULT PENDING CHECK PENDING/ACTIVE/BLOCKED/REVOKED |
| verified_at | timestamptz ? |
| is_bootstrap_operator | boolean NN DEFAULT false (restricted, not editable via UI) |
| status_reason | text ? <=500 |
| last_seen_at | timestamptz ? |

Non-operator ACTIVE requires member_id and verified_at; all active directory access still requires allowed roles/membership. Bootstrap operator may not have a member record; operator use restricted and audited, not a public bypass. Auth account deletion must not delete member; prefer disabling/revoking account. Privileged actor identity derived from auth.uid(), not payload. No passwords in table.

#### 16 `roles`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| code | text NN UQ |
| name_th, name_en | text NN |
| description | text ? |
| is_system | boolean NN DEFAULT true |
| is_active | boolean NN DEFAULT true |

Seed SUPER_ADMIN, EXECUTIVE, MEMBER_ADMIN, DEPARTMENT_HEAD, CORE_MEMBER, ADVISOR, ALUMNI. Role code immutable; no arbitrary role creation in MVP unless authorization tests and approval explicitly support it.

#### 17 `permissions`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| code | text NN UQ (resource.action) |
| description | text NN |

Permission catalog code-controlled/immutable. Seed exact codes in Section 6 as source of truth. No runtime arbitrary wildcard or access control via display name.

#### 18 `role_permissions`
| Column | Type/constraints |
|---|---|
| role_id | uuid NN FK roles |
| permission_id | uuid NN FK permissions |
| created_at | timestamptz NN |
PK(role_id, permission_id). Permission mapping managed via reviewed seed/migration in Phase 1, not editable through regular UI. Keep default-deny.

#### 19 `user_role_grants`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| user_id | uuid NN FK user_accounts(user_id) |
| role_id | uuid NN FK roles |
| scope_type | text NN CHECK ORGANIZATION/TERM/DEPARTMENT |
| term_id | uuid ? FK academic_terms |
| department_id | uuid ? FK departments |
| appointment_id | uuid ? FK member_appointments |
| starts_at | timestamptz NN DEFAULT now() |
| expires_at | timestamptz ? |
| revoked_at | timestamptz ? |
| granted_by | uuid ? FK auth.users |
| revoked_by | uuid ? FK auth.users |
| reason | text NN, 1–500 |
| version | bigint NN DEFAULT 1 |

- Scope CHECK: ORGANIZATION both null; TERM term NN/department null; DEPARTMENT term NN/department NN.
- SUPER_ADMIN/MEMBER_ADMIN may ORGANIZATION; EXECUTIVE/ADVISOR/CORE_MEMBER normal scope TERM; DEPARTMENT_HEAD must DEPARTMENT; ALUMNI organization scope self-only. Role + scope compatibility enforced; no assigning admin permission from appointment by default.
- For TERM/DEPARTMENT operational roles require appointment_id and bind it to same member, term, role-eligible tier and department where needed. Validate current and future starts_at as appropriate; appointment status/date evaluated live; expired grants denied. Grant uniqueness for equivalent active grants (null-safe unique expression index/NULLS NOT DISTINCT if supported), prevent overlapping duplicate periods or idempotently update/reject.
- starts_at < expires_at when set, revoke terminal; no resurrect by toggling revoked_at. New grant creates record with audit. Protect last active SUPER_ADMIN, self escalation, admin creation restricted to active SUPER_ADMIN explicit reason + reauth policy. User can have multiple role grants; permissions union only within each matching scope; do not treat one role's permission plus another grant's scope as valid.
- Index (user_id, revoked_at, starts_at, expires_at), term_id, department_id, appointment_id. Enforce grant write only from trusted audited RPC.

### E. Operations/security evidence (3)

#### 20 `invitations`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| member_id | uuid NN FK members |
| invited_email_normalized | text NN |
| token_hash | text ? UQ (hash only; nullable when provider handles token) |
| status | text NN DEFAULT PENDING CHECK PENDING/ACCEPTED/REVOKED/EXPIRED |
| expires_at | timestamptz NN |
| accepted_at | timestamptz ? |
| accepted_by | uuid ? FK auth.users |
| created_by | uuid NN FK auth.users |
| revoked_at | timestamptz ? |

Only trusted admin/acceptance RPC. No direct client SELECT on tokens; no raw tokens or full private data in logs. Unique live PENDING invite per member (expire/revoke previous transactionally; stale status does not count as live authorization; check expires_at every time). Reinviting same email to another member must not silently link. Provider link + verified email/user match; invitation accepted and account link/grant setup atomic. Rate limit and expiry (e.g. 72h proposed). No automatic OAuth public admission.

#### 21 `audit_logs`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| event_at | timestamptz NN DEFAULT now() |
| actor_user_id | uuid ? FK auth.users ON DELETE SET NULL |
| action | text NN |
| entity_type | text NN |
| entity_id | uuid ? |
| term_id | uuid ? |
| department_id | uuid ? |
| outcome | text NN CHECK SUCCESS/DENIED/FAILED |
| request_id | text NN |
| reason | text ? <=500 |
| metadata | jsonb NN DEFAULT '{}'::jsonb (allowlist fields only) |

Append-only: no user UPDATE/DELETE. All high-risk writes success audit in same transaction; rejected attempts log through trusted separate path where available (rollback must not erase security telemetry). No contact values, student ID, invitation token, raw import file, secrets, full before/after private records, or auth JWT. Store field names changed, IDs, scoped context, not sensitive values. Metadata size limit. Restricted audit reads; index event_at DESC, actor/action/entity, request_id. Document retention and purge workflow separate controlled operator job, no permanent unlimited PII by default.

#### 22 `import_jobs`
| Column | Type/constraints |
|---|---|
| id | uuid PK |
| initiated_by | uuid NN FK auth.users |
| idempotency_key | text NN |
| file_sha256 | text NN |
| mode | text NN CHECK CREATE_ONLY/UPDATE |
| status | text NN CHECK VALIDATED/COMMITTING/COMPLETED/FAILED/EXPIRED |
| row_count, valid_count, error_count | integer NN DEFAULT 0, >=0 |
| summary | jsonb NN DEFAULT '{}'::jsonb (only redacted counts/error codes) |
| expires_at | timestamptz NN |
| committed_at | timestamptz ? |

UQ(initiated_by, idempotency_key); service may use temporary private object/staging table or signed payload validated at commit, bind exact preview/hash and current actor/scope. Never trust preview result from client. Remove temporary PII after completion/expiry. No rows saved raw in audit. Transactional commit + state transition and idempotency lock; retry safely after crash. If status FAILED, return redacted row-specific validation to authorized uploader without leaking other members.

## 5.4 SQL constraints — illustrative implementation fragments

Claude Code must create complete executable migrations, not merely paste these snippets. Choose and check extension availability. These examples assume the exact table names above:

```sql
-- Ensure at most one current administrative term; activation still uses transaction.
CREATE UNIQUE INDEX uq_academic_terms_current
ON public.academic_terms (status)
WHERE status = 'CURRENT';

-- Major must belong to the faculty recorded for that member.
ALTER TABLE public.majors
  ADD CONSTRAINT uq_major_faculty UNIQUE (id, faculty_id);

ALTER TABLE public.member_academic
  ADD CONSTRAINT fk_member_academic_major_faculty
    FOREIGN KEY (major_id, faculty_id)
    REFERENCES public.majors (id, faculty_id),
  ADD CONSTRAINT chk_major_requires_faculty
    CHECK (major_id IS NULL OR faculty_id IS NOT NULL);

-- PostgreSQL date ranges: ends_on is exclusive.
-- Verify btree_gist is available/installed in local and target.
-- Do not assume a plain active-status unique index is enough for history.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE public.member_appointments
  ADD CONSTRAINT chk_appointment_dates CHECK (starts_on < ends_on),
  ADD CONSTRAINT ex_member_position_period
    EXCLUDE USING gist (
      member_id WITH =, term_id WITH =, position_id WITH =,
      daterange(starts_on, ends_on, '[)') WITH &&
    ) WHERE (status <> 'CANCELLED'),
  ADD CONSTRAINT ex_member_primary_period
    EXCLUDE USING gist (
      member_id WITH =, term_id WITH =,
      daterange(starts_on, ends_on, '[)') WITH &&
    ) WHERE (is_primary AND status <> 'CANCELLED');

-- Scope consistency; eligibility, locks, and cross-table rules need RPC/trigger checks.
ALTER TABLE public.user_role_grants
  ADD CONSTRAINT chk_role_grant_scope CHECK (
    (scope_type = 'ORGANIZATION' AND term_id IS NULL AND department_id IS NULL) OR
    (scope_type = 'TERM' AND term_id IS NOT NULL AND department_id IS NULL) OR
    (scope_type = 'DEPARTMENT' AND term_id IS NOT NULL AND department_id IS NOT NULL)
  ),
  ADD CONSTRAINT chk_grant_expiry CHECK (
    expires_at IS NULL OR starts_at < expires_at
  );
```

Important: SQL constraints alone above do not implement appointment capacity, overlap across terms, circular reporting, appointment/role eligibility, RLS, or column confidentiality. Implement and test them explicitly. Prevent race between two appointment inserts/updates, term activation, invitation acceptance and self/last-admin revoke using row locks or well-defined advisory locks with consistent lock order. If using SECURITY DEFINER, fix search_path, fully qualify relations, validate actor and permission, REVOKE EXECUTE FROM PUBLIC/anon, give only needed grants, avoid recursive RLS. Test direct SQL/PostgREST as authenticated/anon, not service role only.

## 5.5 Required transaction/API operations

Name may follow repo style; expose only authorized inputs. Never permit generic unrestricted update of roles or appointments.

| Operation | Atomic behavior |
|---|---|
| create_member | generate code, main record, profile/academic/private optional, audit |
| update_member / update_own_profile | whitelist fields, version check, field visibility validation, audit redacted changes |
| create/approve_appointment | lock term + member + seat, validate interval/capacity/supervisor, audit |
| transfer_appointment | lock, shorten/close old period, reassign/revalidate affected reporting links, create new record, revoke old tied grants, audit |
| end/cancel_appointment | validate dates/status, protect historical data, revoke tied grants, handle reports_to references, audit |
| activate/close_term | lock term transition, validate overlap, revoke prior operational term grants, audit, no automatic carry-over |
| accept_invitation | validate verified email/expiry/token, lock invite+member, link account/activate permitted baseline grant only as approved, mark accepted, audit |
| grant/revoke_role | authorize actor+scope, ensure role/appointment binding, last admin and self escalation checks, audit |
| verify_member_skill | check dept/permission and skill version, verified metadata set server-side, audit |
| import_preview / commit_import | parse/validate diff, authorize on commit again, lock job/idempotency, write transaction, audit |
| archive_member | authorized transition, close relevant active assignments as policy, revoke grants/block login as confirmed, preserve historical refs, audit |

For each transaction document expected inputs/outputs, errors, side effects, locking order, idempotency and authorization. Cross-row constraints must remain safe even if called directly outside UI. Use RPCs or restricted columns/grants; RLS by itself does not prevent a user from updating allowed rows with unauthorized fields.


# 6. Authorization — RBAC + scoped RLS

**Deny by default.** System role (permission) + grant scope + account state + appointment eligibility + field visibility must all pass. A position grants (eligible to request) a system role, not an automatic superuser.

## 6.1 Permission catalog

กำหนด permission codes และ use-case mapping แบบ centralized ใช้เหมือนกันใน UI/server/RPC/RLS:

| Permission code | ความหมาย |
|---|---|
| dashboard.read | อ่าน aggregate ภายใต้ scope |
| directory.read | อ่าน directory-safe projection เท่านั้น |
| organization.read | อ่านผังและ master data ที่เปิดเผยภายใน |
| members.read | อ่านทะเบียนสมาชิกและข้อมูลที่ถูกอนุญาตตาม scope |
| members.create | สร้างทะเบียนสมาชิก |
| members.update | แก้ field ทะเบียนที่กำหนด |
| members.archive | ปิด/เก็บประวัติสมาชิก |
| members.private.read | อ่าน student ID/ข้อมูลทะเบียนส่วนจำกัด |
| contacts.private.read | อ่าน private contacts สำหรับงานที่ได้รับอนุญาต |
| profile.self.read | อ่านโปรไฟล์ตนเอง |
| profile.self.update | แก้เฉพาะ field ของตนเองที่อนุญาต |
| appointments.read | อ่านประวัติตำแหน่งตาม scope |
| appointments.manage | สร้าง/อนุมัติ/ย้าย/ปิด appointment |
| terms.manage | จัดการวาระ |
| departments.manage | จัดการฝ่าย |
| positions.manage | จัดการ master ตำแหน่ง |
| academics.manage | จัดการคณะ/สาขา |
| skills.catalog.manage | จัดการ skill master |
| skills.verify | ยืนยัน skill ใน scope |
| invitations.manage | จัดการคำเชิญ |
| accounts.manage | จัดการสถานะ/การเชื่อมบัญชี |
| roles.read | อ่าน catalog และ grants ตามสิทธิ์ |
| roles.grant | มอบ/ถอน grant ตามนโยบาย |
| imports.manage | preview/commit import |
| exports.basic | export เฉพาะ projection ที่อนุญาต |
| exports.sensitive | export ข้อมูลจำกัด (ต้องมี read permission ที่ตรง field ด้วย) |
| audit.read | อ่าน audit log ที่ได้รับอนุญาต |

## 6.2 Proposed permission matrix (default baseline)

ตัวอักษร O = organization scope, T = selected current term, D = own authorized department in current term, S = self only, I = internal safe directory (current active organization data; ไม่หมายถึง full member table), – = denied.
สำหรับ ALUMNI self grants may remain after term end without seeing directory. ADVISOR ดูเฉพาะข้อมูลภาพรวมและ directory projection ที่อนุญาต ไม่ได้เป็น administrator. EXECUTIVE ไม่เห็น private contacts/student IDs อัตโนมัติ.

| Capability | SUPER_ADMIN | EXECUTIVE | MEMBER_ADMIN | DEPARTMENT_HEAD | CORE_MEMBER | ADVISOR | ALUMNI |
|---|---|---|---|---|---|---|---|
| dashboard.read | O | T | O | D | T (safe aggregate) | T (safe aggregate) | – |
| directory.read | I | I | I | I | I | I | – |
| organization.read | O | T | O | T (safe) | T (safe) | T (safe) | – |
| members.read | O | T | O | D | – | – | – |
| members.create/update/archive | O | – | O | – | – | – | – |
| members.private.read | O | – | O | – | – | – | – |
| contacts.private.read | O | – | O | – | – | – | – |
| profile.self.read/update | S | S | S | S | S | S | S |
| appointments.read | O | T | O | D | S | – | S |
| appointments.manage | O | T | O | – | – | – | – |
| terms.manage | O | – | O | – | – | – | – |
| departments/positions.manage | O | – | O | – | – | – | – |
| academics.manage | O | – | O | – | – | – | – |
| skills.catalog.manage | O | – | O | – | – | – | – |
| skills.verify | O | – | O | D | – | – | – |
| invitations.manage | O | – | O | – | – | – | – |
| accounts.manage | O | – | – | – | – | – | – |
| roles.read | O | – | – | – | – | – | – |
| roles.grant | O | – | – | – | – | – | – |
| imports.manage | O | – | O | – | – | – | – |
| exports.basic | O | T | O | D | – | – | – |
| exports.sensitive | O | – | – | – | – | – | – |
| audit.read | O | – | – | – | – | – | – |

This is proposed policy, not approved university regulation. Seed as conservative baseline in local; require owner validation before production. USER ROLE grants can be explicitly granted/revoked by SUPER_ADMIN with rationale; no pass-through privileges in Member Admin. Super Admin is elevated operational role, not necessarily President; use least privilege and audit private reads/exports. Define own appointment history as `appointments.read` self exception for linked member (even Alumni), not broader scope. Implement matrix via granular permissions plus explicit scope rules, do not naïvely encode I/S as broad grants. For dashboard term scope, Core/Advisor only safe aggregate, never detailed restricted records; DEPARTMENT_HEAD aggregate only own department except allowed internal safe directory. MEMBER_ADMIN may create invitations but cannot grant arbitrary roles or activate account privileges; initial CORE_MEMBER grant requires existing approved current appointment + authorized admin-defined invitation role, or separate SUPER_ADMIN grant. Invitation alone cannot grant elevated role. Define precise onboarding handling in RBAC tests.

### Explicit scope and role eligibility

- SUPER_ADMIN: organization grant explicitly approved by another authorized admin/operator; independent of student appointment; if linked member becomes inactive, use documented replacement/exit flow and never leave last admin unprotected. Bootstrap operator requires actual SUPER_ADMIN grant, not flag alone.
- MEMBER_ADMIN: organization grant explicitly assigned by SUPER_ADMIN (normally Executive Secretary or delegated People & Community staff); not automatically inherited from a position. Operational access must be reviewed when member leaves or changes duties.
- EXECUTIVE: current-term grant bound to an approved EXECUTIVE-tier appointment for the linked member.
- DEPARTMENT_HEAD: department grant bound to HEAD-tier appointment in that same department and current term. Deputy Head receives only CORE_MEMBER by default unless an explicitly approved scoped delegation model is implemented and tested; never interpret Deputy Head as automatically full Head.
- CORE_MEMBER: term grant bound to approved active EXECUTIVE/HEAD/DEPUTY_HEAD/SENIOR_ASSOCIATE/ASSOCIATE appointment. ADVISOR: term grant bound to approved active ADVISOR appointment. ALUMNI: organization grant with self-only capabilities for approved alumni account.
- On invitation, authorized admin creates a pending invitation only for existing member. The DB derives baseline CORE_MEMBER or ADVISOR eligibility from approved current appointment, or ALUMNI from approved alumni status. Do not store or accept requested elevated role in invitation payload. If not eligible yet, account can be linked but has no operational read/write until SUPER_ADMIN grants proper role or approved baseline workflow runs. Document the exact transition and test it.
- Grant scope alone is insufficient: e.g. Head's `directory.read` intentionally permits internal safe projection across current term, but their `skills.verify` and `members.read` stay department-scoped. Keep capability-specific exceptions explicit in code and tests; do not widen grant scope itself.

## 6.3 RLS policy requirements

1. Enable RLS for all exposed application tables; revoke unnecessary grants from anon/authenticated; no anon reads of club database, profile photos, master list or directory.
2. `is_active_account()`: actor auth.uid() matches user_accounts ACTIVE + linked member eligibility (ALUMNI exception self-only; operator exception with verified admin grant). Block/revoke checked against DB every access; role claims in JWT/UI are not sufficient.
3. `has_permission(code, term_id, department_id, target_member_id)`: resolve matching grant and role_permission in same grant; verify time, revocation, scope, current appointment and member context. Explicit safe functions for self and directory. Avoid relying on client-supplied term/department to decide scope; derive actual scope from target record (including old/new row for mutations). Authorization of historic records must use explicit authorized scope/permission; self history exception.
4. For DEPARTMENT_HEAD actions, verify target has appropriate appointment in that department + term (not merely last stored department code); deny cross-department writes. If multiple appointments, operations scoped to actual appointment, not global member identity. Owner profile updates only permitted fields.
5. For contacts:
   - PRIVATE: owner or explicit `contacts.private.read` in appropriate scope; restricted audit read where administratively accessed.
   - DEPARTMENT: owner + active same-department members with directory.read, appropriate scoped administrator; no visibility by selecting another term.
   - DIRECTORY: active authorized internal directory viewer; no public access, including logged-out/blocked/alumni viewer.
6. For member_profiles/member_academic/member_skills: owner/full admin separately authorized; safe directory projection must respect visibility toggles, suppress id/evidence/note not intended for viewers, suppress photo link when private. Department Head sees only allowed fields; access to historical appointment does not automatically grant private profile.
7. Grant `SELECT` only on safe views/RPC or permitted base rows/columns. For view security, verify actual PostgreSQL security mode and grants; do not assume any view automatically respects RLS. Explicit `WITH CHECK` on allowed writes; use column grants or controlled RPC to stop an owner changing roles/status/verified metadata.
8. Roles/permissions, private member data, invitations, audit logs and imports: no broad direct client write/read. Audit insert from trusted infrastructure only; service-role never exposed.
9. Authorization mutation must be atomic with audit, and must be valid right after deactivation/revocation. No local cache that survives authorization changes; re-fetch/clear user data after sign out, switch account/term or privilege change.
10. For non-authorized query use 403 or safe 404 (no existence oracle). Pagination/export, aggregate, direct IDs, nested relationships, RPC, storage and search must share permissions.

## 6.4 Security adversarial scenarios (must test using actual distinct identities)

- anon requests GET/list/RPC/storage → denied.
- OAuth uninvited/pending, revoked/blocked user with existing token → no data.
- Core member attempts update other's profile, student_id, status, appointments, role/grant, verified skill metadata → denied.
- Dept Head A requests member/appointment of B or sends forged department_id or term_id → deny scoped operation; public-safe directory remains readable only when designed.
- Core member uses URL/direct Supabase REST to request private data via fields, joins, counts, export or arbitrary filtering → hidden/denied.
- Executive attempts read private contacts/student identifiers or grant role/admin; role grants cannot be combined across scopes to enlarge authority.
- Elevated role with stale term/appointment/expiry/cancelled assignment → immediately denied.
- Malicious self-promotion via metadata/OAuth link, invitation reuse/expiry/wrong verified email, simultaneous acceptance, cross-account linking → denied.
- Attempt last admin revoke/block/delete without replacement → prevented by transactional invariant.
- Race simultaneous singleton/primary appointment creation, simultaneous grant changes, term activation → only allowable commit succeeds.
- Injection in search/filter/path, unsafe HTML/URLs, SVG/script image, unauthorized storage object ID, CSV formulas → rejected or safely rendered.
- Account changes and sign out do not expose cached other-account profiles.

# 7. Storage, Privacy & Security

- Profile pictures: private bucket e.g. member-avatars. Object key generated server-side using member UUID + random immutable filename, not user-supplied arbitrary path. PNG/JPEG/WebP only; verify MIME + content signature + decoded pixel size, size <=2 MB (proposed), reject SVG/executables/polyglot and malformed files. Resize/strip EXIF (especially location) if supported; document exact limits.
- Read photo via server authorization and short-lived signed URL or controlled proxy. Never store long-lived signed/public URLs. RLS/storage policies restrict owner path/scope; if proxy signs links after authorization, restrict underlying bucket client access. Document that already-issued signed links remain valid through short expiry (suggest ≤60–300 sec). For immediate revocation use authorized proxy instead.
- On replace upload new immutable object → validate → transactionally update profile → schedule old file deletion after success; on failure remove orphan with safe cleanup job. Do not delete old object before DB commit.
- All inputs validate server and DB; rate limit login/invitation/import and expensive searches; CSRF/session protections appropriate to framework. Use CSP/security headers compatible with actual Next/Supabase deployment. Prevent HTML/XSS and arbitrary external URL server requests.
- Logging: no secrets, cookies, tokens, contact contents, or national IDs. Correlation/request IDs, no raw spreadsheet values; avoid logging request body/authorization header. Audit admin changes, permission transitions, role grants, phone/student ID restricted access and sensitive exports.
- Display notice before collecting data: purpose, who can see each field, contact for access/correction, retention policy; privacy controls must work (not just labels). Do not collect unnecessary sensitive information. KKU email for access control not inferred from user-entered email.
- Documentation of retention/anonymization/deletion policy and member exit process for owner approval; do not implement arbitrary permanent retention or automatically delete audit/history without approved policy.
- Backups: document how authorized operator backs up PostgreSQL + storage and performs safe restore into isolated test environment; record actual capabilities/limits of selected provider, no promise of backups not configured. Test export/restore in local/test where feasible.
- Do not assert legal compliance from implementation alone; owner must approve organizational privacy notice, data collection/retention policy and production permissions.

# 8. UI/UX & visual design system

Identity: KKU STARTUP ERP, enterprise dashboard with student-friendly UX, KKU Startup Club visual identity.

- White backgrounds, warm brick red brand (proposed #A83223), deep slate/neutral text (#20262E), light neutral panels, border gray, semantic success/warning/error with accessible contrast. Use supplied logo if available; do not reproduce third-party ERP UI exactly.
- Kanit Thai/English font (proposal for web; handbook uses TH Sarabun New but web UI can use Kanit), consistent type hierarchy, spacing 4/8pt system, 8–12px radius; avoid gradients, excessive cards, nested boxes, giant numbers without meaning, low-contrast text, decorative badges and duplicate titles.
- Desktop sidebar collapsible: Dashboard | Core Team | Organization (Chart / Departments / Positions / Academic Terms) | Member Directory | Skills | My Profile | Administration (authorized submenus). Top bar term selector, global safe search if implemented, user menu. Sidebar items reflect permissions, but don't replace backend checks.
- Data tables: sort indicator, sticky header if helpful, accessible focus/keyboard, pagination, filtered count, compact density, responsive horizontal scroll only in table area; mobile card view with relevant info.
- CRUD forms: group fields, labels always visible, explicit required/optional, inline error + summary, save/cancel, loading/disabled submit, success message; no destructive icon-only action. Modal confirmation includes affected member/term and consequences.
- Profile layout: portrait/avatar (fallback initials), name/nickname, primary position, department, term/status. Sections Academic, Contact, Identity/Vision, Skills and Appointment History. Contact visibility label and per-channel control. No fake photos/real people as placeholders.
- Organization Chart: use real DB relationships, display advisors as advisory group; allow fit, zoom, clear department filters, mobile fallback tree/list, vacancies and unassigned members; distinguish primary vs secondary.
- Dashboard charts labels/counts from actual DB and readable legends. Empty state with action appropriate to role; error/retry states, skeletons, reduced motion and keyboard navigation. Responsive at 360/768/1024/1440 px.
- Accessibility target: WCAG-oriented contrast, visible focus, form labels, keyboard navigation and usable dialogs. Check Thai line wrapping and long bilingual labels. Do not claim certified compliance without testing.
- Add a concise style guide with reusable components; prefer actual UI review against requirements over superficial automated "AI slop" score. Capture screenshots with synthetic data for evidence if local tooling permits.

# 9. API/use-case contract

Use consistent server action or REST route style (respect repo), explicit input/output DTO, pagination, and same permission checks on every operation. Do not expose generic privileged CRUD endpoints. Suggested interface:

| Use case | Method / suggested route | Input/behavior |
|---|---|---|
| list members | GET /api/members | term/filter/search/page/pageSize/sort, whitelist |
| get member | GET /api/members/:id | authorized projection, safe 404 |
| create member | POST /api/members | validated sections, transaction |
| edit member | PATCH /api/members/:id | allowed fields + expected version |
| archive member | POST /api/members/:id/archive | reason + effective date + version |
| self profile | GET/PATCH /api/me/profile | server derives actor/member, whitelist |
| photo | POST/DELETE /api/me/photo | authorization, upload validation, cleanup |
| directory | GET /api/directory | safe projection; search filters |
| organization chart | GET /api/organization/chart | termId + asOf, authorized nodes/edges |
| departments/positions/terms | GET plus authorized mutations | master data validation |
| appointment change | POST /api/appointments/... | create/activate/transfer/end/cancel, expected version |
| member skills | GET/PUT /api/me/skills | add/remove/update own skill; reset verification |
| verify skill | POST /api/members/:id/skills/:skillId/verify | scoped + version check |
| invitation | POST /api/admin/invitations | memberId/email (baseline role derived on server) |
| accept invite | POST /api/auth/accept-invitation | verified current session + one-time proof |
| users & grants | POST /api/admin/... | grant/revoke/block/link controlled actions |
| import | POST /api/admin/imports/preview and /commit | batch ID, authorized hash, idempotency |
| export | POST /api/members/export | filters, field allowlist, confirmation |
| dashboard | GET /api/dashboard | authorized aggregate term/dept |
| audit | GET /api/admin/audit-logs | authorized filters/pagination |

DTO response: consistent success(data, pagination/request id) or error(code/message/fieldErrors/request id). Distinguish 400 validation, 401 unauthenticated, 403 forbidden, 404 protected/not found, 409 stale/capacity/duplicate, 422 domain validation, 429 rate limit, 500 generic. No stack traces/PII in response. Use page size cap e.g. 100. For export use streaming or bounded limits and server-side scope. Avoid N+1. Record explain/query performance for realistic synthetic dataset (suggest 500 members, several terms; scale to 5,000 for pagination checks when practical). Never create placeholder endpoints returning success to satisfy UI.

# 10. Implementation checklist — mandatory

สร้างสำเนา checklist นี้ใน repository, รักษา ID และ update evidence/test/commit diff ตามจริง. ทุกข้อ [ ] ต้องมีสถานะคงเหลือชัดเจน. Priority: P0 foundation/security/core data; P1 feature completeness; P2 polish/optional resilience within Phase 1. P0/P1 ทุกข้อที่ applicable ต้องผ่านก่อน production.

## EPIC FDN — Foundation

- [ ] FDN-01 ตรวจ repo, dependencies/lockfile, Git status, existing DB/auth, read project instructions + handbook if available
- [ ] FDN-02 เขียน gap analysis, ADR: stack/version, deployment target, PostgreSQL schema, migration strategy, auth/domain assumptions
- [ ] FDN-03 Setup TypeScript strict, lint, formatting, build, environment validation + .env.example
- [ ] FDN-04 สร้าง Supabase local/dev migration workflow, safe reset instructions (local เท่านั้น), generated DB types
- [ ] FDN-05 สร้าง feature layout + shared UI/design tokens + supplied logo or clear placeholder
- [ ] FDN-06 ตั้ง test scripts และ CI config (ไม่ push/run cloud pipeline โดยพลการ)
- [ ] FDN-07 จัดทำ README quickstart และ dev/test accounts synthetic, no real secrets

## EPIC DB — Schema & master data

- [ ] DB-01 สร้าง 22 application tables ตาม schema contract พร้อม PK/FK/CHECK/UNIQUE/index
- [ ] DB-02 เพิ่ม created_at/updated_at/version trigger และ normalized constraints ตาม schema
- [ ] DB-03 Seed 6 ฝ่าย + 30 ประเภทตำแหน่งตามคู่มือ (ตรวจชื่อ TH/EN/codes/tier)
- [ ] DB-04 Seed 8 skill categories + initial catalog; faculties/majors import และ synthetic test fixtures
- [ ] DB-05 Seed 7 roles, permission catalog + role_permissions ตาม matrix; seed idempotent
- [ ] DB-06 บังคับ faculty-major consistency และ member code unique/race-safe
- [ ] DB-07 บังคับ term single CURRENT, valid dates, no prohibited overlap
- [ ] DB-08 บังคับ appointment date ranges, primary overlap, same member/position overlap, capacity, reports_to same term/cycle prevention
- [ ] DB-09 Transactional role/term/appointment/invitation lifecycle; verify constraints against direct DB/API
- [ ] DB-10 เขียน RLS/grants สำหรับทุก exposed table, storage policy, restricted safe projections
- [ ] DB-11 Migration clean install + upgrade on disposable copy + repeat seed verification, no destructive production ops
- [ ] DB-12 Document ERD/schema/constraint/index and generated types, review actual catalog matches spec

## EPIC IAM — Identity, Authentication, Authorization

- [ ] IAM-01 Login screen, OAuth callback และ session refresh/logout
- [ ] IAM-02 Access pending/denied for verified but uninvited user, domain allowlist configurable
- [ ] IAM-03 Invitation lifecycle: create/revoke/expiry/accept verified email
- [ ] IAM-04 Atomic account/member linkage, prevent duplicate/incorrect association
- [ ] IAM-05 Bootstrap operator runbook, secure first admin, no hardcoded credentials
- [ ] IAM-06 Implement 7 roles + scoped grants, permission checks at all server/RLS entrypoints
- [ ] IAM-07 UI permission-aware navigation, guards, 401/403/404 handling
- [ ] IAM-08 Restrict grant/revoke, prevent self escalation + last admin lockout; audit roles
- [ ] IAM-09 Block/revoke account instantly, deny invalid term/appointment grants
- [ ] IAM-10 Test all matrix cells and direct Supabase/API bypass attempts by separate synthetic actors

## EPIC MEM — Member management

- [ ] MEM-01 List table/card, server search/filter/sort/pagination
- [ ] MEM-02 Add Core Team member/advisor/alumni forms with required fields
- [ ] MEM-03 Academic data faculty/major/year + master data validation
- [ ] MEM-04 Admin edit with version check, duplicate detection, status lifecycle
- [ ] MEM-05 Profile detail with authorized Personal/Academic/Contact/Identity/Skills sections
- [ ] MEM-06 LINE ID/Instagram/Facebook and other optional channels with visibility controls
- [ ] MEM-07 Personal Motto, Personal Vision, Club Vision, skills, optional about/interests
- [ ] MEM-08 My Profile editable fields only; prevent tampering with member code/status/role
- [ ] MEM-09 Photo upload, private access, replace/remove, validation and cleanup
- [ ] MEM-10 Archive/resign flow with explicit reason, preserve history and revoke access as designed
- [ ] MEM-11 Profile completion and missing data indications (do not penalize optional private fields)
- [ ] MEM-12 Unit/integration/E2E for successful and denied CRUD, stale edits and storage

## EPIC ORG — Organization management

- [ ] ORG-01 Departments list/detail/master management; six seeded
- [ ] ORG-02 Positions catalog 30 seed, EN/TH name/tier/department, inactive protection
- [ ] ORG-03 Academic Terms create/draft/current/closed and term selector
- [ ] ORG-04 Appointment create/approve/planned -> active, verify date/capacity/primary
- [ ] ORG-05 Transfer/promote/end/cancel atomic and audit; retain previous assignments
- [ ] ORG-06 Reporting line edit, same term/range validation, prevent self/cycle
- [ ] ORG-07 Org Chart real data, advisor group separate, department grouping, vacancy/unassigned state
- [ ] ORG-08 Member appointment history across terms (current/past/secondary), own and authorized scope
- [ ] ORG-09 Close term, revoke old operational permissions, new term no automatic role carry
- [ ] ORG-10 Tests for current vs historical views, concurrency and capacity; no orphan links

## EPIC SKL — Directory & skills

- [ ] SKL-01 Member directory card/list, scoped profile links + safe visibility
- [ ] SKL-02 Search members by skill/category/proficiency, department and academic filters
- [ ] SKL-03 Skill catalog CRUD/deactivation, categories, duplicate prevention
- [ ] SKL-04 Member skills add/edit/remove, 1–5 proficiency, self-reported indicator
- [ ] SKL-05 Scoped verification by authorized Head/Admin; reset on skill edit, audit
- [ ] SKL-06 Test hidden skills/contact/photo and filtering/count leakage

## EPIC DASH — Dashboard

- [ ] DASH-01 Active Core Team/Advisors/Departments/Position types counts from real database
- [ ] DASH-02 Department/faculty/year/skill distribution and profile completion
- [ ] DASH-03 Term and permission-aware aggregates, distinct counting, historical vs current labeling
- [ ] DASH-04 Empty/error/loading states, vacancy data, responsive charts
- [ ] DASH-05 Test aggregate accuracy and isolation across role scopes

## EPIC IMP — Import & Export

- [ ] IMP-01 CSV UTF-8 + XLSX template and documented field mapping
- [ ] IMP-02 Import parse/preview, row-level errors, size/row limits, no formula evaluation
- [ ] IMP-03 Create-only default, explicit update diff + stale version, authorization
- [ ] IMP-04 Atomic batch commit/idempotency, rollback on error, cleanup raw uploads
- [ ] IMP-05 Export authorized selected fields/filters, default safe projection, formula sanitization
- [ ] IMP-06 Sensitive export explicit field grant/confirmation/audit
- [ ] IMP-07 Test invalid/duplicate/partial/repeated import, malicious formulas, restricted export

## EPIC ADM — Administration

- [ ] ADM-01 Users/accounts status management and linking rules
- [ ] ADM-02 Invitations status list/resend/revoke
- [ ] ADM-03 Role grant UI (scope + eligible appointment + expiry + reason), revoke and last admin protection
- [ ] ADM-04 Master data admin: faculties, majors, departments, positions, skills, terms
- [ ] ADM-05 Append-only audit log with restricted view/search/filters and redaction
- [ ] ADM-06 Add privacy settings and write data retention/exit/restore runbook
- [ ] ADM-07 Document owner configuration and where approval is required before production

## EPIC UX — UI quality

- [ ] UX-01 Layout/sidebar/top bar/term selector responsive, clear navigation
- [ ] UX-02 Kanit font + brand asset + design tokens consistent across screens
- [ ] UX-03 Form validation errors, focus, accessible labels, keyboard dialogs
- [ ] UX-04 Mobile 360/768 and desktop 1024/1440 visual checks, Thai/EN wrapping
- [ ] UX-05 Empty/error/loading/success states, confirmation for sensitive actions
- [ ] UX-06 Real data UI review on synthetic records and long names, no mock-only completion claim

## EPIC QA — Quality gates

- [ ] QA-01 Typecheck pass; lint pass; production build pass (document exact commands)
- [ ] QA-02 Unit tests: validation, normalization, permissions, completion, date logic
- [ ] QA-03 DB integration tests: constraints, migration/seed and atomic operations
- [ ] QA-04 RLS test across anon + distinct roles with normal JWT/authenticated role, not bypass via service
- [ ] QA-05 E2E happy path from login/invite/member -> appointment -> directory -> dashboard
- [ ] QA-06 E2E negative cases login pending, wrong scope, revoked and expired links/grants, XSS/file import
- [ ] QA-07 Race/concurrency tests for invite, appointment capacity, term activation and role lifecycle
- [ ] QA-08 Performance smoke test synthetic dataset, paging/index/query plan
- [ ] QA-09 Dependency/security review, secret scanning, environment separation, no high risk unresolved
- [ ] QA-10 Restore rehearsal in isolated dev/test or explicitly record blocked owner-dependent work
- [ ] QA-11 Final end-to-end smoke test after all fixes; summarize actual pass/fail/skip/blocker counts
- [ ] QA-12 Update docs and handover, baseline acceptance checklist by owner, no unapproved production deployment

---

# 11. Acceptance Test Matrix

ขั้นต่ำต้องมี scenarios ต่อไปนี้ (สร้าง synthetic fixtures อย่างน้อย 2 ฝ่าย + หลายวาระ + active/pending/blocked accounts):

| ID | Test | Expected result |
|---|---|---|
| AT-01 | Run migrations from empty local DB, seed twice | 22 tables, 6 departments, 30 types, no duplicate seeds |
| AT-02 | Create student record with Thai name, nickname, faculty/major/year | Unique member code; valid profile; academic data correct |
| AT-03 | Create faculty advisor without student fields | Allowed; advisor group displayed |
| AT-04 | Faculty A + major of B | Rejected at service and database |
| AT-05 | Accept valid invitation, wrong verified email, reused/expired invite | Valid once; others denied; no wrong linkage |
| AT-06 | Uninvited OAuth or blocked account | Login may authenticate but club access denied |
| AT-07 | Add Head appointment; attempt overlapping singleton/primary via concurrent sessions | Valid first; conflict second or permitted only by capacity |
| AT-08 | Transfer appointment to different department | Old period retained, new effective record, scope updated/revoked, dashboard/Org Chart consistent |
| AT-09 | End term/create next term twice or overlap | Invariant enforced; old access disabled; history retained |
| AT-10 | Create cycle/self/cross-term reporting relation | Rejected even through direct DB/API |
| AT-11 | Edit own motto/vision/skills; attempt edit own role/status/member code | Allowed fields persist; restricted fields denied |
| AT-12 | PRIVATE/DEPARTMENT/DIRECTORY contacts across actors | Only allowed values returned, no raw hidden field |
| AT-13 | Head in dept A verify skill in dept A and B | Allowed in A if proper grant; denied B |
| AT-14 | Change verified skill's proficiency/evidence | Reset to self-reported; verification metadata cleared |
| AT-15 | Upload valid photo, fake MIME/SVG/oversize, fetch object of unauthorized user | Valid succeeds; unsafe/unauthorized rejected |
| AT-16 | Directory long Thai names and combined filter | correct page results, responsive, no PII leakage |
| AT-17 | Multi-appointed member dashboard | total distinct, department breakdown clearly defined |
| AT-18 | Export with restricted fields using non-authorized account | Denied/excluded; no CSV formula execution |
| AT-19 | Import preview invalid row and duplicate commit | No partial data, no duplication; authorized repeat idempotent |
| AT-20 | Two users edit record with same stale version | First succeeds, second gets 409 and refresh prompt |
| AT-21 | Grant or revoke role from Client/low role, stale appointment or expired grant | denied; no privilege escalation |
| AT-22 | Delete/disable last administrator | prevented unless authorized recovery transition |
| AT-23 | Export/audit request via forged scope and direct relation query | denied or safe projection only |
| AT-24 | Archive member | member hidden from active directory, account policy enforced, history survives |
| AT-25 | Check desktop/mobile and keyboard flow | functional no clipped text/blocking horizontal overflow |
| AT-26 | Full clean install, test, build and README steps | repeatable in isolated environment |

Test matrix must include positive + negative cases per operation, each with actual command, result and sanitized evidence. When no external OAuth credentials available, exercise local auth identities and mark real Google OAuth callback as BLOCKED pending configured credentials rather than claim passed.

# 12. Delivery, Definition of Done and final report

Phase 1 ถือว่าพร้อมส่งมอบในระดับ local/test เมื่อ:
- Features P0/P1 applicable implemented end-to-end on real local DB (no mock-only backend) and all critical acceptance cases passed.
- SQL migrations/seeds applying cleanly, constraints and RLS verified; no unresolved security bypass (P0/P1), no untracked secrets.
- Core Team database with user's initial fields (picture, real name, nickname, position, department, faculty/major/year, LINE ID/Instagram/Facebook, personal motto/vision, skills) fully supported and verified.
- Organization correctly seeds 6 departments, 30 position types, maintains appointments per term and history; permission behavior proven on actual DB.
- All screens responsive and clear, privacy constraints enforceable, import/export audited.
- Typecheck, lint, build and applicable tests pass with evidence; unresolved blockers documented honestly.
- Documentation contains setup, migrations, seed, operator bootstrap, role/permission matrix, data/privacy/retention decisions, deployment steps, backup/restore, import template and handover.
- Production readiness is a separate status. Do not announce production ready until real infrastructure configuration, owner acceptance, security/privacy review and configured auth callback are verified.

## 12.1 Required final response from Claude Code (Thai)

ตอบเป็นสรุปที่ตรวจสอบได้:

1. **Executive summary:** implemented vs pending, current environment, Phase 1 status (COMPLETE FOR LOCAL / PARTIAL / BLOCKED / READY FOR OWNER REVIEW) ไม่ใช้คำว่า production complete หากไม่ได้ทดสอบจริง
2. **Checklist tracker:** completed/total by Epic, list IDs remaining, priority and blocker. แยก mandatory vs explicitly deferred; ไม่ตัดรายการเพื่อให้เปอร์เซ็นต์สูง
3. **Implemented features and screen routes:** real paths, database tables/functions, changed files
4. **Database:** migration file names, actual schema/table/seed counts, RLS verification, migration/seed commands
5. **Test report:** exact commands run, pass/fail/skip, unresolved defects, screenshot paths where available; no fabricated test counts
6. **Security:** what was tried, what denied, remaining risk, real auth/provider gaps, data privacy controls
7. **What AI completed vs what owner must do:** clear actionable handover, env names without values
8. **Next steps:** ordered remaining work, instructions to run local, suggested Phase 2 only after Phase 1 acceptance

## 12.2 เจ้าของระบบต้องทำเองหรืออนุมัติก่อนเปิดจริง

- [ ] OWNER-01 ยืนยันรายชื่อฝ่าย/ตำแหน่งตามคู่มือฉบับที่ใช้งานจริง และนโยบายจำนวนผู้ดำรงตำแหน่งพร้อมกัน
- [ ] OWNER-02 ยืนยันวาระ/วันเริ่ม-สิ้นสุด และสายรายงาน (โดยเฉพาะ VP/Head) ตามมติองค์กร
- [ ] OWNER-03 จัดเตรียมรายชื่อคณะ/สาขาและข้อมูลสมาชิกจริงที่ได้รับอนุญาต (ใช้ import template)
- [ ] OWNER-04 จัดเตรียมไฟล์โลโก้ที่อนุญาตให้ใช้และยืนยัน brand colors/font
- [ ] OWNER-05 จัดตั้ง Supabase project, Google OAuth client/provider, authorized domain/redirect URLs; ใส่ credentials ผ่าน environment settings ไม่ส่ง secrets ใน chat/git
- [ ] OWNER-06 ยืนยันบัญชีผู้ดูแลระบบคนแรกและผู้สำรอง; ทบทวน RBAC matrix + ขอบเขตการเห็น LINE/โทรศัพท์/อีเมล/รหัสนักศึกษา
- [ ] OWNER-07 ยืนยันประกาศการใช้ข้อมูลส่วนบุคคล, ความจำเป็นแต่ละฟิลด์, retention and member exit process
- [ ] OWNER-08 ทบทวนจริงกับ Core Team ตัวแทนแต่ละฝ่าย (UAT) และรับรองการใช้งาน
- [ ] OWNER-09 เลือก hosting plan/env, backup policy, domain and approve production deployment/production migration explicitly
- [ ] OWNER-10 ตรวจ Google OAuth และการส่งคำเชิญในระบบจริงด้วยบัญชีทดสอบที่อนุญาต, จัดการนำเข้าข้อมูลจริงหลังผ่าน UAT

**คำสั่งสุดท้าย:** เริ่มที่ Step FDN-01. อ่าน repo และสรุป gap analysis/assumptions, สร้างแผนใน repository, ดำเนินงานตาม dependency และ checklist ต่อทันที ไม่หยุดที่การเสนอแผน หากติด blocker ให้ระบุและทำส่วน independent ต่อ. ห้ามทำ Phase 2 จน Phase 1 ผ่านเกณฑ์. จัดทำ implementation/test evidence และ handover ให้ทีมสามารถพัฒนาต่อได้

---

## Reference & assumptions

- โครงสร้าง 6 ฝ่าย/30 ประเภทตำแหน่ง และชื่อไทย/อังกฤษอิงจาก KKU Startup Club Operations Handbook (ร่าง Version 1.0 ลงวันที่ 24 ธันวาคม 2569) ที่เจ้าของชมรมให้ไว้
- RBAC matrix, account/invitation workflow, date/capacity rules, additional member fields, stack, web font, schema naming และ privacy defaults เป็นข้อเสนอสำหรับ Phase 1 ที่ต้องยืนยันก่อนเปิดใช้จริง
- เอกสารนี้ไม่ใช่การประกาศอนุมัติโครงสร้างหรือนโยบายมหาวิทยาลัย และไม่มี credentials หรือข้อมูลสมาชิกจริง
