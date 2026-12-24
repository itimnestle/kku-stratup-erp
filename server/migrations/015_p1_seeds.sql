-- Phase 1 · 015 — reference seeds (idempotent; safe to re-run; no personal data).
-- Departments and the 30 position types follow the KKU Startup Club Operations Handbook
-- draft v1.0 as quoted in the Phase 1 spec. The skill catalog is a configurable starter set,
-- not anyone's real skills. Faculties/majors are NOT seeded: the owner imports the approved
-- list (OWNER-03); local demo data lives in server/seeds/demo.sql.

insert into public.departments (code, name_en, name_th, sort_order) values
  ('MKT', 'Marketing Department', 'ฝ่ายการตลาด', 1),
  ('LRN', 'Learning Department', 'ฝ่ายวิชาการและการเรียนรู้', 2),
  ('TEC', 'Technology Department', 'ฝ่ายเทคโนโลยี', 3),
  ('PAR', 'Partnerships Department', 'ฝ่ายพันธมิตรและเครือข่าย', 4),
  ('PPL', 'People & Community Department', 'ฝ่ายพัฒนาสมาชิกและชุมชน', 5),
  ('COO', 'Club Coordination Department', 'ฝ่ายประสานงานชมรม', 6)
on conflict (code) do update set name_en = excluded.name_en, name_th = excluded.name_th, sort_order = excluded.sort_order;

