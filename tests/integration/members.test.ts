// Members: AT-02, AT-03, AT-04, AT-11, AT-13, AT-14, AT-20, AT-23 (write side), AT-24.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import { addAccount, addAppointment, addContact, addGrant, addMember, buildWorld, j, thaiSurname, uniq, versionOf, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

const createMember = (actor: Actor | null, p: object) =>
  as(sql, actor, async (tx) => (await tx<{ id: string }[]>`select app.create_member(${j(p)}::text::jsonb) id`)[0].id);

const student = () => ({
  first_name_th: 'สมหญิง',
  last_name_th: thaiSurname(),
  nickname: 'หญิงทดสอบ',
  first_name_en: 'Fictional',
  last_name_en: uniq('Student'),
  member_type: 'STUDENT',
  academic: { faculty_id: w.faculty.A, major_id: w.major.A, degree_level: 'BACHELOR', year_of_study: 2, admission_year: 2025 },
  private: { student_id: `${uniq('9')}00000-0`.replace(/[^0-9-]/g, '') },
});

describe('AT-02 create a student record', () => {
  it('MEMBER_ADMIN creates a Thai-named student with academic data and a unique KKUS code', async () => {
    const p = student();
    const id = await createMember(w.memberAdmin, p);
    const id2 = await createMember(w.superAdmin, student());

    const [m] = await as(sql, w.memberAdmin, (tx) => tx`
      select m.member_code, m.first_name_th, m.last_name_th, m.nickname, m.member_type, m.status,
             a.faculty_id, a.major_id, a.year_of_study, a.admission_year
      from public.members m join public.member_academic a on a.member_id = m.id where m.id = ${id}`);
    expect(m).toMatchObject({
      first_name_th: 'สมหญิง',
      last_name_th: p.last_name_th,
      nickname: 'หญิงทดสอบ',
      member_type: 'STUDENT',
      status: 'ACTIVE',
      faculty_id: w.faculty.A,
      major_id: w.major.A,
      year_of_study: 2,
      admission_year: 2025,
    });
    expect(m.member_code).toMatch(/^KKUS-\d{6}$/);

    const codes = await as(sql, w.memberAdmin, (tx) => tx<{ member_code: string }[]>`
      select member_code from public.members where id in (${id}, ${id2})`);
    expect(new Set(codes.map((c) => c.member_code)).size).toBe(2);

    // Exactly one profile row was created in the same transaction.
    const prof = await as(sql, w.memberAdmin, (tx) => tx`select 1 from public.member_profiles where member_id = ${id}`);
    expect(prof.length).toBe(1);
  });

  it('member_code is globally unique and immutable at the database level', async () => {
    const [{ member_code }] = await sql`select member_code from public.members limit 1`;
    expect(await sqlState(sql`insert into public.members (member_code, first_name_th, last_name_th, member_type)
                              values (${member_code}, 'ซ้ำ', 'ทดสอบซ้ำ', 'STUDENT')`)).toBe('23505');
    expect(await sqlState(sql`update public.members set member_code = 'KKUS-999999' where member_code = ${member_code}`)).toBe('KK422');
  });

  it('nobody without members.create can create a member', async () => {
    for (const actor of [w.executive, w.headA, w.headB, w.coreA, w.advisor, w.alumni, w.pending, w.blocked, w.uninvited, null]) {
      expect(await sqlState(createMember(actor, student()))).toBe('42501');
    }
  });
});

