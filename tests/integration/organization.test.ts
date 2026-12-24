// Organization: AT-07 (capacity + races), AT-08 (transfer), AT-10 (reporting lines),
// appointment lifecycle (activate / end / cancel) and the grants tied to appointments.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import {
  addAccount, addAppointment, addContact, addGrant, addMember, buildWorld, j, myAccess, uniq, versionOf, type Person, type World,
} from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

interface ApptInput {
  member_id: string;
  position: string;
  starts_on?: string;
  ends_on?: string;
  activate?: boolean;
  is_primary?: boolean;
  reports_to_appointment_id?: string;
  term_id?: string;
}
const payload = (p: ApptInput) => ({
  member_id: p.member_id,
  term_id: p.term_id ?? w.termId,
  position_id: w.pos[p.position],
  starts_on: p.starts_on ?? w.termStart,
  ends_on: p.ends_on ?? w.termEnd,
  activate: p.activate ?? true,
  is_primary: p.is_primary ?? true,
  reports_to_appointment_id: p.reports_to_appointment_id ?? null,
});
const createAppt = (actor: Actor | null, p: ApptInput) =>
  as(sql, actor, async (tx) => (await tx<{ id: string }[]>`select app.create_appointment(${j(payload(p))}::text::jsonb) id`)[0].id);

