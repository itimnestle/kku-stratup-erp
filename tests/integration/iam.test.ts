// Identity and access: AT-05 (invitations), AT-06 (uninvited / blocked), AT-21 (grants),
// AT-22 (last SUPER_ADMIN), account status and linking.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, authUser, freshDb, sqlState, type Actor } from '../helpers/db';
import {
  addAccount, addAppointment, addGrant, addMember, buildWorld, j, myAccess, uniq, versionOf, type Person, type World,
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

const invite = (actor: Actor | null, member: string, email: string) =>
  as(sql, actor, async (tx) => (await tx<{ r: { id: string; token: string } }[]>`select app.create_invitation(${member}, ${email}) r`)[0].r);
const accept = (actor: Actor, token: string) =>
  as(sql, actor, async (tx) => (await tx<{ r: { member_id: string; status: string } }[]>`select app.accept_invitation(${token}) r`)[0].r);
const ensure = (actor: Actor) =>
  as(sql, actor, async (tx) => (await tx<{ r: { status: string; reason?: string } }[]>`select app.ensure_user_account() r`)[0].r);
const grantRole = (actor: Actor | null, p: object) =>
  as(sql, actor, async (tx) => (await tx<{ id: string }[]>`select app.grant_role(${j(p)}::text::jsonb) id`)[0].id);
const revokeRole = (actor: Actor | null, grant: string, version: string | number, reason = 'เพิกถอนเพื่อทดสอบ') =>
  as(sql, actor, (tx) => tx`select app.revoke_role(${grant}, ${version}::bigint, ${reason})`);
const roles = async (actor: Actor) => (await myAccess(sql, actor)).grants.map((g) => g.role).sort();

/** A member with an ACTIVE primary TEC seat and no account yet. */
async function invitableMember(): Promise<string> {
  const m = await addMember(sql, { facultyId: w.faculty.A, majorId: w.major.A, year: 1 });
  await addAppointment(sql, w, m, 'TEC_ASSOC', { reportsTo: w.headA.apptId });
  return m;
}

describe('AT-05 invitation acceptance', () => {
  let member: string;
  let token: string;
  let invitee: Actor;

  beforeAll(async () => {
    member = await invitableMember();
    invitee = await authUser(sql, 'invitee.one@club.test');
  });

  it('only invitations.manage holders can invite', async () => {
    for (const actor of [w.executive, w.headA, w.coreA, w.advisor, w.alumni, w.pending, w.blocked, w.uninvited, null]) {
      expect(await sqlState(invite(actor, member, 'invitee.one@club.test'))).toBe('42501');
    }
    const r = await invite(w.memberAdmin, member, '  Invitee.One@Club.test ');
    expect(r.token).toMatch(/^[0-9a-f]{64}$/);
    token = r.token;
  });

  it('the raw token is never stored; only its SHA-256', async () => {
    const [row] = await sql`select token_hash from public.invitations where member_id = ${member} and status = 'PENDING'`;
    expect(row.token_hash).not.toBe(token);
    const [{ h }] = await sql`select encode(sha256(convert_to(${token}, 'UTF8')), 'hex') h`;
    expect(row.token_hash).toBe(h);
    const audits = await as(sql, w.superAdmin, (tx) => tx`select metadata::text m from public.audit_logs where action like 'invitation.%'`);
    expect(audits.every((a) => !a.m.includes(token))).toBe(true);
  });

  it('ensure_user_account: the invited verified email gets a PENDING account, unverified / uninvited get none', async () => {
    expect(await ensure({ ...invitee, verified: false })).toEqual({ status: 'DENIED', reason: 'EMAIL_NOT_VERIFIED' });
    expect(await ensure(w.uninvited)).toEqual({ status: 'DENIED', reason: 'NOT_INVITED' });
    expect(await ensure(invitee)).toEqual({ status: 'PENDING', linked: false });
    const a = await myAccess(sql, invitee);
    expect(a.active).toBe(false);
    expect(a.grants).toEqual([]);
  });

  it('an unverified email cannot accept', async () => {
    expect(await sqlState(accept({ ...invitee, verified: false }, token))).toBe('42501');
  });

  it('a different verified email cannot accept, and nothing is linked', async () => {
    const wrong = await authUser(sql, 'someone.else@club.test');
    expect(await sqlState(accept(wrong, token))).toBe('42501');
    const linked = await as(sql, w.superAdmin, (tx) => tx`select user_id from public.user_accounts where member_id = ${member}`);
    expect(linked).toEqual([]);
    expect((await myAccess(sql, wrong)).account).toBeNull();
  });

  it('a malformed or unknown token is a safe 404', async () => {
    expect(await sqlState(accept(invitee, 'not-a-token'))).toBe('KK404');
    expect(await sqlState(accept(invitee, 'f'.repeat(64)))).toBe('KK404');
  });

  it('the invited verified user accepts once; the account is linked with the CORE baseline only', async () => {
    const r = await accept(invitee, token);
    expect(r).toEqual({ member_id: member, status: 'ACTIVE' });
    const a = await myAccess(sql, invitee);
    expect(a.active).toBe(true);
    expect(a.account?.member_id).toBe(member);
    expect(a.grants.map((g) => g.role)).toEqual(['CORE_MEMBER']);
    const [inv] = await as(sql, w.memberAdmin, (tx) => tx`select status, accepted_by from public.invitations where member_id = ${member}`);
    expect(inv).toEqual({ status: 'ACCEPTED', accepted_by: invitee.id });
  });

  it('a reused token is rejected for the same and for another user', async () => {
    expect(await sqlState(accept(invitee, token))).toBe('KK404');
    const other = await authUser(sql, 'reuser@club.test');
    expect(await sqlState(accept(other, token))).toBe('KK404');
  });

  it('inviting a member who already has an account is a conflict', async () => {
    expect(await sqlState(invite(w.memberAdmin, member, 'second.mail@club.test'))).toBe('KK409');
  });

  it('an expired token is rejected', async () => {
    const m = await invitableMember();
    const { token: t, id } = await invite(w.memberAdmin, m, 'late.comer@club.test');
    await sql`update public.invitations set expires_at = now() - interval '1 minute' where id = ${id}`;
    const late = await authUser(sql, 'late.comer@club.test');
    expect(await sqlState(accept(late, t))).toBe('KK404');
    // An expired invitation no longer admits the email at sign-in either.
    expect(await ensure(late)).toEqual({ status: 'DENIED', reason: 'NOT_INVITED' });
  });

  it('re-inviting revokes the previous token', async () => {
    const m = await invitableMember();
    const first = await invite(w.memberAdmin, m, 'twice@club.test');
    const second = await invite(w.memberAdmin, m, 'twice@club.test');
    const u = await authUser(sql, 'twice@club.test');
    expect(await sqlState(accept(u, first.token))).toBe('KK404');
    expect(await sqlState(accept(u, second.token))).toBe('OK');
  });

  it('an invitation for a HEAD seat still yields only CORE_MEMBER (no elevated role from an invite)', async () => {
    const m = await addMember(sql);
    await addAppointment(sql, w, m, 'COO_HEAD', { reportsTo: w.executive.apptId });
    const { token: t } = await invite(w.memberAdmin, m, 'new.head@club.test');
    const u = await authUser(sql, 'new.head@club.test');
    await accept(u, t);
    expect(await roles(u)).toEqual(['CORE_MEMBER']);
  });

  it('race: two simultaneous acceptances of one token — exactly one succeeds', async () => {
    const m = await invitableMember();
    const { token: t } = await invite(w.memberAdmin, m, 'racer@club.test');
    const u = await authUser(sql, 'racer@club.test');
    const attempt = () =>
      as(sql, u, async (tx) => {
        await tx`select app.accept_invitation(${t})`;
        await tx`select pg_sleep(0.4)`;
      });
    const res = await Promise.allSettled([attempt(), attempt()]);
    expect(res.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect((res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason.code).toBe('KK404');
    const g = await as(sql, w.superAdmin, (tx) => tx`select 1 from public.user_role_grants where user_id = ${u.id}`);
    expect(g.length).toBe(1);
  });

  it('a blocked account cannot accept an invitation to become active again', async () => {
    const m = await invitableMember();
    const { token: t } = await invite(w.memberAdmin, m, 'was.blocked@club.test');
    const u = await addAccount(sql, 'was.blocked@club.test', null, 'BLOCKED');
    expect(await sqlState(accept(u, t))).toBe('42501');
    expect((await myAccess(sql, u)).active).toBe(false);
  });
});

describe('AT-06 uninvited, pending and blocked users', () => {
  const probes: [string, (tx: any) => Promise<unknown[]>][] = [
    ['members', (tx) => tx`select * from public.members`],
    ['member_contacts', (tx) => tx`select * from public.member_contacts`],
    ['member_private', (tx) => tx`select * from public.member_private`],
    ['departments', (tx) => tx`select * from public.departments`],
    ['positions', (tx) => tx`select * from public.positions`],
    ['academic_terms', (tx) => tx`select * from public.academic_terms`],
    ['member_appointments', (tx) => tx`select * from public.member_appointments`],
    // Their own account/grant rows are readable by design (user_id = auth.uid()); nobody else's.
    ['user_role_grants (others)', (tx) => tx`select * from public.user_role_grants where user_id is distinct from auth.uid()`],
    ['user_accounts (others)', (tx) => tx`select * from public.user_accounts where user_id is distinct from auth.uid()`],
    ['invitations', (tx) => tx`select id from public.invitations`],
    ['member_skills', (tx) => tx`select * from public.member_skills`],
    ['audit_logs', (tx) => tx`select * from public.audit_logs`],
  ];

  it('they can authenticate but read 0 rows from every club table', async () => {
    for (const actor of [w.uninvited, w.pending, w.blocked]) {
      for (const [name, q] of probes) {
        const r = await as(sql, actor, q);
        expect(r.length, `${actor.email} on ${name}`).toBe(0);
      }
    }
  });

  it('every club RPC denies them with 42501', async () => {
    const calls: ((tx: any) => any)[] = [
      (tx) => tx`select app.directory_search('{}'::jsonb)`,
      (tx) => tx`select app.directory_profile(${w.targetA.memberId})`,
      (tx) => tx`select app.org_chart(null, null)`,
      (tx) => tx`select app.dashboard(null)`,
      (tx) => tx`select app.create_member(${j({ first_name_th: 'ก', last_name_th: 'ข', member_type: 'STUDENT' })}::text::jsonb)`,
      (tx) => tx`select app.grant_role(${j({ user_id: w.coreA.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ขอสิทธิ์เอง' })}::text::jsonb)`,
    ];
    for (const actor of [w.uninvited, w.pending, w.blocked]) {
      for (const call of calls) expect(await sqlState(as(sql, actor, call))).toBe('42501');
    }
  });

  it('a blocked user who still holds an unrevoked grant gets nothing from it', async () => {
    const g = await as(sql, w.superAdmin, (tx) => tx`select revoked_at from public.user_role_grants where user_id = ${w.blocked.id}`);
    expect(g.length).toBe(1);
    expect(g[0].revoked_at).toBeNull();
    expect((await myAccess(sql, w.blocked)).grants).toEqual([]);
  });

  // FIXED in 017 — was a DEFECT (014_p1_function_grants.sql): app.current_departments(uuid) is granted to
  // `authenticated` although only SECURITY DEFINER helpers call it. Any signed-in user,
  // even one with no club account, can learn which department a member serves in.
  // Expected: denied (42501) or no data for a user without an active account.
  let leaked: string[] | '42501' = [];
  it('probe: app.current_departments as an uninvited user (records the outcome)', async () => {
    try {
      const r = await as(sql, w.uninvited, (tx) => tx<{ d: string }[]>`select d from app.current_departments(${w.targetA.memberId}) d`);
      leaked = r.map((x) => x.d);
    } catch (e) {
      expect((e as { code?: string }).code).toBe('42501');
      leaked = '42501';
    }
  });
  // Fixed in 017 (execute on app.current_departments revoked from authenticated).
  it('an uninvited user cannot learn a member\'s department through helper functions', () => {
    expect(leaked === '42501' || leaked.length === 0).toBe(true);
  });
  it('the same helpers already give nothing to anon (no usage on schema app)', async () => {
    expect(await sqlState(as(sql, null, (tx) => tx`select app.current_departments(${w.targetA.memberId})`))).toBe('42501');
  });
});

describe('AT-21 role grants', () => {
  it('grant/revoke by anyone other than SUPER_ADMIN is denied', async () => {
    const p = { user_id: w.coreA.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'มอบหมายงานทะเบียน' };
    for (const actor of [w.memberAdmin, w.executive, w.headA, w.coreA, w.advisor, w.alumni, w.blocked, w.pending, w.uninvited, null]) {
      expect(await sqlState(grantRole(actor, p))).toBe('42501');
    }
    const [g] = await sql<{ id: string; version: string }[]>`select id, version::text from public.user_role_grants where user_id = ${w.headA.id} limit 1`;
    for (const actor of [w.memberAdmin, w.executive, w.headA, w.coreA, null]) {
      expect(await sqlState(revokeRole(actor, g.id, g.version))).toBe('42501');
    }
  });

  it('self-grant is denied, even for SUPER_ADMIN; self-escalation by a member admin too', async () => {
    expect(await sqlState(grantRole(w.superAdmin, { user_id: w.superAdmin.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ให้ตัวเอง' }))).toBe('42501');
    expect(await sqlState(grantRole(w.memberAdmin, { user_id: w.memberAdmin.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ยกระดับตัวเองเป็นผู้ดูแล' }))).toBe('42501');
  });

  it('SUPER_ADMIN grants and revokes; the change is effective immediately', async () => {
    const p = await addCore('granted');
    const id = await grantRole(w.superAdmin, { user_id: p.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'มอบหมายงานทะเบียน' });
    expect(await roles(p)).toEqual(['CORE_MEMBER', 'MEMBER_ADMIN']);
    expect(await sqlState(as(sql, p, (tx) => tx`select app.create_member(${j({ first_name_th: 'ทดลอง', last_name_th: 'ทดสอบสิทธิ์', member_type: 'OTHER' })}::text::jsonb)`))).toBe('OK');
    await revokeRole(w.superAdmin, id, await versionOf(sql, 'user_role_grants', id));
    expect(await roles(p)).toEqual(['CORE_MEMBER']);
    expect(await sqlState(as(sql, p, (tx) => tx`select app.create_member(${j({ first_name_th: 'ทดลอง', last_name_th: 'ทดสอบสิทธิ์', member_type: 'OTHER' })}::text::jsonb)`))).toBe('42501');
    // Revocation is terminal and version-checked.
    expect(await sqlState(revokeRole(w.superAdmin, id, await versionOf(sql, 'user_role_grants', id)))).toBe('KK409');
    expect(await sqlState(revokeRole(w.superAdmin, id, 1))).toBe('KK409');
    expect(await sqlState(sql`update public.user_role_grants set revoked_at = null where id = ${id}`)).toBe('KK422');
  });

  it('role/scope/appointment binding is enforced (no forged scope, tier or foreign seat)', async () => {
    const p = await addCore('binding');
    const cases: [object, string][] = [
      // EXECUTIVE bound to an ASSOCIATE seat
      [{ role_code: 'EXECUTIVE', scope_type: 'TERM', term_id: w.termId, appointment_id: p.apptId }, 'KK422'],
      // DEPARTMENT_HEAD for dept B bound to Head A's own seat (forged department)
      [{ role_code: 'DEPARTMENT_HEAD', scope_type: 'DEPARTMENT', term_id: w.termId, department_id: w.dept.MKT, appointment_id: p.apptId }, 'KK422'],
      // CORE_MEMBER bound to somebody else's seat
      [{ role_code: 'CORE_MEMBER', scope_type: 'TERM', term_id: w.termId, appointment_id: w.targetA.apptId }, 'KK422'],
      // operational role without a seat
      [{ role_code: 'CORE_MEMBER', scope_type: 'TERM', term_id: w.termId }, 'KK422'],
      // term role at organization scope
      [{ role_code: 'EXECUTIVE', scope_type: 'ORGANIZATION' }, 'KK422'],
      // admin role bound to a seat
      [{ role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', appointment_id: p.apptId }, 'KK422'],
      // already-expired grant
      [{ role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', expires_at: '2000-01-01T00:00:00Z' }, '23514'],
      // inconsistent scope columns
      [{ role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', term_id: w.termId }, '23514'],
    ];
    for (const [c, code] of cases) {
      expect(await sqlState(grantRole(w.superAdmin, { user_id: p.id, reason: 'ทดสอบขอบเขตสิทธิ์', ...c })), JSON.stringify(c)).toBe(code);
    }
    // Head A cannot be given a head grant for B using Head A's own TEC_HEAD seat.
    expect(await sqlState(grantRole(w.superAdmin, {
      user_id: w.headA.id, role_code: 'DEPARTMENT_HEAD', scope_type: 'DEPARTMENT', term_id: w.termId, department_id: w.dept.MKT,
      appointment_id: w.headA.apptId, reason: 'ปลอมขอบเขตฝ่าย',
    }))).toBe('KK422');
  });

  it('grants cannot be given to a pending or blocked account', async () => {
    for (const u of [w.pending, w.blocked]) {
      expect(await sqlState(grantRole(w.superAdmin, { user_id: u.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ทดสอบบัญชีที่ยังไม่ใช้งาน' }))).toBe('KK422');
    }
  });

  it('a grant bound to a cancelled seat cannot be created', async () => {
    const p = await addCore('cancelled');
    const extra = await addAppointment(sql, w, p.memberId!, 'LRN_ASSOC', { isPrimary: false, status: 'CANCELLED' });
    expect(await sqlState(grantRole(w.superAdmin, { user_id: p.id, role_code: 'CORE_MEMBER', scope_type: 'TERM', term_id: w.termId, appointment_id: extra, reason: 'ผูกตำแหน่งที่ยกเลิก' }))).toBe('KK422');
  });

  it('a grant whose seat became CLOSED/CANCELLED (without revocation) is no longer effective', async () => {
    for (const status of ['CLOSED', 'CANCELLED']) {
      const p = await addCore(`stale${status}`);
      expect(await roles(p)).toEqual(['CORE_MEMBER']);
      // Simulate a stale grant: the seat ends but the grant row is left unrevoked.
      await sql`update public.member_appointments set status = ${status} where id = ${p.apptId!}`;
      expect(await roles(p)).toEqual([]);
      expect(await sqlState(as(sql, p, (tx) => tx`select app.directory_search('{}'::jsonb)`))).toBe('42501');
    }
  });

  it('an expired or not-yet-started grant is not effective', async () => {
    const exp = await addCore('expired');
    await addGrant(sql, w, exp.id, 'MEMBER_ADMIN', { startsAt: new Date(Date.now() - 2 * 864e5).toISOString(), expiresAt: new Date(Date.now() - 864e5).toISOString() });
    expect(await roles(exp)).toEqual(['CORE_MEMBER']);
    expect(await sqlState(as(sql, exp, (tx) => tx`select app.create_member(${j({ first_name_th: 'ก', last_name_th: 'ทดสอบหมดอายุ', member_type: 'OTHER' })}::text::jsonb)`))).toBe('42501');
    expect((await as(sql, exp, (tx) => tx`select 1 from public.member_private where member_id = ${w.targetA.memberId}`)).length).toBe(0);

    const fut = await addCore('future');
    await addGrant(sql, w, fut.id, 'MEMBER_ADMIN', { startsAt: new Date(Date.now() + 864e5).toISOString() });
    expect(await roles(fut)).toEqual(['CORE_MEMBER']);
  });

  it('a seat in a non-CURRENT term grants nothing (stale term)', async () => {
    const m = await addMember(sql);
    const u = await addAccount(sql, `${uniq('oldterm')}@club.test`, m);
    const [{ id }] = await sql`select id from public.member_appointments where term_id = ${w.prevTermId} limit 1`;
    // The alumnus' old seat cannot be used for someone else, and old-term grants are dead anyway.
    expect(await sqlState(grantRole(w.superAdmin, { user_id: u.id, role_code: 'CORE_MEMBER', scope_type: 'TERM', term_id: w.prevTermId, appointment_id: id, reason: 'ผูกวาระเก่า' }))).toBe('KK422');
  });
});

describe('account status and linking', () => {
  it('only SUPER_ADMIN (accounts.manage) can block; a blocked user loses access at once', async () => {
    const p = await addCore('toblock');
    for (const actor of [w.memberAdmin, w.executive, w.headA, w.coreA]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.set_account_status(${p.id}, 'BLOCKED', 'ทดสอบระงับ')`))).toBe('42501');
    }
    expect((await as(sql, p, (tx) => tx`select 1 from public.departments`)).length).toBe(6);
    await as(sql, w.superAdmin, (tx) => tx`select app.set_account_status(${p.id}, 'BLOCKED', 'ทดสอบระงับ')`);
    expect((await as(sql, p, (tx) => tx`select 1 from public.departments`)).length).toBe(0);
    expect(await sqlState(as(sql, p, (tx) => tx`select app.directory_search('{}'::jsonb)`))).toBe('42501');
  });

  it('link_account: SUPER_ADMIN links a pending login to a member; others cannot', async () => {
    const m = await addMember(sql);
    await addAppointment(sql, w, m, 'PAR_ASSOC', { reportsTo: w.executive.apptId });
    const u = await addAccount(sql, `${uniq('tolink')}@club.test`, null, 'PENDING');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select app.link_account(${u.id}, ${m}, 'ยืนยันตัวตนแล้ว')`))).toBe('42501');
    expect(await sqlState(as(sql, u, (tx) => tx`select app.link_account(${u.id}, ${m}, 'เชื่อมเอง')`))).toBe('42501');
    await as(sql, w.superAdmin, (tx) => tx`select app.link_account(${u.id}, ${m}, 'ยืนยันตัวตนแล้ว (ทดสอบ)')`);
    expect(await roles(u)).toEqual(['CORE_MEMBER']);
    // A second account cannot be linked to the same member.
    const u2 = await addAccount(sql, `${uniq('tolink2')}@club.test`, null, 'PENDING');
    expect(await sqlState(as(sql, w.superAdmin, (tx) => tx`select app.link_account(${u2.id}, ${m}, 'ซ้ำ')`))).toBe('KK409');
  });
});

describe('AT-22 last SUPER_ADMIN', () => {
  it('the only SUPER_ADMIN cannot revoke their own grant (KK409)', async () => {
    const [g] = await sql<{ id: string; version: string }[]>`
      select g.id, g.version::text from public.user_role_grants g join public.roles r on r.id = g.role_id
      where g.user_id = ${w.superAdmin.id} and r.code = 'SUPER_ADMIN'`;
    expect(await sqlState(revokeRole(w.superAdmin, g.id, g.version))).toBe('KK409');
    expect(await roles(w.superAdmin)).toEqual(['SUPER_ADMIN']);
  });

  it('the only SUPER_ADMIN cannot block or unlink their own account', async () => {
    expect(await sqlState(as(sql, w.superAdmin, (tx) => tx`select app.set_account_status(${w.superAdmin.id}, 'BLOCKED', 'ระงับตัวเอง')`))).toBe('42501');
    expect(await sqlState(as(sql, w.superAdmin, (tx) => tx`select app.unlink_account(${w.superAdmin.id}, 'ยกเลิกตัวเอง')`))).toBe('42501');
  });

  it('archiving / resigning the last SUPER_ADMIN\'s member record is prevented (KK409)', async () => {
    const v = await versionOf(sql, 'members', w.superAdmin.memberId!);
    for (const actor of [w.memberAdmin, w.superAdmin]) {
      for (const status of ['ARCHIVED', 'RESIGNED', 'INACTIVE']) {
        expect(await sqlState(as(sql, actor, (tx) => tx`select app.change_member_status(${w.superAdmin.memberId}, ${v}::bigint, ${status}, 'ออกจากชมรม')`))).toBe('KK409');
      }
    }
    expect((await myAccess(sql, w.superAdmin)).active).toBe(true);
  });

  it('with a replacement in place the first admin can step down; then the replacement is protected', async () => {
    const m = await addMember(sql);
    const second = await addAccount(sql, `${uniq('second.admin')}@club.test`, m);
    const g2 = await grantRole(w.superAdmin, { user_id: second.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'แต่งตั้งผู้ดูแลระบบคนที่สอง' });
    // A short reason is refused for SUPER_ADMIN grants.
    expect(await sqlState(grantRole(w.superAdmin, { user_id: w.memberAdmin.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'สั้นไป' }))).toBe('KK400');

    // Second admin blocks the first? Allowed while another SA remains.
    const tmp = await addAccount(sql, `${uniq('tmp')}@club.test`, await addMember(sql));
    const gt = await grantRole(w.superAdmin, { user_id: tmp.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ผู้ดูแลชั่วคราวเพื่อทดสอบ' });
    await as(sql, second, (tx) => tx`select app.set_account_status(${tmp.id}, 'BLOCKED', 'ระงับผู้ดูแลชั่วคราว')`);
    expect((await myAccess(sql, tmp)).active).toBe(false);
    // Blocked admins do not count: the second admin is still not alone (first admin active).
    await revokeRole(second, g2, await versionOf(sql, 'user_role_grants', g2), 'ลงจากตำแหน่งผู้ดูแล'); // second steps down
    // Now the first is the only effective SA again (tmp is blocked).
    const [g1] = await sql<{ id: string; version: string }[]>`
      select g.id, g.version::text from public.user_role_grants g join public.roles r on r.id = g.role_id
      where g.user_id = ${w.superAdmin.id} and r.code = 'SUPER_ADMIN' and g.revoked_at is null`;
    expect(await sqlState(revokeRole(w.superAdmin, g1.id, g1.version))).toBe('KK409');
    expect(gt).toBeTruthy();
  });

  // FIXED in 017 — was a DEFECT (012_p1_rpc_org_iam.sql, revoke_role/grant_role/set_account_status): the actor's
  // permission is checked BEFORE the 'super-admin-invariant' advisory lock is taken and is not
  // re-checked after it. An admin whose SUPER_ADMIN grant is revoked by a concurrent,
  // not-yet-committed transaction still completes a privileged change once the lock frees.
  // Expected: the second call is denied (42501) because its actor is no longer SUPER_ADMIN.
  let toctou = '';
  it('probe: admin Y revokes Z while X is revoking Y (records the outcome)', async () => {
    const [x, y, z] = [
      await addAccount(sql, `${uniq('toctou.x')}@club.test`, await addMember(sql)),
      await addAccount(sql, `${uniq('toctou.y')}@club.test`, await addMember(sql)),
      await addAccount(sql, `${uniq('toctou.z')}@club.test`, await addMember(sql)),
    ];
    await grantRole(w.superAdmin, { user_id: x.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ผู้ดูแลทดสอบ TOCTOU X' });
    const gy = await grantRole(w.superAdmin, { user_id: y.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ผู้ดูแลทดสอบ TOCTOU Y' });
    const gz = await grantRole(w.superAdmin, { user_id: z.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ผู้ดูแลทดสอบ TOCTOU Z' });
    // X revokes Y and holds its transaction open.
    const first = as(sql, x, async (tx) => {
      await tx`select app.revoke_role(${gy}, 1, 'ถอด Y')`;
      await tx`select pg_sleep(1.0)`;
    });
    await new Promise((r) => setTimeout(r, 300));
    // Meanwhile Y (still SUPER_ADMIN as far as committed data shows) revokes Z.
    const second = sqlState(as(sql, y, (tx) => tx`select app.revoke_role(${gz}, 1, 'ถอด Z')`));
    await first;
    toctou = await second;
    expect(['OK', '42501']).toContain(toctou);
    expect(await roles(y)).toEqual([]);
  });
  // Fixed in 017 (permission re-checked after the super-admin-invariant lock).
  it('race: an admin who loses SUPER_ADMIN mid-flight cannot complete a privileged change', () => {
    expect(toctou).toBe('42501');
  });

  // Runs last: it deliberately leaves only one SUPER_ADMIN that is not w.superAdmin.
  it('race: two admins revoking each other at the same time — the invariant still holds', async () => {
    const a = await addAccount(sql, `${uniq('race.a')}@club.test`, await addMember(sql));
    const b = await addAccount(sql, `${uniq('race.b')}@club.test`, await addMember(sql));
    const ga = await grantRole(w.superAdmin, { user_id: a.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ผู้ดูแลสำหรับทดสอบชิงกัน A' });
    const gb = await grantRole(w.superAdmin, { user_id: b.id, role_code: 'SUPER_ADMIN', scope_type: 'ORGANIZATION', reason: 'ผู้ดูแลสำหรับทดสอบชิงกัน B' });
    // Retire every other SUPER_ADMIN so a and b are the only two.
    const others = await sql<{ id: string; version: string }[]>`
      select g.id, g.version::text from public.user_role_grants g join public.roles r on r.id = g.role_id
      where r.code = 'SUPER_ADMIN' and g.revoked_at is null and g.id not in (${ga}, ${gb})`;
    for (const g of others) await revokeRole(a, g.id, g.version, 'ส่งต่อหน้าที่ผู้ดูแล');

    const attempt = (actor: Actor, grant: string) =>
      as(sql, actor, async (tx) => {
        await tx`select app.revoke_role(${grant}, 1, 'ถอดอีกฝ่าย')`;
        await tx`select pg_sleep(0.4)`;
      });
    const res = await Promise.allSettled([attempt(a, gb), attempt(b, ga)]);
    expect(res.filter((r) => r.status === 'fulfilled').length).toBe(1);
    // The loser is refused either because it is no longer SUPER_ADMIN (42501, re-check after the
    // lock) or because it would remove the last one (KK409).
    expect(['42501', 'KK409']).toContain((res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason.code);
    const left = [...(await roles(a)), ...(await roles(b))].filter((r) => r === 'SUPER_ADMIN');
    expect(left.length).toBe(1);
  });
});

async function addCore(label: string): Promise<Person> {
  const m = await addMember(sql, { facultyId: w.faculty.A, majorId: w.major.A, year: 1 });
  const a = await addAppointment(sql, w, m, 'COO_ASSOC', { reportsTo: w.executive.apptId });
  const p = await addAccount(sql, `${uniq(label)}@club.test`, m);
  await addGrant(sql, w, p.id, 'CORE_MEMBER', { apptId: a });
  return { ...p, apptId: a };
}