describe('AT-03 create a faculty advisor', () => {
  it('is allowed without any student fields and shows in the advisor group', async () => {
    const last = thaiSurname();
    const id = await createMember(w.memberAdmin, {
      first_name_th: 'อาจารย์สมมติ', last_name_th: last, honorific: 'รศ.', member_type: 'FACULTY_ADVISOR',
    });
    const acad = await as(sql, w.memberAdmin, (tx) => tx`select 1 from public.member_academic where member_id = ${id}`);
    const priv = await as(sql, w.memberAdmin, (tx) => tx`select 1 from public.member_private where member_id = ${id}`);
    expect(acad.length).toBe(0);
    expect(priv.length).toBe(0);

    const [{ r }] = await as(sql, w.coreA, (tx) => tx`select app.directory_search(${j({ group: 'ADVISOR', q: last })}::text::jsonb) r`);
    expect(r.total).toBe(1);
    expect(r.items[0]).toMatchObject({ id, member_type: 'FACULTY_ADVISOR', honorific: 'รศ.' });
    expect(r.items[0].academic).toBeUndefined();
  });
});

describe('AT-04 faculty A with a major of faculty B', () => {
  it('is rejected through the RPC and nothing is persisted', async () => {
    const last = thaiSurname();
    const p = { ...student(), last_name_th: last, academic: { faculty_id: w.faculty.A, major_id: w.major.B } };
    expect(await sqlState(createMember(w.memberAdmin, p))).toBe('23503');
    const left = await as(sql, w.memberAdmin, (tx) => tx`select 1 from public.members where last_name_th = ${last}`);
    expect(left.length).toBe(0);
  });

  it('is rejected on update too, and a major without a faculty is rejected', async () => {
    const v = await versionOf(sql, 'members', w.targetA.memberId);
    expect(await sqlState(as(sql, w.memberAdmin, (tx) =>
      tx`select app.update_member(${w.targetA.memberId}, ${v}::bigint, ${j({ academic: { major_id: w.major.B } })}::text::jsonb)`))).toBe('23503');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) =>
      tx`select app.update_member(${w.targetA.memberId}, ${v}::bigint, ${j({ academic: { faculty_id: null, major_id: w.major.A } })}::text::jsonb)`))).toBe('23514');
  });

  it('is rejected by the database itself (composite FK), not only by the service', async () => {
    const m = await addMember(sql);
    expect(await sqlState(sql`insert into public.member_academic (member_id, faculty_id, major_id) values (${m}, ${w.faculty.A}, ${w.major.B})`)).toBe('23503');
  });
});

