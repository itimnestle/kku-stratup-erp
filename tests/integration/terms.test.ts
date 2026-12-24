// Terms: AT-09 — create/activate/close, one CURRENT term, no overlapping windows, closing
// revokes term grants and keeps history; activation race on a world with no current term.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import { addAccount, addMember, buildWorld, j, myAccess, versionOf, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

const day = (base: string, n: number) => {
  const d = new Date(base + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const createTerm = (actor: Actor | null, code: string, starts: string, ends: string) =>
  as(sql, actor, async (tx) => (await tx<{ id: string }[]>`
    select app.create_term(${j({ code, name_th: 'วาระ ' + code + ' (ทดสอบ)', name_en: 'Term ' + code, starts_on: starts, ends_on: ends })}::text::jsonb) id`)[0].id);
const termVersion = (id: string) => versionOf(sql, 'academic_terms', id);

describe('AT-09 term invariants', () => {
  let nextTerm: string;

  it('only terms.manage holders can create terms', async () => {
    for (const actor of [w.executive, w.headA, w.coreA, w.advisor, w.alumni, w.pending, w.blocked, w.uninvited, null]) {
      expect(await sqlState(createTerm(actor, 'DENIED-1', day(w.termEnd, 0), day(w.termEnd, 365)))).toBe('42501');
    }
  });

  it('the next term can be prepared as DRAFT right after the current window', async () => {
    nextTerm = await createTerm(w.memberAdmin, 'TST-NEXT', w.termEnd, day(w.termEnd, 365));
    const [t] = await as(sql, w.coreA, (tx) => tx`select status from public.academic_terms where id = ${nextTerm}`);
    expect(t.status).toBe('DRAFT');
  });

  it('overlapping term windows are rejected, whatever their status', async () => {
    expect(await sqlState(createTerm(w.memberAdmin, 'TST-OVL1', day(w.termEnd, -10), day(w.termEnd, 30)))).toBe('23P01');
    expect(await sqlState(createTerm(w.superAdmin, 'TST-OVL2', day(w.termStart, -40), day(w.termStart, -20)))).toBe('23P01'); // overlaps the CLOSED term
    expect(await sqlState(createTerm(w.memberAdmin, 'TST-BACK', day(w.termEnd, 400), day(w.termEnd, 400)))).toBe('23514');
  });

  it('a second CURRENT term is rejected (RPC: KK409; direct write: unique index)', async () => {
    expect(await sqlState(as(sql, w.memberAdmin, async (tx) => tx`select app.activate_term(${nextTerm}, ${await termVersion(nextTerm)}::bigint)`))).toBe('KK409');
    expect(await sqlState(sql`update public.academic_terms set status = 'CURRENT' where id = ${nextTerm}`)).toBe('23505');
  });

  it('dates of a non-DRAFT term cannot be edited', async () => {
    expect(await sqlState(as(sql, w.memberAdmin, async (tx) =>
      tx`select app.update_term(${w.termId}, ${await termVersion(w.termId)}::bigint, ${j({ ends_on: day(w.termEnd, 10) })}::text::jsonb)`))).toBe('KK422');
  });

  it('closing is denied to non-managers, needs a reason and the current version', async () => {
    const v = await termVersion(w.termId);
    for (const actor of [w.executive, w.headA, w.coreA]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.close_term(${w.termId}, ${v}::bigint, 'ปิดวาระ')`))).toBe('42501');
    }
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.close_term(${w.termId}, ${v}::bigint, '')`))).toBe('KK400');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.close_term(${w.termId}, ${Number(v) + 1}::bigint, 'ปิดวาระ')`))).toBe('KK409');
  });

  it('closing the term revokes term grants, closes/cancels seats and keeps every history row', async () => {
    // A PLANNED seat that should be cancelled by the close.
    const planned = await addMember(sql);
    await as(sql, w.memberAdmin, (tx) => tx`select app.create_appointment(${j({
      member_id: planned, term_id: w.termId, position_id: w.pos.PAR_ASSOC, starts_on: day(w.today, 5), ends_on: w.termEnd,
    })}::text::jsonb)`);

    const before = await as(sql, w.superAdmin, (tx) => tx`
      select (select count(*)::int from public.members) members,
             (select count(*)::int from public.member_appointments where term_id = ${w.termId}) appts,
             (select count(*)::int from public.user_role_grants where term_id = ${w.termId} and revoked_at is null) live_grants`);
    expect(before[0].live_grants).toBeGreaterThan(0);
    expect((await myAccess(sql, w.headA)).grants.length).toBe(2);

    const v = await termVersion(w.termId);
    const [{ r }] = await as(sql, w.memberAdmin, (tx) => tx`select app.close_term(${w.termId}, ${v}::bigint, 'ครบวาระ (ทดสอบ)') r`);
    expect(r.appointments_cancelled).toBe(1);
    expect(r.appointments_closed).toBe(8);
    expect(r.grants_revoked).toBe(before[0].live_grants);

    const after = await as(sql, w.superAdmin, (tx) => tx`
      select (select count(*)::int from public.members) members,
             (select count(*)::int from public.member_appointments where term_id = ${w.termId}) appts,
             (select count(*)::int from public.user_role_grants where term_id = ${w.termId} and revoked_at is null) live_grants,
             (select count(*)::int from public.member_appointments where term_id = ${w.termId} and status in ('ACTIVE', 'PLANNED')) open_seats,
             (select status from public.academic_terms where id = ${w.termId}) term_status`);
    expect(after[0]).toEqual({ members: before[0].members, appts: before[0].appts, live_grants: 0, open_seats: 0, term_status: 'CLOSED' });
  });

  it('old operational access is disabled immediately; organization grants are untouched', async () => {
    for (const actor of [w.executive, w.headA, w.headB, w.coreA, w.advisor]) {
      expect((await myAccess(sql, actor)).grants, actor.email).toEqual([]);
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.directory_search('{}'::jsonb)`))).toBe('42501');
    }
    expect((await as(sql, w.headA, (tx) => tx`select 1 from public.members where id = ${w.targetA.memberId}`)).length).toBe(0);
    expect((await myAccess(sql, w.superAdmin)).grants.map((g) => g.role)).toEqual(['SUPER_ADMIN']);
    expect((await myAccess(sql, w.memberAdmin)).grants.map((g) => g.role)).toEqual(['MEMBER_ADMIN']);
    expect((await myAccess(sql, w.alumni)).grants.map((g) => g.role)).toEqual(['ALUMNI']);
  });

  it('history stays readable: the closed term appears in the dashboard and org chart as historical', async () => {
    const [{ d }] = await as(sql, w.superAdmin, (tx) => tx`select app.dashboard(${w.termId}) d`);
    expect(d.is_historical).toBe(true);
    expect(d.core_team_active).toBe(7);
    const [{ c }] = await as(sql, w.superAdmin, (tx) => tx`select app.org_chart(${w.termId}, ${w.today}::date) c`);
    expect(c.nodes.length).toBe(8);
    expect(c.nodes.every((n: any) => n.status === 'CLOSED')).toBe(true);
  });

  it('no new seats in a closed term, no second close, no reactivation', async () => {
    const m = await addMember(sql);
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.create_appointment(${j({
      member_id: m, term_id: w.termId, position_id: w.pos.PAR_ASSOC, starts_on: w.today, ends_on: w.termEnd, activate: true,
    })}::text::jsonb)`))).toBe('KK422');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.create_appointment(${j({
      member_id: m, term_id: w.termId, position_id: w.pos.PAR_ASSOC, starts_on: w.today, ends_on: w.termEnd,
    })}::text::jsonb)`))).toBe('KK422');
    expect(await sqlState(as(sql, w.memberAdmin, async (tx) => tx`select app.close_term(${w.termId}, ${await termVersion(w.termId)}::bigint, 'ปิดซ้ำ')`))).toBe('KK422');
    expect(await sqlState(as(sql, w.memberAdmin, async (tx) => tx`select app.activate_term(${w.termId}, ${await termVersion(w.termId)}::bigint)`))).toBe('KK422');
  });

  it('a future DRAFT term cannot become CURRENT before its window starts', async () => {
    expect(await sqlState(as(sql, w.memberAdmin, async (tx) => tx`select app.activate_term(${nextTerm}, ${await termVersion(nextTerm)}::bigint)`))).toBe('KK422');
  });

  it('a DRAFT term without history may be withdrawn; one with history may not', async () => {
    const empty = await createTerm(w.memberAdmin, 'TST-EMPTY', day(w.termEnd, 800), day(w.termEnd, 900));
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.delete_draft_term(${empty})`))).toBe('42501');
    await as(sql, w.memberAdmin, (tx) => tx`select app.delete_draft_term(${empty})`);
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.delete_draft_term(${w.termId})`))).toBe('KK409');
  });
});

