// Shared synthetic world for the Phase 1 DB integration tests.
//
// Everything here is SETUP: it runs on the owner connection (superuser, bypasses RLS) so a
// test file starts from a known state. Behaviour under test must always go through
// `as(sql, actor, ...)` with one of the distinct actors below; never assert permissions
// with the owner connection.
//
// All people are fictional ("ทดสอบ" surnames, `.test` emails, obviously fake IDs).

import type { Sql, TransactionSql } from 'postgres';
import { as, authUser, type Actor } from '../helpers/db';

export interface Person extends Actor {
  memberId: string | null;
  /** Primary appointment in the CURRENT term, when the person has one. */
  apptId?: string;
}

export interface World {
  today: string;
  termId: string;
  prevTermId: string;
  termStart: string;
  termEnd: string;
  dept: Record<string, string>;
  pos: Record<string, string>;
  role: Record<string, string>;
  skill: Record<string, string>;
  faculty: { A: string; B: string };
  major: { A: string; B: string };
  // Actors
  superAdmin: Person;
  memberAdmin: Person;
  executive: Person;
  headA: Person;
  headB: Person;
  coreA: Person;
  advisor: Person;
  alumni: Person;
  pending: Person;
  blocked: Person;
  uninvited: Person;
  anon: null;
  // Data-only members (no login)
  targetA: { memberId: string; apptId: string };
  targetB: { memberId: string; apptId: string };
  /** Fictional values stored on the targets, to check they never leak. */
  secret: {
    phoneA: string;
    phoneB: string;
    lineA: string;
    lineB: string;
    mailA: string;
    mailB: string;
    studentIdA: string;
    studentIdB: string;
  };
}

/** Dept "A" is Technology, dept "B" is Marketing throughout the tests. */
export const DEPT_A = 'TEC';
export const DEPT_B = 'MKT';

let seq = 0;
/** Unique, obviously fictional suffix for names/emails within a test DB. */
export function uniq(prefix = 'x'): string {
  seq += 1;
  return `${prefix}${seq}`;
}

const THAI_DIGITS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
/** A Thai-script fictional surname that is unique per call. */
export function thaiSurname(): string {
  seq += 1;
  return 'ทดสอบ' + String(seq).split('').map((d) => THAI_DIGITS[Number(d)]).join('');
}

async function idMap(sql: Sql, table: string): Promise<Record<string, string>> {
  const rows = await sql.unsafe<{ code: string; id: string }[]>(`select code, id from public.${table}`);
  return Object.fromEntries(rows.map((r) => [r.code, r.id]));
}

export interface MemberOpts {
  first?: string;
  last?: string;
  nickname?: string | null;
  type?: 'STUDENT' | 'FACULTY_ADVISOR' | 'ALUMNI_ADVISOR' | 'ALUMNI' | 'OTHER';
  honorific?: string | null;
  facultyId?: string | null;
  majorId?: string | null;
  year?: number | null;
  studentId?: string | null;
}

/** Owner-side insert of a member with its profile row (and optional academic/private rows). */
export async function addMember(sql: Sql, o: MemberOpts = {}): Promise<string> {
  const [m] = await sql<{ id: string }[]>`
    insert into public.members (first_name_th, last_name_th, nickname, first_name_en, last_name_en, member_type, honorific, joined_on)
    values (${o.first ?? 'สมมติ'}, ${o.last ?? thaiSurname()}, ${o.nickname === undefined ? 'ทดลอง' : o.nickname},
            'Fictional', ${uniq('Sample')}, ${o.type ?? 'STUDENT'}, ${o.honorific ?? null}, app.today() - 100)
    returning id`;
  await sql`insert into public.member_profiles (member_id) values (${m.id})`;
  if (o.facultyId) {
    await sql`insert into public.member_academic (member_id, faculty_id, major_id, degree_level, year_of_study)
              values (${m.id}, ${o.facultyId}, ${o.majorId ?? null}, 'BACHELOR', ${o.year ?? null})`;
  }
  if (o.studentId) {
    await sql`insert into public.member_private (member_id, student_id) values (${m.id}, ${o.studentId})`;
  }
  return m.id;
}