describe('AT-11 own profile', () => {
  it('a core member edits own nickname, motto and visions; they persist and version bumps', async () => {
    const v = await versionOf(sql, 'members', w.coreA.memberId!);
    const [{ nv }] = await as(sql, w.coreA, (tx) => tx`
      select app.update_own_profile(${v}::bigint, ${j({
        nickname: 'ชื่อเล่นใหม่',
        profile: { personal_motto: 'ทำจริง เรียนจริง (ทดสอบ)', personal_vision: 'วิสัยทัศน์สมมติ', club_vision: 'ชมรมสมมติ' },
      })}::text::jsonb) nv`);
    expect(Number(nv)).toBe(Number(v) + 1);
    const [p] = await as(sql, w.coreA, (tx) => tx`
      select m.nickname, p.personal_motto, p.personal_vision, p.club_vision
      from public.members m join public.member_profiles p on p.member_id = m.id where m.id = ${w.coreA.memberId}`);
    expect(p).toEqual({ nickname: 'ชื่อเล่นใหม่', personal_motto: 'ทำจริง เรียนจริง (ทดสอบ)', personal_vision: 'วิสัยทัศน์สมมติ', club_vision: 'ชมรมสมมติ' });
  });

  it('a core member can add/edit own skills', async () => {
    await as(sql, w.coreA, (tx) => tx`select app.set_member_skill(${w.coreA.memberId}, ${j({ skill_id: w.skill.DES_UX_UI, proficiency: 3 })}::text::jsonb)`);
    const s = await as(sql, w.coreA, (tx) => tx`select proficiency from public.member_skills where member_id = ${w.coreA.memberId} and skill_id = ${w.skill.DES_UX_UI}`);
    expect(s).toEqual([{ proficiency: 3 }]);
  });

  it('editing own status, member_code, role, student_id or photo path through update_own_profile is denied', async () => {
    const v = await versionOf(sql, 'members', w.coreA.memberId!);
    for (const p of [
      { status: 'ALUMNI' },
      { member_code: 'KKUS-000001' },
      { role: 'SUPER_ADMIN' },
      { member_type: 'FACULTY_ADVISOR' },
      { private: { student_id: '123' } },
      { profile: { photo_object_path: 'member-avatars/x.webp' } },
      { nickname: 'ok', status: 'ACTIVE' },
    ]) {
      expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.update_own_profile(${v}::bigint, ${j(p)}::text::jsonb)`))).toBe('42501');
    }
    const [m] = await as(sql, w.coreA, (tx) => tx`select status, member_type from public.members where id = ${w.coreA.memberId}`);
    expect(m).toEqual({ status: 'ACTIVE', member_type: 'STUDENT' });
  });

  it('a core member cannot use the admin paths on their own record either', async () => {
    const v = await versionOf(sql, 'members', w.coreA.memberId!);
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.update_member(${w.coreA.memberId}, ${v}::bigint, ${j({ nickname: 'x' })}::text::jsonb)`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.change_member_status(${w.coreA.memberId}, ${v}::bigint, 'ALUMNI', 'อยากเป็นศิษย์เก่า')`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`update public.members set status = 'ALUMNI' where id = ${w.coreA.memberId}`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`update public.member_profiles set personal_motto = 'x' where member_id = ${w.coreA.memberId}`))).toBe('42501');
  });

  it('pending, blocked and uninvited users cannot update a profile', async () => {
    for (const actor of [w.pending, w.blocked, w.uninvited]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.update_own_profile(1, ${j({ nickname: 'x' })}::text::jsonb)`))).toBe('42501');
    }
  });
});

describe('6.4 core member attacks other members', () => {
  it('cannot update another profile, contacts, skills, student ID or status', async () => {
    const t = w.targetA.memberId;
    const v = await versionOf(sql, 'members', t);
    const calls = [
      (tx: any) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ nickname: 'x' })}::text::jsonb)`,
      (tx: any) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ private: { student_id: '1' } })}::text::jsonb)`,
      (tx: any) => tx`select app.set_member_contacts(${t}, ${j([{ kind: 'LINE', value: 'evil_handle', visibility: 'DIRECTORY' }])}::text::jsonb)`,
      (tx: any) => tx`select app.set_member_skill(${t}, ${j({ skill_id: w.skill.TECH_WEB_DEV, proficiency: 1 })}::text::jsonb)`,
      (tx: any) => tx`select app.remove_member_skill(${t}, ${w.skill.TECH_WEB_DEV})`,
      (tx: any) => tx`select app.change_member_status(${t}, ${v}::bigint, 'ARCHIVED', 'ลบทิ้ง')`,
      (tx: any) => tx`select app.set_member_photo(${t}, null)`,
    ];
    for (const call of calls) {
      expect(await sqlState(as(sql, w.coreA, call))).toBe('42501');
    }
    expect(await versionOf(sql, 'members', t)).toBe(v);
  });
});

