-- SYNTHETIC DEMO DATA — LOCAL / TEST ONLY.
-- Every person here is fictional (surnames end in "สาธิต"/"ตัวอย่าง", emails use the reserved
-- .test domain). It exists to exercise the UI and permissions; it is not club data.
-- Refuses to run on a Supabase-hosted database.

do $$
begin
  if exists (select 1 from pg_roles where rolname in ('supabase_admin', 'authenticator')) then
    raise exception 'demo.sql is local-only and must not run against Supabase';
  end if;
  if exists (select 1 from public.members) then
    raise notice 'demo data already present — skipped';
    return;
  end if;
end
$$;

do $$
declare
  t_old uuid; t_cur uuid;
  d date := app.today();
  f_eng uuid; f_sci uuid; f_biz uuid; f_cp uuid;
  m_eng_ce uuid; m_eng_ie uuid; m_sci_cs uuid; m_biz_mkt uuid; m_biz_fin uuid; m_cp_cs uuid;
  rec record;
  v_id uuid;
  v_appt uuid;
  v_sup uuid;
  v_pres_appt uuid;
  users jsonb := '{}'::jsonb;
begin
  if exists (select 1 from public.members) then return; end if;

  -- Fictional faculties/majors ("ตัวอย่าง") — the owner imports the approved KKU list.
  insert into public.faculties (code, name_th, name_en, sort_order) values
    ('DEMO_ENG', 'คณะวิศวกรรมศาสตร์ (ตัวอย่าง)', 'Faculty of Engineering (demo)', 1),
    ('DEMO_SCI', 'คณะวิทยาศาสตร์ (ตัวอย่าง)', 'Faculty of Science (demo)', 2),
    ('DEMO_BIZ', 'คณะบริหารธุรกิจ (ตัวอย่าง)', 'Business School (demo)', 3),
    ('DEMO_CP', 'วิทยาลัยการคอมพิวเตอร์ (ตัวอย่าง)', 'College of Computing (demo)', 4);
  select id into f_eng from public.faculties where code = 'DEMO_ENG';
  select id into f_sci from public.faculties where code = 'DEMO_SCI';
  select id into f_biz from public.faculties where code = 'DEMO_BIZ';
  select id into f_cp from public.faculties where code = 'DEMO_CP';
  insert into public.majors (faculty_id, code, name_th, name_en, degree_level) values
    (f_eng, 'CE', 'วิศวกรรมคอมพิวเตอร์ (ตัวอย่าง)', 'Computer Engineering (demo)', 'BACHELOR'),
    (f_eng, 'IE', 'วิศวกรรมอุตสาหการ (ตัวอย่าง)', 'Industrial Engineering (demo)', 'BACHELOR'),
    (f_sci, 'CS', 'วิทยาการคอมพิวเตอร์ (ตัวอย่าง)', 'Computer Science (demo)', 'BACHELOR'),
    (f_biz, 'MKT', 'การตลาด (ตัวอย่าง)', 'Marketing (demo)', 'BACHELOR'),
    (f_biz, 'FIN', 'การเงิน (ตัวอย่าง)', 'Finance (demo)', 'BACHELOR'),
    (f_cp, 'DS', 'วิทยาการข้อมูล (ตัวอย่าง)', 'Data Science (demo)', 'BACHELOR');
  select id into m_eng_ce from public.majors where faculty_id = f_eng and code = 'CE';
  select id into m_eng_ie from public.majors where faculty_id = f_eng and code = 'IE';
  select id into m_sci_cs from public.majors where faculty_id = f_sci and code = 'CS';
  select id into m_biz_mkt from public.majors where faculty_id = f_biz and code = 'MKT';
  select id into m_biz_fin from public.majors where faculty_id = f_biz and code = 'FIN';
  select id into m_cp_cs from public.majors where faculty_id = f_cp and code = 'DS';

  -- Terms: last year's (closed) and the current one, both around today's date.
  insert into public.academic_terms (code, name_th, name_en, starts_on, ends_on, status)
  values ('DEMO-PREV', 'วาระก่อนหน้า (ตัวอย่าง)', 'Previous term (demo)', d - 485, d - 120, 'DRAFT')
  returning id into t_old;
  insert into public.academic_terms (code, name_th, name_en, starts_on, ends_on, status)
  values ('DEMO-CUR', 'วาระปัจจุบัน (ตัวอย่าง)', 'Current term (demo)', d - 120, d + 245, 'DRAFT')
  returning id into t_cur;

  -- Members: (key, first_th, last_th, nick, first_en, last_en, type, honorific, faculty, major, year, position, term)
  for rec in select * from (values
    ('pres',   'ภูมิ',   'สาธิตวงศ์',  'ภูมิ',  'Phum',    'Demo',    'STUDENT', null, f_biz, m_biz_mkt, 4, 'EXE_PRESIDENT'),
    ('vp',     'ปาริชาติ', 'ตัวอย่างดี', 'ปาร์',  'Parichat','Sample',  'STUDENT', null, f_eng, m_eng_ie, 4, 'EXE_VP'),
    ('sec',    'กานต์',   'สาธิตกุล',   'กานต์', 'Karn',    'Demo',    'STUDENT', null, f_cp,  m_cp_cs,  3, 'EXE_SECRETARY'),
    ('treas',  'ธนา',    'ตัวอย่างทรัพย์','ธน', 'Thana',   'Sample',  'STUDENT', null, f_biz, m_biz_fin, 3, 'EXE_TREASURER'),
    ('h_mkt',  'มินตรา',  'สาธิตศิลป์', 'มิ้นท์', 'Mintra',  'Demo',    'STUDENT', null, f_biz, m_biz_mkt, 3, 'MKT_HEAD'),
    ('h_lrn',  'วิทย์',   'ตัวอย่างปัญญา','วิทย์','Wit',     'Sample',  'STUDENT', null, f_sci, m_sci_cs, 3, 'LRN_HEAD'),
    ('h_tec',  'ณัฐ',    'สาธิตเทค',   'ณัฐ',  'Nat',     'Demo',    'STUDENT', null, f_eng, m_eng_ce, 3, 'TEC_HEAD'),
    ('h_par',  'ศิริ',   'ตัวอย่างมิตร', 'ศิริ', 'Siri',    'Sample',  'STUDENT', null, f_biz, m_biz_fin, 3, 'PAR_HEAD'),
    ('h_ppl',  'อร',     'สาธิตใจดี',  'อร',   'Orn',     'Demo',    'STUDENT', null, f_cp,  m_cp_cs,  3, 'PPL_HEAD'),
    ('d_mkt',  'เบญ',    'ตัวอย่างแสง', 'เบญ',  'Ben',     'Sample',  'STUDENT', null, f_biz, m_biz_mkt, 2, 'MKT_DEPUTY'),
    ('d_tec',  'ต้นกล้า', 'สาธิตโค้ด',  'กล้า', 'Tonkla',  'Demo',    'STUDENT', null, f_cp,  m_cp_cs,  2, 'TEC_DEPUTY'),
    ('s_tec',  'พลอย',   'ตัวอย่างข้อมูล','พลอย','Ploy',   'Sample',  'STUDENT', null, f_sci, m_sci_cs, 2, 'TEC_SENIOR'),
    ('a_tec1', 'ก้อง',   'สาธิตระบบ',  'ก้อง', 'Kong',    'Demo',    'STUDENT', null, f_eng, m_eng_ce, 1, 'TEC_ASSOC'),
    ('a_tec2', 'ใบเตย',  'ตัวอย่างแอป', 'เตย',  'Baitoey', 'Sample',  'STUDENT', null, f_cp,  m_cp_cs,  1, 'TEC_ASSOC'),
    ('a_mkt',  'ฟ้า',    'สาธิตสื่อ',   'ฟ้า',  'Fah',     'Demo',    'STUDENT', null, f_biz, m_biz_mkt, 1, 'MKT_ASSOC'),
    ('a_lrn',  'ข้าวหอม', 'ตัวอย่างความรู้','หอม','Khaohom', 'Sample',  'STUDENT', null, f_sci, m_sci_cs, 2, 'LRN_ASSOC'),
    ('a_par',  'เจษฎา',  'สาธิตเครือข่าย','เจ', 'Jessada', 'Demo',    'STUDENT', null, f_biz, m_biz_fin, 2, 'PAR_ASSOC'),
    ('a_ppl',  'นภัสสร', 'ตัวอย่างชุมชนสัมพันธ์เพื่อการพัฒนาอย่างยั่งยืน', 'น้ำ', 'Napatsorn', 'Sample-Longname', 'STUDENT', null, f_eng, m_eng_ie, 1, 'PPL_ASSOC'),
    ('a_coo',  'ปุณณ์',  'สาธิตประสาน', 'ปุณณ์','Poon',    'Demo',    'STUDENT', null, f_cp,  m_cp_cs,  1, 'COO_ASSOC'),
    ('adv1',   'สมศักดิ์', 'ตัวอย่างวิชาการ', null, 'Somsak', 'Sample', 'FACULTY_ADVISOR', 'ผศ.ดร.', f_eng, null, null, 'ADV_CLUB'),
    ('adv2',   'อรุณี',  'สาธิตรุ่นพี่', 'พี่อร', 'Arunee', 'Demo',   'ALUMNI_ADVISOR', null, null, null, null, 'ADV_SENIOR'),
    ('free',   'ชนิดา',  'ตัวอย่างใหม่', 'ชิน',  'Chanida', 'Sample',  'STUDENT', null, f_sci, m_sci_cs, 1, null),
    ('alum',   'กิตติ',  'สาธิตศิษย์เก่า','กิต', 'Kitti',   'Demo',    'ALUMNI', null, f_eng, m_eng_ce, null, 'OLD:EXE_PRESIDENT')
  ) as t(k, fth, lth, nick, fen, len, mtype, hon, fac, maj, yr, pos)
  loop
    insert into public.members (first_name_th, last_name_th, nickname, first_name_en, last_name_en, member_type, honorific, joined_on)
    values (rec.fth, rec.lth, rec.nick, rec.fen, rec.len, rec.mtype, rec.hon, d - 200)
    returning id into v_id;
    insert into public.member_profiles (member_id, personal_motto, personal_vision, club_vision, about_me)
    values (v_id,
      case when rec.k in ('pres', 'h_tec', 'a_tec1', 'adv1') then 'ลงมือทำ เรียนรู้ แล้วทำให้ดีกว่าเดิม (ข้อความตัวอย่าง)' end,
      case when rec.k in ('pres', 'h_tec', 'vp') then 'อยากเห็นนักศึกษาสร้างสตาร์ทอัพที่แก้ปัญหาจริง (ตัวอย่าง)' end,
      case when rec.k in ('pres', 'vp', 'sec') then 'ชมรมเป็นพื้นที่ลองผิดลองถูกที่ปลอดภัย (ตัวอย่าง)' end,
      case when rec.k in ('pres', 'h_tec') then 'ข้อมูลสาธิตสำหรับทดสอบระบบเท่านั้น' end);
    if rec.fac is not null then
      insert into public.member_academic (member_id, faculty_id, major_id, degree_level, year_of_study, admission_year)
      values (v_id, rec.fac, rec.maj, case when rec.yr is not null then 'BACHELOR' end, rec.yr,
              case when rec.yr is not null then extract(year from d)::int - rec.yr + 1 end);
    end if;
    if rec.mtype = 'STUDENT' then
      insert into public.member_private (member_id, student_id)
      values (v_id, '99' || lpad((abs(hashtext(rec.k)) % 10000000)::text, 7, '0') || '-0');
    end if;
    insert into public.member_contacts (member_id, kind, value, visibility, is_primary) values
      (v_id, 'KKU_EMAIL', rec.k || '@kkumail.com', 'DIRECTORY', true),
      (v_id, 'LINE', 'demo_' || rec.k, case when rec.k like 'a\_%' then 'DEPARTMENT' else 'DIRECTORY' end, false),
      (v_id, 'PHONE', '+66800000' || lpad((abs(hashtext(rec.k)) % 1000)::text, 3, '0'), 'PRIVATE', false);
    if rec.k in ('pres', 'h_mkt', 'a_mkt') then
      insert into public.member_contacts (member_id, kind, value, visibility) values (v_id, 'INSTAGRAM', '@demo.' || rec.k, 'DIRECTORY');
    end if;
    users := users || jsonb_build_object(rec.k, v_id);
  end loop;

  -- Skills (self-reported, a few verified).
  insert into public.member_skills (member_id, skill_id, proficiency, verification_status, verified_at)
  select (users ->> x.k)::uuid, s.id, x.p, case when x.v then 'VERIFIED' else 'SELF_REPORTED' end, case when x.v then now() end
  from (values
    ('h_tec', 'TECH_WEB_DEV', 5, true), ('h_tec', 'TECH_CLOUD_DEVOPS', 4, false), ('d_tec', 'TECH_WEB_DEV', 4, true),
    ('d_tec', 'TECH_MOBILE_DEV', 3, false), ('s_tec', 'TECH_DATA_ANALYSIS', 4, true), ('s_tec', 'TECH_AI_ML', 3, false),
    ('a_tec1', 'TECH_WEB_DEV', 2, false), ('a_tec1', 'DES_UX_UI', 3, false), ('a_tec2', 'TECH_NO_CODE', 3, false),
    ('h_mkt', 'MKT_BRANDING', 5, false), ('h_mkt', 'MKT_SOCIAL', 4, false), ('d_mkt', 'MKT_CONTENT', 4, false),
    ('a_mkt', 'MKT_CONTENT', 3, false), ('a_mkt', 'DES_GRAPHIC', 3, false), ('pres', 'BIZ_PITCHING', 5, false),
    ('pres', 'MGT_TEAM_LEAD', 4, false), ('vp', 'MGT_PROJECT', 4, false), ('sec', 'COM_WRITING', 4, false),
    ('treas', 'BIZ_FINANCE', 4, false), ('treas', 'MGT_BUDGETING', 4, false), ('h_lrn', 'COM_FACILITATION', 4, false),
    ('a_lrn', 'RES_ACADEMIC', 3, false), ('h_par', 'COM_NEGOTIATION', 4, false), ('a_par', 'BIZ_MARKET_SIZING', 2, false),
    ('h_ppl', 'COM_PUBLIC_SPEAKING', 4, false), ('a_ppl', 'MGT_EVENT', 3, false), ('a_coo', 'MGT_OPERATIONS', 2, false),
    ('adv1', 'INN_LEAN_STARTUP', 5, false), ('adv2', 'BIZ_FUNDRAISING', 4, false), ('free', 'INN_DESIGN_THINKING', 2, false)
  ) as x(k, code, p, v)
  join public.skills s on s.code = x.code;

  -- Previous term: the alumnus served as president; then it is closed.
  insert into public.member_appointments (member_id, term_id, position_id, starts_on, ends_on, status, activated_at)
  select (users ->> 'alum')::uuid, t_old, p.id, d - 485, d - 120, 'ACTIVE', now()
  from public.positions p where p.code = 'EXE_PRESIDENT';
  insert into public.member_appointments (member_id, term_id, position_id, starts_on, ends_on, status, activated_at)
  select (users ->> 'h_tec')::uuid, t_old, p.id, d - 485, d - 120, 'ACTIVE', now()
  from public.positions p where p.code = 'TEC_ASSOC';
  update public.member_appointments set status = 'CLOSED', ended_reason = 'ครบวาระ (ตัวอย่าง)' where term_id = t_old;
  update public.academic_terms set status = 'CLOSED', closed_at = now() where id = t_old;
  update public.members set status = 'ALUMNI' where id = (users ->> 'alum')::uuid;
  update public.academic_terms set status = 'CURRENT' where id = t_cur;

  -- Current term appointments, with reporting lines: heads → president, others → their head.
  select a.id into v_pres_appt from public.member_appointments a where false;
  for rec in select * from (values
    ('pres', 'EXE_PRESIDENT', null), ('vp', 'EXE_VP', 'EXE_PRESIDENT'), ('sec', 'EXE_SECRETARY', 'EXE_PRESIDENT'),
    ('treas', 'EXE_TREASURER', 'EXE_PRESIDENT'), ('h_mkt', 'MKT_HEAD', 'EXE_PRESIDENT'), ('h_lrn', 'LRN_HEAD', 'EXE_PRESIDENT'),
    ('h_tec', 'TEC_HEAD', 'EXE_PRESIDENT'), ('h_par', 'PAR_HEAD', 'EXE_PRESIDENT'), ('h_ppl', 'PPL_HEAD', 'EXE_PRESIDENT'),
    ('d_mkt', 'MKT_DEPUTY', 'MKT_HEAD'), ('d_tec', 'TEC_DEPUTY', 'TEC_HEAD'), ('s_tec', 'TEC_SENIOR', 'TEC_HEAD'),
    ('a_tec1', 'TEC_ASSOC', 'TEC_HEAD'), ('a_tec2', 'TEC_ASSOC', 'TEC_HEAD'), ('a_mkt', 'MKT_ASSOC', 'MKT_HEAD'),
    ('a_lrn', 'LRN_ASSOC', 'LRN_HEAD'), ('a_par', 'PAR_ASSOC', 'PAR_HEAD'), ('a_ppl', 'PPL_ASSOC', 'PPL_HEAD'),
    ('a_coo', 'COO_ASSOC', 'EXE_PRESIDENT'), ('adv1', 'ADV_CLUB', null), ('adv2', 'ADV_SENIOR', null)
  ) as t(k, pos, sup) loop
    select a.id into v_sup from public.member_appointments a join public.positions p on p.id = a.position_id
    where a.term_id = t_cur and p.code = rec.sup limit 1;
    insert into public.member_appointments (member_id, term_id, position_id, reports_to_appointment_id, starts_on, ends_on, status)
    select (users ->> rec.k)::uuid, t_cur, p.id, v_sup, d - 120, d + 245, 'ACTIVE'
    from public.positions p where p.code = rec.pos;
  end loop;
  -- One secondary seat: the TEC head also helps Learning.
  insert into public.member_appointments (member_id, term_id, position_id, starts_on, ends_on, status, is_primary)
  select (users ->> 'h_tec')::uuid, t_cur, p.id, d - 60, d + 245, 'ACTIVE', false
  from public.positions p where p.code = 'LRN_SENIOR';

  -- Demo sign-in identities (fixed ids so the local dev login can list them).
  insert into auth.users (id, email, email_confirmed_at) values
    ('00000000-0000-4000-8000-0000000000a1', 'admin@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a2', 'registrar@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a3', 'president@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a4', 'head.tec@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a5', 'head.mkt@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a6', 'core@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a7', 'advisor@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a8', 'alumni@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000a9', 'pending@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000b0', 'blocked@demo.kku-startup.test', now()),
    ('00000000-0000-4000-8000-0000000000b1', 'outsider@elsewhere.test', now());

  insert into public.user_accounts (user_id, member_id, email_normalized, status, verified_at) values
    ('00000000-0000-4000-8000-0000000000a1', (users ->> 'sec')::uuid, 'admin@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a2', (users ->> 'h_ppl')::uuid, 'registrar@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a3', (users ->> 'pres')::uuid, 'president@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a4', (users ->> 'h_tec')::uuid, 'head.tec@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a5', (users ->> 'h_mkt')::uuid, 'head.mkt@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a6', (users ->> 'a_tec1')::uuid, 'core@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a7', (users ->> 'adv1')::uuid, 'advisor@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a8', (users ->> 'alum')::uuid, 'alumni@demo.kku-startup.test', 'ACTIVE', now()),
    ('00000000-0000-4000-8000-0000000000a9', null, 'pending@demo.kku-startup.test', 'PENDING', null),
    ('00000000-0000-4000-8000-0000000000b0', (users ->> 'a_mkt')::uuid, 'blocked@demo.kku-startup.test', 'ACTIVE', now());

  -- Baseline grants for every linked primary seat, then explicit elevated grants.
  insert into public.user_role_grants (user_id, role_id, scope_type, term_id, appointment_id, reason)
  select ua.user_id, r.id, 'TERM', a.term_id, a.id, 'สิทธิ์พื้นฐานจากการแต่งตั้ง (ข้อมูลสาธิต)'
  from public.user_accounts ua
  join public.member_appointments a on a.member_id = ua.member_id and a.term_id = t_cur and a.is_primary and a.status = 'ACTIVE'
  join public.positions p on p.id = a.position_id
  join public.roles r on r.code = case when p.tier = 'ADVISOR' then 'ADVISOR' else 'CORE_MEMBER' end;

  insert into public.user_role_grants (user_id, role_id, scope_type, reason)
  select '00000000-0000-4000-8000-0000000000a1', id, 'ORGANIZATION', 'ผู้ดูแลระบบสาธิต' from public.roles where code = 'SUPER_ADMIN';
  insert into public.user_role_grants (user_id, role_id, scope_type, reason)
  select '00000000-0000-4000-8000-0000000000a2', id, 'ORGANIZATION', 'ผู้ดูแลทะเบียนสาธิต' from public.roles where code = 'MEMBER_ADMIN';
  insert into public.user_role_grants (user_id, role_id, scope_type, reason)
  select '00000000-0000-4000-8000-0000000000a8', id, 'ORGANIZATION', 'ศิษย์เก่าสาธิต' from public.roles where code = 'ALUMNI';
  insert into public.user_role_grants (user_id, role_id, scope_type, term_id, appointment_id, reason)
  select '00000000-0000-4000-8000-0000000000a3', r.id, 'TERM', t_cur, a.id, 'ประธานชมรม (สาธิต)'
  from public.roles r, public.member_appointments a join public.positions p on p.id = a.position_id
  where r.code = 'EXECUTIVE' and a.term_id = t_cur and p.code = 'EXE_PRESIDENT';
  insert into public.user_role_grants (user_id, role_id, scope_type, term_id, department_id, appointment_id, reason)
  select x.uid::uuid, r.id, 'DEPARTMENT', t_cur, p.department_id, a.id, 'หัวหน้าฝ่าย (สาธิต)'
  from (values ('00000000-0000-4000-8000-0000000000a4', 'TEC_HEAD'), ('00000000-0000-4000-8000-0000000000a5', 'MKT_HEAD'),
               ('00000000-0000-4000-8000-0000000000a2', 'PPL_HEAD')) x(uid, pos)
  join public.positions p on p.code = x.pos
  join public.member_appointments a on a.position_id = p.id and a.term_id = t_cur
  join public.roles r on r.code = 'DEPARTMENT_HEAD';

  update public.user_accounts set status = 'BLOCKED', status_reason = 'บัญชีทดสอบการระงับ (สาธิต)'
  where user_id = '00000000-0000-4000-8000-0000000000b0';
end
$$;

update app.config set value = 'demo.kku-startup.test', updated_at = now() where key = 'allowed_email_domains';