export interface ApptOpts {
  termId?: string;
  startsOn?: string;
  endsOn?: string;
  status?: 'PLANNED' | 'ACTIVE' | 'CLOSED' | 'CANCELLED';
  isPrimary?: boolean;
  reportsTo?: string | null;
}

export async function addAppointment(sql: Sql, w: World, memberId: string, posCode: string, o: ApptOpts = {}): Promise<string> {
  const [a] = await sql<{ id: string }[]>`
    insert into public.member_appointments (member_id, term_id, position_id, reports_to_appointment_id, starts_on, ends_on, status, is_primary)
    values (${memberId}, ${o.termId ?? w.termId}, ${w.pos[posCode]}, ${o.reportsTo ?? null},
            ${o.startsOn ?? w.termStart}::date, ${o.endsOn ?? w.termEnd}::date, ${o.status ?? 'ACTIVE'}, ${o.isPrimary ?? true})
    returning id`;
  return a.id;
}

/** auth.users + user_accounts row. ACTIVE needs a member. */
export async function addAccount(
  sql: Sql,
  email: string,
  memberId: string | null,
  status: 'PENDING' | 'ACTIVE' | 'BLOCKED' | 'REVOKED' = 'ACTIVE'
): Promise<Person> {
  const u = await authUser(sql, email);
  await sql`
    insert into public.user_accounts (user_id, member_id, email_normalized, status, verified_at)
    values (${u.id}, ${memberId}, ${email.toLowerCase()}, ${status}, ${memberId ? sql`now()` : null})`;
  return { ...u, memberId };
}

export interface GrantOpts {
  scope?: 'ORGANIZATION' | 'TERM' | 'DEPARTMENT';
  termId?: string | null;
  deptId?: string | null;
  apptId?: string | null;
  startsAt?: string;
  expiresAt?: string | null;
}

export async function addGrant(sql: Sql, w: World, userId: string, roleCode: string, o: GrantOpts = {}): Promise<string> {
  const scope = o.scope ?? (['SUPER_ADMIN', 'MEMBER_ADMIN', 'ALUMNI'].includes(roleCode) ? 'ORGANIZATION' : roleCode === 'DEPARTMENT_HEAD' ? 'DEPARTMENT' : 'TERM');
  const termId = o.termId !== undefined ? o.termId : scope === 'ORGANIZATION' ? null : w.termId;
  const [g] = await sql<{ id: string }[]>`
    insert into public.user_role_grants (user_id, role_id, scope_type, term_id, department_id, appointment_id, starts_at, expires_at, reason)
    values (${userId}, ${w.role[roleCode]}, ${scope}, ${termId}, ${o.deptId ?? null}, ${o.apptId ?? null},
            ${o.startsAt ?? sql`now()`}, ${o.expiresAt ?? null}, 'สิทธิ์สำหรับการทดสอบ (สมมติ)')
    returning id`;
  return g.id;
}

export async function addContact(sql: Sql, memberId: string, kind: string, value: string, visibility: 'PRIVATE' | 'DEPARTMENT' | 'DIRECTORY') {
  await sql`insert into public.member_contacts (member_id, kind, value, visibility) values (${memberId}, ${kind}, ${value}, ${visibility})`;
}

export async function addSkill(sql: Sql, w: World, memberId: string, skillCode: string, proficiency = 3) {
  await sql`insert into public.member_skills (member_id, skill_id, proficiency) values (${memberId}, ${w.skill[skillCode]}, ${proficiency})`;
}

/** An extra linked member with a CORE_MEMBER grant on a fresh ACTIVE appointment. */
export async function addCoreMember(sql: Sql, w: World, posCode: string, label = 'core'): Promise<Person> {
  const memberId = await addMember(sql, { facultyId: w.faculty.A, majorId: w.major.A, year: 1 });
  const apptId = await addAppointment(sql, w, memberId, posCode);
  const p = await addAccount(sql, `${uniq(label)}@club.test`, memberId);
  await addGrant(sql, w, p.id, 'CORE_MEMBER', { apptId });
  return { ...p, apptId };
}