insert into public.positions (code, name_en, name_th, department_id, tier, max_concurrent_holders, sort_order)
select v.code, v.name_en, v.name_th, d.id, v.tier, v.max_holders, v.sort_order
from (values
  ('ADV_CLUB', 'Club Advisor', 'อาจารย์ที่ปรึกษาชมรม', null, 'ADVISOR', null::smallint, 1),
  ('ADV_SENIOR', 'Senior Advisor', 'รุ่นพี่ที่ปรึกษา', null, 'ADVISOR', null, 2),
  ('EXE_PRESIDENT', 'President', 'ประธานชมรม', null, 'EXECUTIVE', 1, 10),
  ('EXE_VP', 'Vice President', 'รองประธานชมรม', null, 'EXECUTIVE', null, 11),
  ('EXE_SECRETARY', 'Executive Secretary', 'เลขานุการบริหาร', null, 'EXECUTIVE', null, 12),
  ('EXE_TREASURER', 'Treasurer', 'เหรัญญิก', null, 'EXECUTIVE', null, 13),
  ('MKT_HEAD', 'Head of Marketing', 'หัวหน้าฝ่ายการตลาด', 'MKT', 'HEAD', 1, 20),
  ('MKT_DEPUTY', 'Deputy Head of Marketing', 'รองหัวหน้าฝ่ายการตลาด', 'MKT', 'DEPUTY_HEAD', null, 21),
  ('MKT_SENIOR', 'Senior Marketing Associate', 'สมาชิกอาวุโสฝ่ายการตลาด', 'MKT', 'SENIOR_ASSOCIATE', null, 22),
  ('MKT_ASSOC', 'Marketing Associate', 'สมาชิกฝ่ายการตลาด', 'MKT', 'ASSOCIATE', null, 23),
  ('LRN_HEAD', 'Head of Learning', 'หัวหน้าฝ่ายวิชาการและการเรียนรู้', 'LRN', 'HEAD', 1, 30),
  ('LRN_DEPUTY', 'Deputy Head of Learning', 'รองหัวหน้าฝ่ายวิชาการและการเรียนรู้', 'LRN', 'DEPUTY_HEAD', null, 31),
  ('LRN_SENIOR', 'Senior Learning Associate', 'สมาชิกอาวุโสฝ่ายวิชาการและการเรียนรู้', 'LRN', 'SENIOR_ASSOCIATE', null, 32),
  ('LRN_ASSOC', 'Learning Associate', 'สมาชิกฝ่ายวิชาการและการเรียนรู้', 'LRN', 'ASSOCIATE', null, 33),
  ('TEC_HEAD', 'Head of Technology', 'หัวหน้าฝ่ายเทคโนโลยี', 'TEC', 'HEAD', 1, 40),
  ('TEC_DEPUTY', 'Deputy Head of Technology', 'รองหัวหน้าฝ่ายเทคโนโลยี', 'TEC', 'DEPUTY_HEAD', null, 41),
  ('TEC_SENIOR', 'Senior Technology Associate', 'สมาชิกอาวุโสฝ่ายเทคโนโลยี', 'TEC', 'SENIOR_ASSOCIATE', null, 42),
  ('TEC_ASSOC', 'Technology Associate', 'สมาชิกฝ่ายเทคโนโลยี', 'TEC', 'ASSOCIATE', null, 43),
  ('PAR_HEAD', 'Head of Partnerships', 'หัวหน้าฝ่ายพันธมิตรและเครือข่าย', 'PAR', 'HEAD', 1, 50),
  ('PAR_DEPUTY', 'Deputy Head of Partnerships', 'รองหัวหน้าฝ่ายพันธมิตรและเครือข่าย', 'PAR', 'DEPUTY_HEAD', null, 51),
  ('PAR_SENIOR', 'Senior Partnerships Associate', 'สมาชิกอาวุโสฝ่ายพันธมิตรและเครือข่าย', 'PAR', 'SENIOR_ASSOCIATE', null, 52),
  ('PAR_ASSOC', 'Partnerships Associate', 'สมาชิกฝ่ายพันธมิตรและเครือข่าย', 'PAR', 'ASSOCIATE', null, 53),
  ('PPL_HEAD', 'Head of People & Community', 'หัวหน้าฝ่ายพัฒนาสมาชิกและชุมชน', 'PPL', 'HEAD', 1, 60),
  ('PPL_DEPUTY', 'Deputy Head of People & Community', 'รองหัวหน้าฝ่ายพัฒนาสมาชิกและชุมชน', 'PPL', 'DEPUTY_HEAD', null, 61),
  ('PPL_SENIOR', 'Senior People & Community Associate', 'สมาชิกอาวุโสฝ่ายพัฒนาสมาชิกและชุมชน', 'PPL', 'SENIOR_ASSOCIATE', null, 62),
  ('PPL_ASSOC', 'People & Community Associate', 'สมาชิกฝ่ายพัฒนาสมาชิกและชุมชน', 'PPL', 'ASSOCIATE', null, 63),
  ('COO_HEAD', 'Head of Club Coordination', 'หัวหน้าฝ่ายประสานงานชมรม', 'COO', 'HEAD', 1, 70),
  ('COO_DEPUTY', 'Deputy Head of Club Coordination', 'รองหัวหน้าฝ่ายประสานงานชมรม', 'COO', 'DEPUTY_HEAD', null, 71),
  ('COO_SENIOR', 'Senior Club Coordination Associate', 'สมาชิกอาวุโสฝ่ายประสานงานชมรม', 'COO', 'SENIOR_ASSOCIATE', null, 72),
  ('COO_ASSOC', 'Club Coordination Associate', 'สมาชิกฝ่ายประสานงานชมรม', 'COO', 'ASSOCIATE', null, 73)
) as v (code, name_en, name_th, dept, tier, max_holders, sort_order)
left join public.departments d on d.code = v.dept
on conflict (code) do update set name_en = excluded.name_en, name_th = excluded.name_th, sort_order = excluded.sort_order;

insert into public.skill_categories (code, name_en, name_th, sort_order) values
  ('TECHNOLOGY', 'Technology', 'เทคโนโลยี', 1),
  ('BUSINESS', 'Business', 'ธุรกิจ', 2),
  ('MARKETING', 'Marketing', 'การตลาด', 3),
  ('DESIGN', 'Design', 'การออกแบบ', 4),
  ('RESEARCH', 'Research', 'การวิจัย', 5),
  ('MANAGEMENT', 'Management', 'การบริหารจัดการ', 6),
  ('COMMUNICATION', 'Communication', 'การสื่อสาร', 7),
  ('INNOVATION', 'Innovation', 'นวัตกรรม', 8)