const plusDays = (n: number) => {
  const d = new Date(w.today + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Grants bound to an appointment, read by SUPER_ADMIN (roles.read). */
const grantsOf = (apptId: string) =>
  as(sql, w.superAdmin, (tx) => tx<{ role: string; revoked: boolean }[]>`
    select r.code role, g.revoked_at is not null revoked from public.user_role_grants g join public.roles r on r.id = g.role_id
    where g.appointment_id = ${apptId} order by r.code`);

/** A linked, ACTIVE member with no appointment yet. */
async function linkedMember(label: string): Promise<Person> {
  const m = await addMember(sql, { facultyId: w.faculty.A, majorId: w.major.A, year: 1 });
  return addAccount(sql, `${uniq(label)}@club.test`, m);
}

describe('AT-07 singleton capacity and primary overlap', () => {
  it('a second President or a second Head of TEC in the same period is rejected (KK409)', async () => {
    const m1 = await addMember(sql);
    const m2 = await addMember(sql);
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: m1, position: 'EXE_PRESIDENT' }))).toBe('KK409');
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: m2, position: 'TEC_HEAD', starts_on: plusDays(10), ends_on: plusDays(20) }))).toBe('KK409');
    // A PLANNED seat counts against capacity too (future scheduling matters).
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: m2, position: 'TEC_HEAD', activate: false }))).toBe('KK409');
  });

  it('back-to-back singleton periods are allowed; an overlapping third is not', async () => {
    const [m1, m2, m3] = [await addMember(sql), await addMember(sql), await addMember(sql)];
    await createAppt(w.memberAdmin, { member_id: m1, position: 'COO_HEAD', ends_on: plusDays(10) });
    await createAppt(w.memberAdmin, { member_id: m2, position: 'COO_HEAD', starts_on: plusDays(10), activate: false });
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: m3, position: 'COO_HEAD', starts_on: plusDays(5), ends_on: plusDays(15) }))).toBe('KK409');
  });

  it('a second overlapping PRIMARY seat for the same member is rejected; a secondary seat is allowed', async () => {
    const t = w.targetA.memberId;
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: t, position: 'TEC_SENIOR' }))).toBe('23P01');
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: t, position: 'LRN_SENIOR', is_primary: false }))).toBe('OK');
    // Same member + same position overlapping, even as secondary: rejected.
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: t, position: 'TEC_ASSOC', is_primary: false, starts_on: plusDays(1) }))).toBe('23P01');
  });

  it('a secondary seat never grants a role automatically; an activated primary seat grants only the CORE baseline', async () => {
    const sec = await createAppt(w.memberAdmin, { member_id: w.coreA.memberId!, position: 'LRN_ASSOC', is_primary: false });
    expect(await grantsOf(sec)).toEqual([]);

    const p = await linkedMember('fresh');
    expect((await myAccess(sql, p)).grants).toEqual([]);
    // Even a HEAD seat only yields CORE_MEMBER; DEPARTMENT_HEAD needs an explicit grant.
    const head = await createAppt(w.memberAdmin, { member_id: p.memberId!, position: 'PAR_HEAD' });
    expect(await grantsOf(head)).toEqual([{ role: 'CORE_MEMBER', revoked: false }]);
    expect((await myAccess(sql, p)).grants.map((g) => g.role)).toEqual(['CORE_MEMBER']);
  });

  it('a PLANNED seat grants nothing until it is activated', async () => {
    const p = await linkedMember('planned');
    const a = await createAppt(w.memberAdmin, { member_id: p.memberId!, position: 'PPL_ASSOC', activate: false });
    expect((await myAccess(sql, p)).grants).toEqual([]);
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.activate_appointment(${a}, 1)`))).toBe('42501');
    const v = await versionOf(sql, 'member_appointments', a);
    await as(sql, w.memberAdmin, (tx) => tx`select app.activate_appointment(${a}, ${v}::bigint)`);
    expect((await myAccess(sql, p)).grants.map((g) => g.role)).toEqual(['CORE_MEMBER']);
  });

  it('only appointments.manage holders may create seats (Executive yes; Head, core, advisor, alumni, blocked no)', async () => {
    const m = await addMember(sql);
    expect(await sqlState(createAppt(w.executive, { member_id: m, position: 'PPL_SENIOR', activate: false }))).toBe('OK');
    for (const actor of [w.headA, w.coreA, w.advisor, w.alumni, w.blocked, w.pending, w.uninvited, null]) {
      expect(await sqlState(createAppt(actor, { member_id: m, position: 'PPL_DEPUTY' }))).toBe('42501');
    }
  });

  it('a seat outside the term window, or for a non-ACTIVE member, is rejected', async () => {
    const m = await addMember(sql);
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: m, position: 'PPL_ASSOC', ends_on: plusDays(400) }))).toBe('KK422');
    expect(await sqlState(createAppt(w.memberAdmin, { member_id: w.alumni.memberId!, position: 'PPL_ASSOC' }))).toBe('KK422');
  });

  it('race: two sessions creating the same singleton seat — exactly one commits', async () => {
    const [m1, m2] = [await addMember(sql), await addMember(sql)];
    const attempt = (actor: Actor, m: string) =>
      as(sql, actor, async (tx) => {
        await tx`select app.create_appointment(${j(payload({ member_id: m, position: 'LRN_HEAD' }))}::text::jsonb)`;
        await tx`select pg_sleep(0.4)`; // hold the transaction open so the two overlap
      });
    const res = await Promise.allSettled([attempt(w.memberAdmin, m1), attempt(w.superAdmin, m2)]);
    expect(res.filter((r) => r.status === 'fulfilled').length).toBe(1);
    const rejected = res.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(rejected.map((r) => r.reason.code)).toEqual(['KK409']);
    const [{ n }] = await as(sql, w.superAdmin, (tx) => tx`
      select count(*)::int n from public.member_appointments where term_id = ${w.termId} and position_id = ${w.pos.LRN_HEAD} and status <> 'CANCELLED'`);
    expect(n).toBe(1);
  });

  it('race: two sessions creating two primary seats for the same member — exactly one commits', async () => {
    const m = await addMember(sql);
    const attempt = (actor: Actor, position: string) =>
      as(sql, actor, async (tx) => {
        await tx`select app.create_appointment(${j(payload({ member_id: m, position }))}::text::jsonb)`;
        await tx`select pg_sleep(0.4)`;
      });
    const res = await Promise.allSettled([attempt(w.memberAdmin, 'PAR_ASSOC'), attempt(w.superAdmin, 'COO_ASSOC')]);
    expect(res.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect((res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason.code).toBe('23P01');
  });
});

describe('AT-08 transfer to another department', () => {
  let mover: Person;
  let oldAppt: string;
  let newAppt: string;
  const sa = (q: (tx: any) => Promise<any[]>) => as(sql, w.superAdmin, q);
  const deptCount = async (code: string) => {
    const [{ d }] = await sa((tx) => tx`select app.dashboard(null) d`);
    return d.by_department.find((x: any) => x.code === code).members as number;
  };

  beforeAll(async () => {
    const m = await addMember(sql, { facultyId: w.faculty.A, majorId: w.major.A, year: 2 });
    oldAppt = await addAppointment(sql, w, m, 'TEC_ASSOC', { reportsTo: w.headA.apptId });
    await addContact(sql, m, 'LINE', 'fictional_mover_line', 'DEPARTMENT');
    mover = { ...(await addAccount(sql, `${uniq('mover')}@club.test`, m)), apptId: oldAppt };
    await addGrant(sql, w, mover.id, 'CORE_MEMBER', { apptId: oldAppt });
  });

  it('is denied to a Head, rejects a stale version and an effective date outside the seat', async () => {
    const v = await versionOf(sql, 'member_appointments', oldAppt);
    const p = { position_id: w.pos.MKT_ASSOC, effective_on: w.today, reason: 'ย้ายฝ่าย (ทดสอบ)' };
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.transfer_appointment(${oldAppt}, ${v}::bigint, ${j(p)}::text::jsonb)`))).toBe('42501');
    expect(await sqlState(as(sql, w.headB, (tx) => tx`select app.transfer_appointment(${oldAppt}, ${v}::bigint, ${j(p)}::text::jsonb)`))).toBe('42501');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.transfer_appointment(${oldAppt}, ${Number(v) + 7}::bigint, ${j(p)}::text::jsonb)`))).toBe('KK409');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.transfer_appointment(${oldAppt}, ${v}::bigint, ${j({ ...p, effective_on: w.termStart })}::text::jsonb)`))).toBe('KK422');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.transfer_appointment(${oldAppt}, ${v}::bigint, ${j({ ...p, position_id: w.pos.TEC_ASSOC })}::text::jsonb)`))).toBe('KK422');
  });

  it('closes the old seat at the effective date, opens a new ACTIVE seat and swaps the tied grant', async () => {
    // Before: dept-A colleague sees the DEPARTMENT contact, Head B cannot see the member.
    expect((await as(sql, w.coreA, (tx) => tx`select value from public.member_contacts where member_id = ${mover.memberId}`)).map((r) => r.value)).toEqual(['fictional_mover_line']);
    expect((await as(sql, w.headB, (tx) => tx`select 1 from public.members where id = ${mover.memberId}`)).length).toBe(0);
    const tecBefore = await deptCount('TEC');
    const mktBefore = await deptCount('MKT');

    const v = await versionOf(sql, 'member_appointments', oldAppt);
    const [{ r }] = await as(sql, w.memberAdmin, (tx) => tx`
      select app.transfer_appointment(${oldAppt}, ${v}::bigint, ${j({ position_id: w.pos.MKT_ASSOC, effective_on: w.today, reason: 'ย้ายฝ่าย (ทดสอบ)', reports_to_appointment_id: w.headB.apptId })}::text::jsonb) r`);
    expect(r.old_id).toBe(oldAppt);
    expect(r.grants_revoked).toBe(1);
    newAppt = r.new_id;

    const seats = await sa((tx) => tx`
      select a.id, p.code, a.status, a.starts_on::text s, a.ends_on::text e from public.member_appointments a
      join public.positions p on p.id = a.position_id where a.member_id = ${mover.memberId} order by a.starts_on`);
    expect(seats).toEqual([
      { id: oldAppt, code: 'TEC_ASSOC', status: 'CLOSED', s: w.termStart, e: w.today },
      { id: newAppt, code: 'MKT_ASSOC', status: 'ACTIVE', s: w.today, e: w.termEnd },
    ]);

    expect(await grantsOf(oldAppt)).toEqual([{ role: 'CORE_MEMBER', revoked: true }]);
    expect(await grantsOf(newAppt)).toEqual([{ role: 'CORE_MEMBER', revoked: false }]);
    expect((await myAccess(sql, mover)).grants.map((g) => g.role)).toEqual(['CORE_MEMBER']);

    // Scope follows the new department.
    expect((await as(sql, w.coreA, (tx) => tx`select value from public.member_contacts where member_id = ${mover.memberId}`)).length).toBe(0);
    expect((await as(sql, w.headB, (tx) => tx`select 1 from public.members where id = ${mover.memberId}`)).length).toBe(1);
    expect((await as(sql, w.headB, (tx) => tx`select value from public.member_contacts where member_id = ${mover.memberId}`)).map((r) => r.value)).toEqual(['fictional_mover_line']);

    // Org chart and dashboard agree on "today".
    const [{ c }] = await as(sql, w.coreA, (tx) => tx`select app.org_chart(null, null) c`);
    const nodes = c.nodes.filter((n: any) => n.member_id === mover.memberId);
    expect(nodes.map((n: any) => [n.appointment_id, n.department_code])).toEqual([[newAppt, 'MKT']]);
    expect(await deptCount('TEC')).toBe(tecBefore - 1);
    expect(await deptCount('MKT')).toBe(mktBefore + 1);
  });

  it('transferring a Head revokes the DEPARTMENT_HEAD grant tied to the old seat', async () => {
    const p = await linkedMember('lrnhead');
    const a = await addAppointment(sql, w, p.memberId!, 'PPL_HEAD', { reportsTo: w.executive.apptId });
    await addGrant(sql, w, p.id, 'DEPARTMENT_HEAD', { deptId: w.dept.PPL, apptId: a });
    await addGrant(sql, w, p.id, 'CORE_MEMBER', { apptId: a });
    expect((await myAccess(sql, p)).grants.map((g) => g.role)).toEqual(['CORE_MEMBER', 'DEPARTMENT_HEAD']);

    await as(sql, w.memberAdmin, async (tx) => tx`
      select app.transfer_appointment(${a}, ${await versionOf(sql, 'member_appointments', a)}::bigint, ${j({ position_id: w.pos.PPL_SENIOR, effective_on: w.today, reason: 'ลดบทบาท (ทดสอบ)' })}::text::jsonb)`);
    expect(await grantsOf(a)).toEqual([{ role: 'CORE_MEMBER', revoked: true }, { role: 'DEPARTMENT_HEAD', revoked: true }]);
    const after = await myAccess(sql, p);
    expect(after.grants.map((g) => g.role)).toEqual(['CORE_MEMBER']);
    expect(after.permissions).not.toContain('skills.verify');
  });
});

describe('appointment end / cancel', () => {
  it('end_appointment closes the seat on the given date and revokes tied grants', async () => {
    const p = await linkedMember('ender');
    const a = await createAppt(w.memberAdmin, { member_id: p.memberId!, position: 'COO_SENIOR' });
    expect((await myAccess(sql, p)).grants.length).toBe(1);
    const v = await versionOf(sql, 'member_appointments', a);
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.end_appointment(${a}, ${v}::bigint, ${w.today}::date, 'จบ')`))).toBe('42501');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.end_appointment(${a}, ${v}::bigint, ${w.termStart}::date, 'จบ')`))).toBe('KK422');
    const [{ r }] = await as(sql, w.memberAdmin, (tx) => tx`select app.end_appointment(${a}, ${v}::bigint, ${w.today}::date, 'ลาออกจากตำแหน่ง (ทดสอบ)') r`);
    expect(r.grants_revoked).toBe(1);
    expect((await myAccess(sql, p)).grants).toEqual([]);
    const [row] = await as(sql, w.memberAdmin, (tx) => tx`select status, ends_on::text e from public.member_appointments where id = ${a}`);
    expect(row).toEqual({ status: 'CLOSED', e: w.today });
  });

  it('cancel_appointment keeps the record as CANCELLED, detaches subordinates and revokes tied grants', async () => {
    const p = await linkedMember('canceller');
    const boss = await createAppt(w.memberAdmin, { member_id: p.memberId!, position: 'COO_DEPUTY' });
    const sub = await createAppt(w.memberAdmin, { member_id: await addMember(sql), position: 'COO_ASSOC', reports_to_appointment_id: boss });
    const [{ r }] = await as(sql, w.memberAdmin, async (tx) =>
      tx`select app.cancel_appointment(${boss}, ${await versionOf(sql, 'member_appointments', boss)}::bigint, 'แต่งตั้งผิดคน (ทดสอบ)') r`);
    expect(r).toEqual({ grants_revoked: 1, reports_detached: 1 });
    const rows = await as(sql, w.memberAdmin, (tx) => tx`select id, status, reports_to_appointment_id from public.member_appointments where id in (${boss}, ${sub}) order by status`);
    expect(rows).toEqual([
      { id: sub, status: 'ACTIVE', reports_to_appointment_id: null },
      { id: boss, status: 'CANCELLED', reports_to_appointment_id: null },
    ]);
    expect((await myAccess(sql, p)).grants).toEqual([]);
  });
});

describe('AT-10 reporting lines', () => {
  const setReports = (actor: Actor, appt: string, to: string | null) =>
    as(sql, actor, async (tx) => tx`select app.set_reports_to(${appt}, ${await versionOf(sql, 'member_appointments', appt)}::bigint, ${to})`);

  it('self-reporting is rejected', async () => {
    expect(await sqlState(setReports(w.memberAdmin, w.targetA.apptId, w.targetA.apptId))).toBe('KK422');
  });

  it('reporting to another seat of the same member is rejected', async () => {
    const sec = await createAppt(w.memberAdmin, { member_id: w.targetB.memberId, position: 'PAR_SENIOR', is_primary: false });
    expect(await sqlState(setReports(w.memberAdmin, sec, w.targetB.apptId))).toBe('KK422');
  });

  it('a cycle is rejected (President -> Associate while Associate -> Head -> President)', async () => {
    expect(await sqlState(setReports(w.memberAdmin, w.executive.apptId!, w.coreA.apptId!))).toBe('KK422');
  });

  it('a cross-term supervisor is rejected', async () => {
    const [{ id }] = await sql<{ id: string }[]>`select id from public.member_appointments where term_id = ${w.prevTermId} limit 1`;
    expect(['KK422', '23503']).toContain(await sqlState(setReports(w.memberAdmin, w.targetA.apptId, id)));
  });

  it('an advisor cannot be an operational supervisor', async () => {
    expect(await sqlState(setReports(w.memberAdmin, w.targetA.apptId, w.advisor.apptId!))).toBe('KK422');
  });

  it('the same rules hold for a direct database write (owner connection bypasses the RPC)', async () => {
    expect(await sqlState(sql`update public.member_appointments set reports_to_appointment_id = ${w.coreA.apptId!} where id = ${w.executive.apptId!}`)).toBe('KK422');
    expect(await sqlState(sql`update public.member_appointments set reports_to_appointment_id = id where id = ${w.targetA.apptId}`)).toMatch(/^(KK422|23514)$/);
    const [{ id }] = await sql<{ id: string }[]>`select id from public.member_appointments where term_id = ${w.prevTermId} limit 1`;
    expect(['KK422', '23503']).toContain(await sqlState(sql`update public.member_appointments set reports_to_appointment_id = ${id} where id = ${w.targetA.apptId}`));
  });

  it('race: two sessions that together would form a cycle — only one commits', async () => {
    const [x, y] = [await addMember(sql), await addMember(sql)];
    const ax = await createAppt(w.memberAdmin, { member_id: x, position: 'MKT_SENIOR' });
    const ay = await createAppt(w.memberAdmin, { member_id: y, position: 'MKT_DEPUTY' });
    const link = (actor: Actor, from: string, to: string) =>
      as(sql, actor, async (tx) => {
        await tx`select app.set_reports_to(${from}, 1, ${to})`;
        await tx`select pg_sleep(0.4)`;
      });
    const res = await Promise.allSettled([link(w.memberAdmin, ax, ay), link(w.superAdmin, ay, ax)]);
    expect(res.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect(['KK422', 'KK409']).toContain((res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason.code);
  });

  it('Head A cannot change reporting lines', async () => {
    expect(await sqlState(setReports(w.headA, w.targetA.apptId, null))).toBe('42501');
  });
});