export async function buildWorld(sql: Sql): Promise<World> {
  const [{ today }] = await sql<{ today: string }[]>`select app.today()::text as today`;
  const [d] = await sql<{ prev_start: string; term_start: string; term_end: string }[]>`
    select (app.today() - 400)::text prev_start, (app.today() - 30)::text term_start, (app.today() + 300)::text term_end`;

  const dept = await idMap(sql, 'departments');
  const pos = await idMap(sql, 'positions');
  const role = await idMap(sql, 'roles');
  const skill = await idMap(sql, 'skills');

  // Fictional faculties/majors.
  const [fa] = await sql<{ id: string }[]>`insert into public.faculties (code, name_th, name_en) values ('TST_FAC_A', 'คณะสมมติเอ (ทดสอบ)', 'Fictional Faculty A') returning id`;
  const [fb] = await sql<{ id: string }[]>`insert into public.faculties (code, name_th, name_en) values ('TST_FAC_B', 'คณะสมมติบี (ทดสอบ)', 'Fictional Faculty B') returning id`;
  const [ma] = await sql<{ id: string }[]>`insert into public.majors (faculty_id, code, name_th, name_en, degree_level) values (${fa.id}, 'TST_MAJ_A', 'สาขาสมมติเอ', 'Fictional Major A', 'BACHELOR') returning id`;
  const [mb] = await sql<{ id: string }[]>`insert into public.majors (faculty_id, code, name_th, name_en, degree_level) values (${fb.id}, 'TST_MAJ_B', 'สาขาสมมติบี', 'Fictional Major B', 'BACHELOR') returning id`;

  // Terms: previous (closed) and current. Windows are half-open and do not overlap.
  const [pt] = await sql<{ id: string }[]>`
    insert into public.academic_terms (code, name_th, name_en, starts_on, ends_on)
    values ('TST-PREV', 'วาระก่อน (ทดสอบ)', 'Previous term (test)', ${d.prev_start}::date, ${d.term_start}::date) returning id`;
  const [ct] = await sql<{ id: string }[]>`
    insert into public.academic_terms (code, name_th, name_en, starts_on, ends_on)
    values ('TST-CUR', 'วาระปัจจุบัน (ทดสอบ)', 'Current term (test)', ${d.term_start}::date, ${d.term_end}::date) returning id`;

  const w = {
    today,
    termId: ct.id,
    prevTermId: pt.id,
    termStart: d.term_start,
    termEnd: d.term_end,
    dept,
    pos,
    role,
    skill,
    faculty: { A: fa.id, B: fb.id },
    major: { A: ma.id, B: mb.id },
    anon: null,
    secret: {
      phoneA: '+66000000101',
      phoneB: '+66000000202',
      lineA: 'fictional_line_target_a',
      lineB: 'fictional_line_target_b',
      mailA: 'target.a@example.test',
      mailB: 'target.b@example.test',
      studentIdA: '000000101-0',
      studentIdB: '000000202-0',
    },
  } as World;

  // Members.
  const mSuper = await addMember(sql, { first: 'ผู้ดูแล', studentId: '000000001-0' });
  const mAdmin = await addMember(sql, { first: 'นายทะเบียน', studentId: '000000002-0' });
  const mExec = await addMember(sql, { first: 'ประธาน', facultyId: fa.id, majorId: ma.id, year: 4, studentId: '000000003-0' });
  const mHeadA = await addMember(sql, { first: 'หัวหน้าเอ', facultyId: fa.id, majorId: ma.id, year: 3, studentId: '000000004-0' });
  const mHeadB = await addMember(sql, { first: 'หัวหน้าบี', facultyId: fb.id, majorId: mb.id, year: 3, studentId: '000000005-0' });
  const mCoreA = await addMember(sql, { first: 'สมาชิกเอ', facultyId: fa.id, majorId: ma.id, year: 2, studentId: '000000006-0' });
  const mAdvisor = await addMember(sql, { first: 'อาจารย์', type: 'FACULTY_ADVISOR', honorific: 'ผศ.ดร.', nickname: null });
  const mAlumni = await addMember(sql, { first: 'ศิษย์เก่า', facultyId: fa.id, majorId: ma.id });
  const mBlocked = await addMember(sql, { first: 'ถูกระงับ', facultyId: fb.id, majorId: mb.id, year: 2 });
  const mTargetA = await addMember(sql, { first: 'เป้าหมายเอ', facultyId: fa.id, majorId: ma.id, year: 2, studentId: w.secret.studentIdA });
  const mTargetB = await addMember(sql, { first: 'เป้าหมายบี', facultyId: fb.id, majorId: mb.id, year: 2, studentId: w.secret.studentIdB });

  // Previous term history for the alumnus, then close that term.
  await addAppointment(sql, w, mAlumni, 'TEC_ASSOC', { termId: pt.id, startsOn: d.prev_start, endsOn: d.term_start });
  await sql`update public.member_appointments set status = 'CLOSED', ended_reason = 'ครบวาระ (ทดสอบ)' where term_id = ${pt.id}`;
  await sql`update public.academic_terms set status = 'CLOSED', closed_at = now() where id = ${pt.id}`;
  await sql`update public.members set status = 'ALUMNI' where id = ${mAlumni}`;
  await sql`update public.academic_terms set status = 'CURRENT' where id = ${ct.id}`;

  // Current-term appointments.
  const aExec = await addAppointment(sql, w, mExec, 'EXE_PRESIDENT');
  const aHeadA = await addAppointment(sql, w, mHeadA, 'TEC_HEAD', { reportsTo: aExec });
  const aHeadB = await addAppointment(sql, w, mHeadB, 'MKT_HEAD', { reportsTo: aExec });
  const aCoreA = await addAppointment(sql, w, mCoreA, 'TEC_ASSOC', { reportsTo: aHeadA });
  const aAdvisor = await addAppointment(sql, w, mAdvisor, 'ADV_CLUB');
  const aBlocked = await addAppointment(sql, w, mBlocked, 'MKT_ASSOC', { reportsTo: aHeadB });
  const aTargetA = await addAppointment(sql, w, mTargetA, 'TEC_ASSOC', { reportsTo: aHeadA });
  const aTargetB = await addAppointment(sql, w, mTargetB, 'MKT_ASSOC', { reportsTo: aHeadB });

  // Accounts.
  w.superAdmin = await addAccount(sql, 'super.admin@club.test', mSuper);
  w.memberAdmin = await addAccount(sql, 'member.admin@club.test', mAdmin);
  w.executive = { ...(await addAccount(sql, 'president@club.test', mExec)), apptId: aExec };
  w.headA = { ...(await addAccount(sql, 'head.tec@club.test', mHeadA)), apptId: aHeadA };
  w.headB = { ...(await addAccount(sql, 'head.mkt@club.test', mHeadB)), apptId: aHeadB };
  w.coreA = { ...(await addAccount(sql, 'core.tec@club.test', mCoreA)), apptId: aCoreA };
  w.advisor = { ...(await addAccount(sql, 'advisor@club.test', mAdvisor)), apptId: aAdvisor };
  w.alumni = await addAccount(sql, 'alumni@club.test', mAlumni);
  w.pending = await addAccount(sql, 'pending@club.test', null, 'PENDING');
  w.blocked = { ...(await addAccount(sql, 'blocked@club.test', mBlocked)), apptId: aBlocked };
  w.uninvited = { ...(await authUser(sql, 'stranger@elsewhere.test')), memberId: null };
  w.targetA = { memberId: mTargetA, apptId: aTargetA };
  w.targetB = { memberId: mTargetB, apptId: aTargetB };

  // Grants.
  await addGrant(sql, w, w.superAdmin.id, 'SUPER_ADMIN');
  await addGrant(sql, w, w.memberAdmin.id, 'MEMBER_ADMIN');
  await addGrant(sql, w, w.executive.id, 'EXECUTIVE', { apptId: aExec });
  await addGrant(sql, w, w.executive.id, 'CORE_MEMBER', { apptId: aExec });
  await addGrant(sql, w, w.headA.id, 'DEPARTMENT_HEAD', { deptId: dept[DEPT_A], apptId: aHeadA });
  await addGrant(sql, w, w.headA.id, 'CORE_MEMBER', { apptId: aHeadA });
  await addGrant(sql, w, w.headB.id, 'DEPARTMENT_HEAD', { deptId: dept[DEPT_B], apptId: aHeadB });
  await addGrant(sql, w, w.headB.id, 'CORE_MEMBER', { apptId: aHeadB });
  await addGrant(sql, w, w.coreA.id, 'CORE_MEMBER', { apptId: aCoreA });
  await addGrant(sql, w, w.advisor.id, 'ADVISOR', { apptId: aAdvisor });
  await addGrant(sql, w, w.alumni.id, 'ALUMNI');
  await addGrant(sql, w, w.blocked.id, 'CORE_MEMBER', { apptId: aBlocked });
  await sql`update public.user_accounts set status = 'BLOCKED', status_reason = 'ระงับเพื่อทดสอบ' where user_id = ${w.blocked.id}`;

  // Contacts on the data targets: one per visibility level.
  await addContact(sql, mTargetA, 'PHONE', w.secret.phoneA, 'PRIVATE');
  await addContact(sql, mTargetA, 'LINE', w.secret.lineA, 'DEPARTMENT');
  await addContact(sql, mTargetA, 'PERSONAL_EMAIL', w.secret.mailA, 'DIRECTORY');
  await addContact(sql, mTargetB, 'PHONE', w.secret.phoneB, 'PRIVATE');
  await addContact(sql, mTargetB, 'LINE', w.secret.lineB, 'DEPARTMENT');
  await addContact(sql, mTargetB, 'PERSONAL_EMAIL', w.secret.mailB, 'DIRECTORY');
  // Actors have a private phone too, so "self" can be checked.
  await addContact(sql, mCoreA, 'PHONE', '+66000000606', 'PRIVATE');
  await addContact(sql, mHeadA, 'PHONE', '+66000000404', 'PRIVATE');

  // Skills.
  await addSkill(sql, w, mTargetA, 'TECH_WEB_DEV', 3);
  await addSkill(sql, w, mTargetB, 'MKT_CONTENT', 3);
  await addSkill(sql, w, mHeadA, 'TECH_AI_ML', 4);
  await addSkill(sql, w, mCoreA, 'TECH_DATA_ANALYSIS', 2);

  return w;
}