on conflict (code) do update set name_en = excluded.name_en, name_th = excluded.name_th, sort_order = excluded.sort_order;

insert into public.skills (category_id, code, name_en, name_th)
select c.id, v.code, v.name_en, v.name_th
from (values
  ('TECHNOLOGY', 'TECH_WEB_DEV', 'Web Development', 'พัฒนาเว็บไซต์'),
  ('TECHNOLOGY', 'TECH_MOBILE_DEV', 'Mobile App Development', 'พัฒนาแอปมือถือ'),
  ('TECHNOLOGY', 'TECH_DATA_ANALYSIS', 'Data Analysis', 'วิเคราะห์ข้อมูล'),
  ('TECHNOLOGY', 'TECH_AI_ML', 'AI & Machine Learning', 'ปัญญาประดิษฐ์และการเรียนรู้ของเครื่อง'),
  ('TECHNOLOGY', 'TECH_NO_CODE', 'No-code / Low-code Tools', 'เครื่องมือ No-code / Low-code'),
  ('TECHNOLOGY', 'TECH_CLOUD_DEVOPS', 'Cloud & DevOps', 'คลาวด์และ DevOps'),
  ('BUSINESS', 'BIZ_MODEL_CANVAS', 'Business Model Design', 'ออกแบบโมเดลธุรกิจ'),
  ('BUSINESS', 'BIZ_FINANCE', 'Financial Planning', 'วางแผนการเงิน'),
  ('BUSINESS', 'BIZ_PITCHING', 'Pitching', 'การนำเสนอแผนธุรกิจ (Pitching)'),
  ('BUSINESS', 'BIZ_MARKET_SIZING', 'Market Sizing', 'ประเมินขนาดตลาด'),
  ('BUSINESS', 'BIZ_FUNDRAISING', 'Fundraising', 'การระดมทุน'),
  ('MARKETING', 'MKT_CONTENT', 'Content Creation', 'สร้างคอนเทนต์'),
  ('MARKETING', 'MKT_SOCIAL', 'Social Media Marketing', 'การตลาดโซเชียลมีเดีย'),
  ('MARKETING', 'MKT_BRANDING', 'Branding', 'การสร้างแบรนด์'),
  ('MARKETING', 'MKT_GROWTH', 'Growth Marketing', 'การตลาดเพื่อการเติบโต'),
  ('MARKETING', 'MKT_COPYWRITING', 'Copywriting', 'เขียนคำโฆษณา'),
  ('DESIGN', 'DES_UX_UI', 'UX/UI Design', 'ออกแบบ UX/UI'),
  ('DESIGN', 'DES_GRAPHIC', 'Graphic Design', 'ออกแบบกราฟิก'),
  ('DESIGN', 'DES_VIDEO', 'Video Production', 'ผลิตวิดีโอ'),
  ('DESIGN', 'DES_PHOTO', 'Photography', 'การถ่ายภาพ'),
  ('DESIGN', 'DES_PROTOTYPING', 'Prototyping', 'สร้างต้นแบบ'),
  ('RESEARCH', 'RES_USER', 'User Research', 'วิจัยผู้ใช้'),
  ('RESEARCH', 'RES_MARKET', 'Market Research', 'วิจัยตลาด'),
  ('RESEARCH', 'RES_SURVEY', 'Survey Design', 'ออกแบบแบบสอบถาม'),
  ('RESEARCH', 'RES_ACADEMIC', 'Academic Writing', 'เขียนงานวิชาการ'),
  ('RESEARCH', 'RES_COMPETITOR', 'Competitor Analysis', 'วิเคราะห์คู่แข่ง'),
  ('MANAGEMENT', 'MGT_PROJECT', 'Project Management', 'บริหารโครงการ'),
  ('MANAGEMENT', 'MGT_EVENT', 'Event Management', 'จัดการอีเวนต์'),
  ('MANAGEMENT', 'MGT_TEAM_LEAD', 'Team Leadership', 'ภาวะผู้นำทีม'),
  ('MANAGEMENT', 'MGT_OPERATIONS', 'Operations', 'งานปฏิบัติการ'),
  ('MANAGEMENT', 'MGT_BUDGETING', 'Budgeting', 'จัดทำงบประมาณ'),
  ('COMMUNICATION', 'COM_PUBLIC_SPEAKING', 'Public Speaking', 'พูดในที่สาธารณะ'),
  ('COMMUNICATION', 'COM_FACILITATION', 'Facilitation', 'กระบวนกร'),
  ('COMMUNICATION', 'COM_NEGOTIATION', 'Negotiation', 'การเจรจาต่อรอง'),
  ('COMMUNICATION', 'COM_ENGLISH', 'English Communication', 'สื่อสารภาษาอังกฤษ'),
  ('COMMUNICATION', 'COM_WRITING', 'Business Writing', 'เขียนเอกสารธุรกิจ'),
  ('INNOVATION', 'INN_DESIGN_THINKING', 'Design Thinking', 'กระบวนการคิดเชิงออกแบบ'),
  ('INNOVATION', 'INN_LEAN_STARTUP', 'Lean Startup', 'Lean Startup'),
  ('INNOVATION', 'INN_IDEATION', 'Ideation', 'การระดมความคิด'),
  ('INNOVATION', 'INN_PRODUCT', 'Product Management', 'บริหารผลิตภัณฑ์'),
  ('INNOVATION', 'INN_SOCIAL', 'Social Innovation', 'นวัตกรรมเพื่อสังคม')
) as v (category, code, name_en, name_th)
join public.skill_categories c on c.code = v.category
on conflict (code) do update set name_en = excluded.name_en, name_th = excluded.name_th;

