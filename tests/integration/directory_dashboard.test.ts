// Read models: directory search/profile (AT-16 at DB level), dashboard (AT-17), org chart,
// profile completion — each through the caller's own scope.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import { addAppointment, addMember, addSkill, buildWorld, j, type World } from './fixtures';

let sql: Sql;
let w: World;
let multi: string;
let longName: string;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
  // A member with two seats in the current term: primary TEC, secondary LRN.
  multi = await addMember(sql, { first: 'หลายตำแหน่ง', facultyId: w.faculty.B, majorId: w.major.B, year: 3 });
  await addAppointment(sql, w, multi, 'TEC_SENIOR', { reportsTo: w.headA.apptId });
  await addAppointment(sql, w, multi, 'LRN_SENIOR', { isPrimary: false });
  await addSkill(sql, w, multi, 'TECH_WEB_DEV', 5);
  // A very long Thai surname (fictional), no seat.
  longName = 'ตัวอย่างชุมชนสัมพันธ์เพื่อการพัฒนาอย่างยั่งยืนและการเรียนรู้ตลอดชีวิตของนักศึกษา';
  await addMember(sql, { first: 'นภัสสรสมมติ', last: longName, facultyId: w.faculty.A, majorId: w.major.A, year: 1 });
});
afterAll(async () => {
  await sql.end();
});

const search = async (actor: Actor, p: object) =>
  (await as(sql, actor, (tx) => tx<{ r: any }[]>`select app.directory_search(${j(p)}::text::jsonb) r`))[0].r;
const dashboard = async (actor: Actor, term: string | null = null) =>
  (await as(sql, actor, (tx) => tx<{ d: any }[]>`select app.dashboard(${term}) d`))[0].d;

describe('directory search', () => {
  it('is available to every internal role and denied to alumni, pending, blocked, uninvited and anon', async () => {
    for (const actor of [w.superAdmin, w.memberAdmin, w.executive, w.headA, w.headB, w.coreA, w.advisor]) {
      expect((await search(actor, {})).total).toBeGreaterThan(0);
    }
    for (const actor of [w.alumni, w.pending, w.blocked, w.uninvited, null]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.directory_search('{}'::jsonb)`))).toBe('42501');
    }
  });

  it('lists ACTIVE members and alumni (021); the ALUMNI group holds only alumni', async () => {
    const r = await search(w.coreA, { page_size: 100 });
    const listed = r.items.map((i: any) => i.id);
    expect(listed).toContain(w.alumni.memberId);
    expect(listed).toContain(w.targetA.memberId);
    expect(r.total).toBe(listed.length);
    expect(r.items.find((i: any) => i.id === w.alumni.memberId).status).toBe('ALUMNI');

    const alumni = await search(w.coreA, { group: 'ALUMNI', page_size: 100 });
    expect(alumni.items.map((i: any) => i.id)).toContain(w.alumni.memberId);
    expect(alumni.items.every((i: any) => i.status === 'ALUMNI' || i.member_type === 'ALUMNI')).toBe(true);

    const core = await search(w.coreA, { group: 'CORE', page_size: 100 });
    expect(core.items.map((i: any) => i.id)).not.toContain(w.alumni.memberId);
  });

  it('keeps INACTIVE and RESIGNED members out of the directory', async () => {
    for (const status of ['INACTIVE', 'RESIGNED']) {
      const id = await addMember(sql, { first: 'ไม่แสดงสมมติ' });
      await sql`update public.members set status = ${status} where id = ${id}`;
    }
    const r = await search(w.coreA, { q: 'ไม่แสดงสมมติ', page_size: 100 });
    expect(r.total).toBe(0);
  });

  it('finds a long Thai name by a fragment and returns it unclipped', async () => {
    const r = await search(w.coreA, { q: 'การพัฒนาอย่างยั่งยืน' });
    expect(r.total).toBe(1);
    expect(r.items[0].last_name_th).toBe(longName);
  });

  it('combined filter: department + faculty + year', async () => {
    const r = await search(w.coreA, { department_code: 'TEC', faculty_id: w.faculty.A, year_of_study: 2, page_size: 100 });
    expect(r.items.map((i: any) => i.id).sort()).toEqual([w.coreA.memberId, w.targetA.memberId].sort());
  });

  it('skill filter with minimum proficiency', async () => {
    const r = await search(w.coreA, { skill_id: w.skill.TECH_WEB_DEV, min_proficiency: 4 });
    expect(r.items.map((i: any) => i.id)).toEqual([multi]);
  });

  it('department filter counts secondary seats (multi-appointed member is in both TEC and LRN)', async () => {
    expect((await search(w.coreA, { department_code: 'LRN' })).items.map((i: any) => i.id)).toEqual([multi]);
    expect((await search(w.coreA, { department_code: 'TEC', page_size: 100 })).items.map((i: any) => i.id)).toContain(multi);
  });

  it('search input is treated as data (LIKE wildcards and SQL fragments match nothing)', async () => {
    for (const q of ['%', '_', "' or 1=1 --", '\\', '%%%']) {
      expect((await search(w.coreA, { q })).total, q).toBe(0);
    }
  });

  it('pagination is stable and page_size is capped at 100', async () => {
    const all = await search(w.coreA, { page_size: 100 });
    const p1 = await search(w.coreA, { page: 1, page_size: 3 });
    const p2 = await search(w.coreA, { page: 2, page_size: 3 });
    expect(p1.total).toBe(all.total);
    expect([...p1.items, ...p2.items].map((i: any) => i.id)).toEqual(all.items.slice(0, 6).map((i: any) => i.id));
    expect((await search(w.coreA, { page_size: 5000 })).page_size).toBe(100);
  });

  it('cards never carry private fields (student id, PRIVATE contacts, skill evidence/notes)', async () => {
    const r = await search(w.executive, { page_size: 100 });
    const raw = JSON.stringify(r);
    for (const s of [w.secret.studentIdA, w.secret.studentIdB, w.secret.phoneA, w.secret.phoneB, 'student_id', 'evidence_url', '"note"', 'internal_note']) {
      expect(raw).not.toContain(s);
    }
  });
});

describe('AT-17 dashboard counts multi-appointed members distinctly', () => {
  // Current-term seats as of today: President; TEC: headA, coreA, targetA, multi (primary);
  // MKT: headB, blocked member, targetB; LRN: multi (secondary); advisor: 1.
  it('SUPER_ADMIN: organization scope, 8 distinct core members, department breakdown counts per department', async () => {
    const d = await dashboard(w.superAdmin);
    expect(d.scope).toBe('ORGANIZATION');
    expect(d.core_team_active).toBe(8);
    expect(d.advisors_active).toBe(1);
    expect(d.departments_active).toBe(3);
    const by = Object.fromEntries(d.by_department.map((x: any) => [x.code, [x.members, x.primary_members]]));
    expect(by).toMatchObject({ TEC: [4, 4], MKT: [3, 3], LRN: [1, 0], PAR: [0, 0], PPL: [0, 0], COO: [0, 0] });
    expect(d.recent_activity).not.toBeNull();
    expect(d.profile_completion.members).toBe(9);
  });

  it('MEMBER_ADMIN and EXECUTIVE see the same totals under their own scope label', async () => {
    const a = await dashboard(w.memberAdmin);
    const e = await dashboard(w.executive);
    expect(a.scope).toBe('ORGANIZATION');
    expect(e.scope).toBe('TERM');
    expect(a.core_team_active).toBe(8);
    expect(e.core_team_active).toBe(8);
    expect(a.recent_activity).toBeNull();
    expect(e.recent_activity).toBeNull();
  });

  it('Head A: department scope, only TEC, advisors hidden', async () => {
    const d = await dashboard(w.headA);
    expect(d.scope).toBe('DEPARTMENT');
    expect(d.core_team_active).toBe(4);
    expect(d.advisors_active).toBeNull();
    expect(d.by_department.map((x: any) => x.code)).toEqual(['TEC']);
    const b = await dashboard(w.headB);
    expect(b.core_team_active).toBe(3);
    expect(b.by_department.map((x: any) => x.code)).toEqual(['MKT']);
  });

  it('CORE_MEMBER and ADVISOR: safe aggregate only (no profile completion, no activity)', async () => {
    for (const actor of [w.coreA, w.advisor]) {
      const d = await dashboard(actor);
      expect(d.scope).toBe('AGGREGATE');
      expect(d.core_team_active).toBe(8);
      expect(d.profile_completion).toBeNull();
      expect(d.recent_activity).toBeNull();
    }
  });

  it('ALUMNI, pending, blocked, uninvited and anon are denied', async () => {
    for (const actor of [w.alumni, w.pending, w.blocked, w.uninvited, null]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.dashboard(null)`))).toBe('42501');
    }
  });
});