// ── Small call helpers (they run inside an `as()` transaction) ──

/**
 * JSON text for a jsonb RPC argument. ALWAYS bind it as `${j(x)}::text::jsonb`: the parameter
 * is then typed text and cast once by the server. Binding it to a bare `::jsonb` placeholder
 * would make postgres.js JSON-encode the string a second time (the RPC would receive a jsonb
 * string and every `p ->> 'key'` would be null).
 */
export const j = (v: unknown) => JSON.stringify(v);

export async function myAccess(sql: Sql, actor: Actor | null) {
  const [r] = await as(sql, actor, (tx) => tx<{ a: MyAccess }[]>`select app.my_access() a`);
  return r.a;
}

export interface MyAccess {
  account: { status: string; member_id: string | null } | null;
  active: boolean;
  grants: { role: string; scope_type: string; term_id: string | null; department_id: string | null }[];
  permissions: string[];
  org_permissions: string[];
}

export async function rows<T = Record<string, unknown>>(tx: TransactionSql, text: string, params: unknown[] = []): Promise<T[]> {
  return (await tx.unsafe(text, params as never[])) as unknown as T[];
}

/** Current `version` of a row, read as the owner (setup data, not an authorization check). */
export async function versionOf(sql: Sql, table: string, id: string, idCol = 'id'): Promise<string> {
  const [r] = await sql.unsafe<{ version: string }[]>(`select version::text from public.${table} where ${idCol} = $1`, [id]);
  return r.version;
}