insert into public.roles (code, name_en, name_th, description) values
  ('SUPER_ADMIN', 'Super Administrator', 'ผู้ดูแลระบบสูงสุด', 'สิทธิ์ดูแลระบบระดับองค์กร มอบโดยผู้ดูแลคนอื่น ไม่ผูกกับตำแหน่งในชมรม'),
  ('EXECUTIVE', 'Executive', 'คณะกรรมการบริหาร', 'ผูกกับตำแหน่งระดับบริหารในวาระปัจจุบัน'),
  ('MEMBER_ADMIN', 'Member Administrator', 'ผู้ดูแลทะเบียนสมาชิก', 'ดูแลทะเบียน คำเชิญ และ master data ระดับองค์กร'),
  ('DEPARTMENT_HEAD', 'Department Head', 'หัวหน้าฝ่าย', 'ผูกกับตำแหน่งหัวหน้าฝ่ายในวาระปัจจุบัน ขอบเขตเฉพาะฝ่าย'),
  ('CORE_MEMBER', 'Core Member', 'สมาชิกคณะทำงาน', 'สิทธิ์พื้นฐานของผู้ดำรงตำแหน่งในวาระปัจจุบัน'),
  ('ADVISOR', 'Advisor', 'ที่ปรึกษา', 'ดูภาพรวมและสมุดรายชื่อ ไม่ใช่ผู้ดูแลระบบ'),
  ('ALUMNI', 'Alumni', 'ศิษย์เก่า', 'เข้าถึงเฉพาะข้อมูลของตนเอง')
on conflict (code) do update set name_en = excluded.name_en, name_th = excluded.name_th, description = excluded.description;