describe('term activation without an existing CURRENT term', () => {
  let db: Sql;
  let admin: Actor;
  let today: string;
  beforeAll(async () => {
    db = await freshDb();
    [{ today }] = await db<{ today: string }[]>`select app.today()::text today`;
    // Minimal bootstrap: one SUPER_ADMIN (organization grant needs no term).
    const [m] = await db<{ id: string }[]>`insert into public.members (first_name_th, last_name_th, member_type) values ('ผู้ดูแล', 'ทดสอบเริ่มต้น', 'OTHER') returning id`;
    await db`insert into public.member_profiles (member_id) values (${m.id})`;
    admin = await addAccount(db, 'bootstrap.admin@club.test', m.id);
    await db`insert into public.user_role_grants (user_id, role_id, scope_type, reason)
             select ${admin.id}, id, 'ORGANIZATION', 'ผู้ดูแลเริ่มต้น (ทดสอบ)' from public.roles where code = 'SUPER_ADMIN'`;
  });
  afterAll(async () => {
    await db.end();
  });

  it('the dashboard reports no term rather than failing', async () => {
    const [{ d }] = await as(db, admin, (tx) => tx`select app.dashboard(null) d`);
    expect(d).toEqual({ term: null, scope: null });
  });

  it('race: two sessions activating the same DRAFT term — exactly one commits', async () => {
    const [{ id }] = await as(db, admin, (tx) => tx`select app.create_term(${j({
      code: 'TST-RACE', name_th: 'วาระทดสอบชิงกัน', name_en: 'Race term', starts_on: day(today, -10), ends_on: day(today, 300),
    })}::text::jsonb) id`);
    const attempt = () =>
      as(db, admin, async (tx) => {
        await tx`select app.activate_term(${id}, 1)`;
        await tx`select pg_sleep(0.4)`;
      });
    const res = await Promise.allSettled([attempt(), attempt()]);
    expect(res.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect(['KK409', 'KK422']).toContain((res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason.code);
    const cur = await as(db, admin, (tx) => tx`select id from public.academic_terms where status = 'CURRENT'`);
    expect(cur).toEqual([{ id }]);
  });
});