describe('AT-23 forged scope on writes', () => {
  it('Head A cannot update, archive or edit contacts of a dept B member', async () => {
    const t = w.targetB.memberId;
    const v = await versionOf(sql, 'members', t);
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ nickname: 'x' })}::text::jsonb)`))).toBe('42501');
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.change_member_status(${t}, ${v}::bigint, 'INACTIVE', 'ปลอม')`))).toBe('42501');
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.set_member_contacts(${t}, '[]'::jsonb)`))).toBe('42501');
  });

  it('Head A has no members.update even inside dept A (matrix: members.update is O-only)', async () => {
    const t = w.targetA.memberId;
    const v = await versionOf(sql, 'members', t);
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ nickname: 'x' })}::text::jsonb)`))).toBe('42501');
  });

  it('the Executive cannot write private data (student ID) even for a term member', async () => {
    const t = w.targetA.memberId;
    const v = await versionOf(sql, 'members', t);
    expect(await sqlState(as(sql, w.executive, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ private: { student_id: '1' } })}::text::jsonb)`))).toBe('42501');
  });
});

describe('AT-20 optimistic concurrency', () => {
  it('two admins with the same version: first succeeds, second gets KK409', async () => {
    const t = w.targetB.memberId;
    const v = await versionOf(sql, 'members', t);
    const [{ nv }] = await as(sql, w.memberAdmin, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ nickname: 'แรก' })}::text::jsonb) nv`);
    expect(Number(nv)).toBe(Number(v) + 1);
    expect(await sqlState(as(sql, w.superAdmin, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ nickname: 'สอง' })}::text::jsonb)`))).toBe('KK409');
    const [m] = await as(sql, w.memberAdmin, (tx) => tx`select nickname from public.members where id = ${t}`);
    expect(m.nickname).toBe('แรก');
  });

  it('a stale own-profile update gets KK409', async () => {
    const v = await versionOf(sql, 'members', w.headA.memberId!);
    await as(sql, w.headA, (tx) => tx`select app.update_own_profile(${v}::bigint, ${j({ nickname: 'หนึ่ง' })}::text::jsonb)`);
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.update_own_profile(${v}::bigint, ${j({ nickname: 'สอง' })}::text::jsonb)`))).toBe('KK409');
  });

  it('update_member refuses status/member_code changes (status has its own transition)', async () => {
    const t = w.targetB.memberId;
    const v = await versionOf(sql, 'members', t);
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ status: 'ARCHIVED' })}::text::jsonb)`))).toBe('KK422');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.update_member(${t}, ${v}::bigint, ${j({ member_code: 'KKUS-000777' })}::text::jsonb)`))).toBe('KK422');
  });
});