insert into public.permissions (code, description) values
  ('dashboard.read', 'อ่านสถิติรวมตามขอบเขต'),
  ('directory.read', 'อ่านสมุดรายชื่อภายใน (เฉพาะข้อมูลที่เปิดเผยได้)'),
  ('organization.read', 'อ่านผังองค์กรและ master data ภายใน'),
  ('members.read', 'อ่านทะเบียนสมาชิกตามขอบเขต'),
  ('members.create', 'สร้างทะเบียนสมาชิก'),
  ('members.update', 'แก้ไขทะเบียนสมาชิก'),
  ('members.archive', 'เปลี่ยนสถานะ/เก็บประวัติสมาชิก'),
  ('members.private.read', 'อ่านรหัสนักศึกษาและข้อมูลทะเบียนส่วนจำกัด'),
  ('contacts.private.read', 'อ่านช่องทางติดต่อที่ตั้งเป็นส่วนตัว'),
  ('profile.self.read', 'อ่านโปรไฟล์ของตนเอง'),
  ('profile.self.update', 'แก้ไขโปรไฟล์ของตนเองเฉพาะช่องที่อนุญาต'),
  ('appointments.read', 'อ่านประวัติตำแหน่งตามขอบเขต'),
  ('appointments.manage', 'สร้าง/อนุมัติ/ย้าย/สิ้นสุด/ยกเลิกการแต่งตั้ง'),
  ('terms.manage', 'จัดการวาระ'),
  ('departments.manage', 'จัดการฝ่าย'),
  ('positions.manage', 'จัดการ master ตำแหน่ง'),
  ('academics.manage', 'จัดการคณะ/สาขา'),
  ('skills.catalog.manage', 'จัดการรายการทักษะ'),
  ('skills.verify', 'ยืนยันทักษะในขอบเขต'),
  ('invitations.manage', 'จัดการคำเชิญ'),
  ('accounts.manage', 'จัดการสถานะและการเชื่อมบัญชี'),
  ('roles.read', 'อ่านบทบาทและการมอบสิทธิ์'),
  ('roles.grant', 'มอบ/เพิกถอนสิทธิ์'),
  ('imports.manage', 'นำเข้าข้อมูล (preview/commit)'),
  ('exports.basic', 'ส่งออกข้อมูลที่เปิดเผยได้'),
  ('exports.sensitive', 'ส่งออกข้อมูลจำกัด (ต้องมีสิทธิ์อ่านช่องนั้นด้วย)'),
  ('audit.read', 'อ่านบันทึกการตรวจสอบ'),
  -- Added with 020 (notifications). Kept here because this seed is the matrix's source of truth.
  ('notifications.send', 'ส่งประกาศแจ้งเตือนถึงสมาชิกตามขอบเขต')
on conflict (code) do update set description = excluded.description;

-- Permission matrix (docs/plan/phase-1/RBAC_MATRIX.md). This seed is the source of truth:
-- rows not listed here are removed so the matrix can only change through a reviewed migration.
create temporary table _matrix (role text, perm text, rule text) on commit drop;
insert into _matrix (role, perm, rule)
select 'SUPER_ADMIN', code, case
  when code in ('profile.self.read', 'profile.self.update') then 'SELF'
  when code = 'directory.read' then 'INTERNAL'
  else 'GRANT' end