describe('org chart', () => {
  it('returns real seats; advisors form a separate group with no reporting line', async () => {
    const [{ c }] = await as(sql, w.coreA, (tx) => tx`select app.org_chart(null, null) c`);
    const adv = c.nodes.filter((n: any) => n.tier === 'ADVISOR');
    expect(adv.map((n: any) => n.member_id)).toEqual([w.advisor.memberId]);
    expect(adv[0].reports_to).toBeNull();
    expect(c.nodes.some((n: any) => n.reports_to === adv[0].appointment_id)).toBe(false);
    expect(c.nodes.filter((n: any) => n.member_id === multi).map((n: any) => [n.department_code, n.is_primary]).sort()).toEqual([['LRN', false], ['TEC', true]]);
    expect(c.unassigned).toBeNull(); // no members.read
    expect(c.vacancies.map((v: any) => v.position_code)).toEqual(expect.arrayContaining(['LRN_HEAD', 'PAR_HEAD', 'PPL_HEAD', 'COO_HEAD']));
    expect(c.vacancies.map((v: any) => v.position_code)).not.toContain('TEC_HEAD');
  });

  it('only members.read holders get the unassigned list', async () => {
    const [{ c }] = await as(sql, w.memberAdmin, (tx) => tx`select app.org_chart(null, null) c`);
    expect(c.unassigned.map((u: any) => u.member_id)).toEqual(expect.arrayContaining([w.superAdmin.memberId, w.memberAdmin.memberId]));
    expect(c.unassigned.map((u: any) => u.member_id)).not.toContain(w.coreA.memberId);
  });

  it('is denied to alumni, pending, blocked and uninvited users', async () => {
    for (const actor of [w.alumni, w.pending, w.blocked, w.uninvited]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.org_chart(null, null)`))).toBe('42501');
    }
  });
});

describe('profile completion', () => {
  it('is visible to self and to members.read holders in scope, not to other core members', async () => {
    const own = await as(sql, w.coreA, (tx) => tx`select app.completion_for(${w.coreA.memberId}) c`);
    expect(own[0].c.percent).toBeGreaterThan(0);
    expect((await as(sql, w.coreA, (tx) => tx`select app.completion_for(${w.targetA.memberId}) c`))[0].c).toBeNull();
    expect((await as(sql, w.headA, (tx) => tx`select app.completion_for(${w.targetA.memberId}) c`))[0].c).not.toBeNull();
    expect((await as(sql, w.headA, (tx) => tx`select app.completion_for(${w.targetB.memberId}) c`))[0].c).toBeNull();
  });
});