describe('AT-13 / AT-14 skill verification', () => {
  const updatedAt = async (member: string, skill: string) =>
    (await sql<{ u: string }[]>`select updated_at::text u from public.member_skills where member_id = ${member} and skill_id = ${skill}`)[0].u;
  const verify = (actor: Actor, member: string, skill: string, at: string, ok = true) =>
    as(sql, actor, (tx) => tx`select app.verify_member_skill(${member}, ${skill}, ${at}::timestamptz, ${ok})`);

  it('Head A verifies a skill of a dept A member', async () => {
    const s = w.skill.TECH_WEB_DEV;
    await verify(w.headA, w.targetA.memberId, s, await updatedAt(w.targetA.memberId, s));
    const [r] = await as(sql, w.headA, (tx) => tx`
      select verification_status, verified_by, verified_at is not null has_at
      from public.member_skills where member_id = ${w.targetA.memberId} and skill_id = ${s}`);
    expect(r).toEqual({ verification_status: 'VERIFIED', verified_by: w.headA.id, has_at: true });
  });

  it('Head A cannot verify a skill of a dept B member', async () => {
    const s = w.skill.MKT_CONTENT;
    expect(await sqlState(verify(w.headA, w.targetB.memberId, s, await updatedAt(w.targetB.memberId, s)))).toBe('42501');
  });

  it('Head B can verify in B (positive control for the B side)', async () => {
    const s = w.skill.MKT_CONTENT;
    expect(await sqlState(verify(w.headB, w.targetB.memberId, s, await updatedAt(w.targetB.memberId, s)))).toBe('OK');
  });

  it('a Head cannot verify their own skill', async () => {
    const s = w.skill.TECH_AI_ML;
    expect(await sqlState(verify(w.headA, w.headA.memberId!, s, await updatedAt(w.headA.memberId!, s)))).toBe('42501');
  });

  it('core member, executive and advisor cannot verify', async () => {
    const s = w.skill.TECH_DATA_ANALYSIS;
    const at = await updatedAt(w.coreA.memberId!, s);
    for (const actor of [w.coreA, w.executive, w.advisor, w.alumni]) {
      expect(await sqlState(verify(actor, w.coreA.memberId!, s, at))).toBe('42501');
    }
  });

  it('verifying with a stale updated_at gets KK409', async () => {
    const s = w.skill.TECH_DATA_ANALYSIS;
    expect(await sqlState(verify(w.headA, w.coreA.memberId!, s, '2000-01-01T00:00:00Z'))).toBe('KK409');
  });

  it('AT-14 editing a verified skill (by admin) resets it to SELF_REPORTED and clears metadata', async () => {
    const s = w.skill.TECH_WEB_DEV;
    const [before] = await as(sql, w.memberAdmin, (tx) => tx`select verification_status from public.member_skills where member_id = ${w.targetA.memberId} and skill_id = ${s}`);
    expect(before.verification_status).toBe('VERIFIED');
    await as(sql, w.memberAdmin, (tx) => tx`select app.set_member_skill(${w.targetA.memberId}, ${j({ skill_id: s, proficiency: 5, note: 'แก้ไขหลักฐาน (ทดสอบ)' })}::text::jsonb)`);
    const [r] = await as(sql, w.memberAdmin, (tx) => tx`
      select proficiency, verification_status, verified_by, verified_at from public.member_skills
      where member_id = ${w.targetA.memberId} and skill_id = ${s}`);
    expect(r).toEqual({ proficiency: 5, verification_status: 'SELF_REPORTED', verified_by: null, verified_at: null });
  });

  it('AT-14 the owner editing their own verified skill also resets it', async () => {
    const s = w.skill.TECH_DATA_ANALYSIS;
    await verify(w.headA, w.coreA.memberId!, s, await updatedAt(w.coreA.memberId!, s));
    await as(sql, w.coreA, (tx) => tx`select app.set_member_skill(${w.coreA.memberId}, ${j({ skill_id: s, proficiency: 5 })}::text::jsonb)`);
    const [r] = await as(sql, w.coreA, (tx) => tx`select verification_status, verified_by from public.member_skills where member_id = ${w.coreA.memberId} and skill_id = ${s}`);
    expect(r).toEqual({ verification_status: 'SELF_REPORTED', verified_by: null });
  });

  // FIXED in 017 — was a DEFECT (006_p1_member_records.sql): CHECK (evidence_url ~ '^https://[^\s]{4,490}$') uses a
  // repetition bound above PostgreSQL's regex limit (255), so EVERY non-null evidence_url fails
  // with 2201B "invalid regular expression: invalid repetition count(s)". Correct behaviour:
  // a valid https URL is accepted and editing it resets verification (AT-14 "proficiency/evidence").
  let evidenceOutcome = '';
  it('probe: saving a skill with an https evidence_url (records the outcome)', async () => {
    const s = w.skill.TECH_DATA_ANALYSIS;
    evidenceOutcome = await sqlState(as(sql, w.coreA, (tx) => tx`
      select app.set_member_skill(${w.coreA.memberId}, ${j({ skill_id: s, proficiency: 4, evidence_url: 'https://example.test/portfolio' })}::text::jsonb)`));
    expect(['OK', '2201B']).toContain(evidenceOutcome);
    // Same failure on a direct owner insert: it is the column CHECK itself.
    const m = await addMember(sql);
    expect(['OK', '2201B']).toContain(await sqlState(sql`
      insert into public.member_skills (member_id, skill_id, proficiency, evidence_url) values (${m}, ${s}, 3, 'https://example.test/x')`));
  });
  // Fixed in 017 (CHECK rewritten without the out-of-range repetition bound).
  it('AT-14 a skill with an https evidence_url can be saved', () => {
    expect(evidenceOutcome).toBe('OK');
  });

  it('a member cannot write verified metadata directly', async () => {
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`
      update public.member_skills set verification_status = 'VERIFIED', verified_at = now() where member_id = ${w.coreA.memberId}`))).toBe('42501');
  });
});