from public.permissions;
insert into _matrix (role, perm, rule) values
  ('EXECUTIVE', 'dashboard.read', 'GRANT'), ('EXECUTIVE', 'directory.read', 'INTERNAL'),
  ('EXECUTIVE', 'organization.read', 'GRANT'), ('EXECUTIVE', 'members.read', 'GRANT'),
  ('EXECUTIVE', 'profile.self.read', 'SELF'), ('EXECUTIVE', 'profile.self.update', 'SELF'),
  ('EXECUTIVE', 'appointments.read', 'GRANT'), ('EXECUTIVE', 'appointments.manage', 'GRANT'),
  ('EXECUTIVE', 'exports.basic', 'GRANT'), ('EXECUTIVE', 'notifications.send', 'GRANT'),

  ('MEMBER_ADMIN', 'dashboard.read', 'GRANT'), ('MEMBER_ADMIN', 'directory.read', 'INTERNAL'),
  ('MEMBER_ADMIN', 'organization.read', 'GRANT'), ('MEMBER_ADMIN', 'members.read', 'GRANT'),
  ('MEMBER_ADMIN', 'members.create', 'GRANT'), ('MEMBER_ADMIN', 'members.update', 'GRANT'),
  ('MEMBER_ADMIN', 'members.archive', 'GRANT'), ('MEMBER_ADMIN', 'members.private.read', 'GRANT'),
  ('MEMBER_ADMIN', 'contacts.private.read', 'GRANT'),
  ('MEMBER_ADMIN', 'profile.self.read', 'SELF'), ('MEMBER_ADMIN', 'profile.self.update', 'SELF'),
  ('MEMBER_ADMIN', 'appointments.read', 'GRANT'), ('MEMBER_ADMIN', 'appointments.manage', 'GRANT'),
  ('MEMBER_ADMIN', 'terms.manage', 'GRANT'), ('MEMBER_ADMIN', 'departments.manage', 'GRANT'),
  ('MEMBER_ADMIN', 'positions.manage', 'GRANT'), ('MEMBER_ADMIN', 'academics.manage', 'GRANT'),
  ('MEMBER_ADMIN', 'skills.catalog.manage', 'GRANT'), ('MEMBER_ADMIN', 'skills.verify', 'GRANT'),
  ('MEMBER_ADMIN', 'invitations.manage', 'GRANT'), ('MEMBER_ADMIN', 'imports.manage', 'GRANT'),
  ('MEMBER_ADMIN', 'exports.basic', 'GRANT'), ('MEMBER_ADMIN', 'notifications.send', 'GRANT'),

  ('DEPARTMENT_HEAD', 'dashboard.read', 'GRANT'), ('DEPARTMENT_HEAD', 'directory.read', 'INTERNAL'),
  ('DEPARTMENT_HEAD', 'organization.read', 'INTERNAL'), ('DEPARTMENT_HEAD', 'members.read', 'GRANT'),
  ('DEPARTMENT_HEAD', 'profile.self.read', 'SELF'), ('DEPARTMENT_HEAD', 'profile.self.update', 'SELF'),
  ('DEPARTMENT_HEAD', 'appointments.read', 'GRANT'), ('DEPARTMENT_HEAD', 'skills.verify', 'GRANT'),
  ('DEPARTMENT_HEAD', 'exports.basic', 'GRANT'), ('DEPARTMENT_HEAD', 'notifications.send', 'GRANT'),

  ('CORE_MEMBER', 'dashboard.read', 'AGGREGATE'), ('CORE_MEMBER', 'directory.read', 'INTERNAL'),
  ('CORE_MEMBER', 'organization.read', 'INTERNAL'),
  ('CORE_MEMBER', 'profile.self.read', 'SELF'), ('CORE_MEMBER', 'profile.self.update', 'SELF'),
  ('CORE_MEMBER', 'appointments.read', 'SELF'),

  ('ADVISOR', 'dashboard.read', 'AGGREGATE'), ('ADVISOR', 'directory.read', 'INTERNAL'),
  ('ADVISOR', 'organization.read', 'INTERNAL'),
  ('ADVISOR', 'profile.self.read', 'SELF'), ('ADVISOR', 'profile.self.update', 'SELF'),

  ('ALUMNI', 'profile.self.read', 'SELF'), ('ALUMNI', 'profile.self.update', 'SELF'),
  ('ALUMNI', 'appointments.read', 'SELF');

insert into public.role_permissions (role_id, permission_id, scope_rule)
select r.id, p.id, m.rule
from _matrix m join public.roles r on r.code = m.role join public.permissions p on p.code = m.perm
on conflict (role_id, permission_id) do update set scope_rule = excluded.scope_rule;

delete from public.role_permissions rp
where not exists (
  select 1 from _matrix m join public.roles r on r.code = m.role join public.permissions p on p.code = m.perm
  where r.id = rp.role_id and p.id = rp.permission_id
);
