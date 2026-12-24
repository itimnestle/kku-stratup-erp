// Regressions for fixes made while wiring the UI (017 member scope, 018 behaviour fixes).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState } from '../helpers/db';
import { addAppointment, addGrant, addMember, addSkill, buildWorld, j, versionOf, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

describe('department-head scope follows open appointments only (017)', () => {
  it('a member whose only TEC seat is CLOSED is outside the TEC head scope', async () => {
    const m = await addMember(sql);
    const a = await addAppointment(sql, w, m, 'TEC_ASSOC');
    await sql`update public.member_appointments set status = 'CLOSED', ends_on = ${w.today}::date where id = ${a}`;
    await addSkill(sql, w, m, Object.keys(w.skill)[0]);
    const [s] = await as(sql, w.headA, (tx) => tx`
      select app.member_in_scope('skills.verify', ${m}::uuid) verify, app.member_in_scope('members.read', ${m}::uuid) read_,
             (select count(*)::int from public.members where id = ${m}) visible`);
    expect(s).toEqual({ verify: false, read_: false, visible: 0 });
    const [{ updated_at: updatedAt }] = await sql`select updated_at from public.member_skills where member_id = ${m}`;
    expect(await sqlState(as(sql, w.headA, (tx) =>
      tx`select app.verify_member_skill(${m}, ${w.skill[Object.keys(w.skill)[0]]}, ${updatedAt}, true)`))).toBe('42501');
  });

  it('a member with an ACTIVE TEC seat is inside the TEC head scope', async () => {
    const m = await addMember(sql);
    await addAppointment(sql, w, m, 'TEC_ASSOC', { isPrimary: true });
    const [s] = await as(sql, w.headA, (tx) => tx`select app.member_in_scope('skills.verify', ${m}::uuid) v`);
    expect(s.v).toBe(true);
  });
});

describe('018 · E1 master-data edits keep omitted descriptions', () => {
  it('saving a department without description keys keeps the stored text', async () => {
    const id = w.dept.TEC;
    await sql`update public.departments set description_th = 'คำอธิบายเดิม (ทดสอบ)' where id = ${id}`;
    const [d0] = await sql`select name_th, name_en from public.departments where id = ${id}`;
    await as(sql, w.superAdmin, (tx) => tx`select app.save_department(${j({ id, name_th: d0.name_th, name_en: d0.name_en })}::text::jsonb)`);
    const [d1] = await sql`select description_th from public.departments where id = ${id}`;
    expect(d1.description_th).toBe('คำอธิบายเดิม (ทดสอบ)');
    await as(sql, w.superAdmin, (tx) =>
      tx`select app.save_department(${j({ id, name_th: d0.name_th, name_en: d0.name_en, description_th: null })}::text::jsonb)`);
    const [d2] = await sql`select description_th from public.departments where id = ${id}`;
    expect(d2.description_th).toBeNull();
  });
});

describe('018 · E2 superseded invitations are audited', () => {
  it('a second invitation revokes the first and writes an audit entry for it', async () => {
    const m = await addMember(sql);
    const invite = () => as(sql, w.memberAdmin, async (tx) =>
      (await tx<{ r: { id: string } }[]>`select app.create_invitation(${m}, 'invite.twice@club.test') r`)[0].r);
    const first = await invite();
    const second = await invite();
    const [row] = await sql`select status from public.invitations where id = ${first.id}`;
    expect(row.status).toBe('REVOKED');
    const logs = await sql`select action, metadata from public.audit_logs where entity_id = ${first.id} order by event_at`;
    expect(logs.map((l) => l.action)).toEqual(['invitation.create', 'invitation.revoke']);
    expect(logs[1].metadata.superseded).toBe(true);
    const [live] = await sql`select status from public.invitations where id = ${second.id}`;
    expect(live.status).toBe('PENDING');
  });
});

describe('018 · E3 revoking twice says "already revoked"', () => {
  it('the second revoke with the old version is KK409 "ถูกเพิกถอนแล้ว", not a stale-version error', async () => {
    const g = await addGrant(sql, w, w.coreA.id, 'MEMBER_ADMIN');
    const v = await versionOf(sql, 'user_role_grants', g);
    await as(sql, w.superAdmin, (tx) => tx`select app.revoke_role(${g}, ${v}::bigint, 'ทดสอบเพิกถอน')`);
    const err = await as(sql, w.superAdmin, (tx) => tx`select app.revoke_role(${g}, ${v}::bigint, 'ทดสอบซ้ำ')`).catch((e) => e);
    expect(err.code).toBe('KK409');
    expect(err.message).toContain('ถูกเพิกถอนแล้ว');
  });
});