describe('AT-24 archive a member', () => {
  it('hides the member from the directory, revokes the account and keeps history', async () => {
    const last = thaiSurname();
    const m = await addMember(sql, { last, facultyId: w.faculty.A, majorId: w.major.A, year: 1 });
    const appt = await addAppointment(sql, w, m, 'TEC_ASSOC', { reportsTo: w.headA.apptId });
    await addContact(sql, m, 'PERSONAL_EMAIL', 'archivee@example.test', 'DIRECTORY');
    const acct = await addAccount(sql, `${uniq('archivee')}@club.test`, m);
    await addGrant(sql, w, acct.id, 'CORE_MEMBER', { apptId: appt });

    const before = await as(sql, w.coreA, (tx) => tx<{ r: any }[]>`select app.directory_search(${j({ q: last })}::text::jsonb) r`);
    expect(before[0].r.total).toBe(1);
    expect((await as(sql, acct, (tx) => tx`select * from public.departments`)).length).toBe(6);

    // Head A (no members.archive) is denied; MEMBER_ADMIN archives.
    const v = await versionOf(sql, 'members', m);
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.change_member_status(${m}, ${v}::bigint, 'ARCHIVED', 'ออกจากชมรม')`))).toBe('42501');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.change_member_status(${m}, ${v}::bigint, 'ARCHIVED', '')`))).toBe('KK400');
    await as(sql, w.memberAdmin, (tx) => tx`select app.change_member_status(${m}, ${v}::bigint, 'ARCHIVED', 'ออกจากชมรม (ทดสอบ)')`);

    // Directory: gone from search, profile is a safe 404, DIRECTORY contact no longer listed.
    const after = await as(sql, w.coreA, (tx) => tx<{ r: any }[]>`select app.directory_search(${j({ q: last })}::text::jsonb) r`);
    expect(after[0].r.total).toBe(0);
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.directory_profile(${m})`))).toBe('KK404');
    expect((await as(sql, w.coreA, (tx) => tx`select 1 from public.member_contacts where member_id = ${m}`)).length).toBe(0);

    // Account policy: account REVOKED, grants revoked, the former user sees nothing.
    const [ua] = await as(sql, w.superAdmin, (tx) => tx`select status from public.user_accounts where user_id = ${acct.id}`);
    expect(ua.status).toBe('REVOKED');
    const grants = await as(sql, w.superAdmin, (tx) => tx`select revoked_at from public.user_role_grants where user_id = ${acct.id}`);
    expect(grants.length).toBe(1);
    expect(grants[0].revoked_at).not.toBeNull();
    expect((await as(sql, acct, (tx) => tx`select * from public.departments`)).length).toBe(0);
    expect(await sqlState(as(sql, acct, (tx) => tx`select app.directory_search('{}'::jsonb)`))).toBe('42501');

    // History survives: member row (ARCHIVED, archived_at), appointment CLOSED at today.
    const [mm] = await as(sql, w.memberAdmin, (tx) => tx`select status, archived_at is not null archived from public.members where id = ${m}`);
    expect(mm).toEqual({ status: 'ARCHIVED', archived: true });
    const [aa] = await as(sql, w.memberAdmin, (tx) => tx`select status, ends_on::text ends_on from public.member_appointments where id = ${appt}`);
    expect(aa).toEqual({ status: 'CLOSED', ends_on: w.today });
    const audit = await as(sql, w.superAdmin, (tx) => tx`select metadata from public.audit_logs where action = 'member.status.change' and entity_id = ${m}`);
    expect(audit.length).toBe(1);
    expect(JSON.stringify(audit[0].metadata)).not.toContain('archivee@example.test');
  });
});
