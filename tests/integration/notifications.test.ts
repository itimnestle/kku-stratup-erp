// 020 · notifications: audit fan-out, inbox RLS, read state, devices, broadcasts, delivery.
import { inject } from 'vitest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, sqlState } from '../helpers/db';
import { freshDb } from '../helpers/db';
import { addAccount, addAppointment, addCoreMember, addMember, buildWorld, j, uniq, type World } from './fixtures';

let sql: Sql;
let w: World;
let dbName: string;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
  [{ db: dbName }] = await sql<{ db: string }[]>`select current_database() as db`;
});
afterAll(async () => {
  await sql.end();
});

const inbox = (userId: string) =>
  sql<{ id: string; kind: string; priority: string; title: string; body: string | null; link: string | null; read_at: Date | null }[]>`
    select id, kind, priority, title, body, link, read_at from public.notifications where user_id = ${userId} order by created_at`;
const clear = () => sql`delete from public.notifications`;

describe('audit → notification fan-out', () => {
  it('an appointment notifies the appointee (HIGH) and the department head, never the actor', async () => {
    await clear();
    const memberId = await addMember(sql);
    const person = await addAccount(sql, `${uniq('newbie')}@club.test`, memberId, 'PENDING');
    const apptId = await as(sql, w.memberAdmin, async (tx) => {
      const [r] = await tx<{ id: string }[]>`select app.create_appointment(${j({
        member_id: memberId, term_id: w.termId, position_id: w.pos.TEC_ASSOC,
        starts_on: w.termStart, ends_on: w.termEnd, is_primary: true, activate: true,
      })}::text::jsonb) as id`;
      return r.id;
    });
    const mine = await inbox(person.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: 'appointment.create', priority: 'HIGH', title: 'คุณได้รับการแต่งตั้งตำแหน่งใหม่', link: '/my-profile' });
    expect(mine[0].body).toContain('วาระปัจจุบัน (ทดสอบ)');

    const head = await inbox(w.headA.id);
    expect(head.map((n) => n.kind)).toEqual(['department.member_joined']);
    expect(head[0].link).toBe(`/directory/${memberId}`);
    expect(await inbox(w.headB.id)).toHaveLength(0); // other department
    expect(await inbox(w.memberAdmin.id)).toHaveLength(0); // the actor

    // Ending it notifies again; the audit row is linked.
    const [{ version }] = await sql<{ version: number }[]>`select version from public.member_appointments where id = ${apptId}`;
    await as(sql, w.memberAdmin, (tx) => tx`select app.end_appointment(${apptId}, ${version}::bigint, ${w.today}::date, 'สิ้นสุดเพื่อทดสอบ')`);
    const after = await inbox(person.id);
    expect(after.map((n) => n.kind)).toEqual(['appointment.create', 'appointment.end']);
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int n from public.notifications x join public.audit_logs a on a.id = x.source_audit_id
      where x.user_id = ${person.id} and a.action like 'appointment.%'`;
    expect(n).toBe(2);
  });

  it('role grant and revoke notify the grantee; account links notify the person', async () => {
    await clear();
    const p = await addCoreMember(sql, w, 'MKT_ASSOC', 'granted');
    const grantId = await as(sql, w.superAdmin, async (tx) => {
      const [r] = await tx<{ id: string }[]>`select app.grant_role(${j({
        user_id: p.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'มอบสิทธิ์เพื่อทดสอบ',
      })}::text::jsonb) as id`;
      return r.id;
    });
    let mine = await inbox(p.id);
    expect(mine.map((n) => [n.kind, n.priority])).toEqual([['role.grant', 'HIGH']]);
    expect(mine[0].title).toContain('ผู้ดูแลทะเบียนสมาชิก');
    const [{ version }] = await sql<{ version: number }[]>`select version from public.user_role_grants where id = ${grantId}`;
    await as(sql, w.superAdmin, (tx) => tx`select app.revoke_role(${grantId}, ${version}::bigint, 'เพิกถอนเพื่อทดสอบ')`);
    mine = await inbox(p.id);
    expect(mine.map((n) => n.kind)).toEqual(['role.grant', 'role.revoke']);
  });

  it('a new pending account alerts account managers; failed/denied audits notify nobody', async () => {
    await clear();
    const stranger = await addAccount(sql, `${uniq('walkin')}@club.test`, null, 'PENDING');
    await sql`insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, outcome, request_id)
              values (${stranger.id}, 'account.create_pending', 'user_account', ${stranger.id}, 'SUCCESS', 'test')`;
    const admins = await sql<{ user_id: string }[]>`select distinct user_id from public.notifications where kind = 'account.pending'`;
    expect(admins.map((a) => a.user_id)).toEqual([w.superAdmin.id]); // only SUPER_ADMIN holds accounts.manage
    await clear();
    await sql`insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, outcome, request_id)
              values (null, 'role.grant', 'user_role_grant', gen_random_uuid(), 'DENIED', 'test')`;
    expect((await sql`select 1 from public.notifications`).length).toBe(0);
  });

  it('a broken fan-out never undoes the audited action', async () => {
    await clear();
    // metadata.user_id is not a uuid: the trigger fails inside and only warns.
    await sql`insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, outcome, request_id, metadata)
              values (null, 'role.grant', 'user_role_grant', gen_random_uuid(), 'SUCCESS', 'test', '{"user_id":"not-a-uuid"}')`;
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int n from public.audit_logs where metadata ->> 'user_id' = 'not-a-uuid'`;
    expect(n).toBe(1);
  });

  it('each notification fires pg_notify on commit', async () => {
    await clear();
    const got: string[] = [];
    const listener = await sql.listen('kku_notification', (id) => got.push(id));
    await as(sql, w.coreA, (tx) => tx`select app.send_test_notification()`);
    const [row] = await inbox(w.coreA.id);
    for (let i = 0; i < 40 && !got.length; i++) await new Promise((r) => setTimeout(r, 25));
    await listener.unlisten();
    expect(got).toContain(row.id);
  });
});

describe('inbox access (RLS) and read state', () => {
  it('everyone reads only their own rows; blocked and anonymous read nothing; nobody writes directly', async () => {
    await clear();
    for (const p of [w.coreA, w.headA, w.pending, w.blocked]) {
      await sql`insert into public.notifications (user_id, kind, title) values (${p.id}, 'system.test', 'ทดสอบ')`;
    }
    const count = async (actor: Parameters<typeof as>[1]) =>
      (await as(sql, actor, (tx) => tx<{ n: number }[]>`select count(*)::int n from public.notifications`))[0].n;
    expect(await count(w.coreA)).toBe(1);
    expect(await count(w.pending)).toBe(1); // pending accounts hear "your account is ready"
    expect(await count(w.blocked)).toBe(0);
    expect(await sqlState(as(sql, null, (tx) => tx`select count(*) from public.notifications`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`insert into public.notifications (user_id, kind, title) values (${w.coreA.id}, 'x', 'y')`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`update public.notifications set read_at = now()`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`delete from public.notifications`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select push_sent_at from public.notifications`))).toBe('42501');
  });

  it('mark_notifications_read changes only the caller’s rows', async () => {
    await clear();
    const [mine] = await sql<{ id: string }[]>`insert into public.notifications (user_id, kind, title) values (${w.coreA.id}, 'system.test', 'ของฉัน') returning id`;
    const [theirs] = await sql<{ id: string }[]>`insert into public.notifications (user_id, kind, title) values (${w.headA.id}, 'system.test', 'ของคนอื่น') returning id`;
    const [{ n }] = await as(sql, w.coreA, (tx) => tx<{ n: number }[]>`select app.mark_notifications_read(${`{${mine.id},${theirs.id}}`}::uuid[]) n`);
    expect(n).toBe(1);
    const [t] = await sql`select read_at from public.notifications where id = ${theirs.id}`;
    expect(t.read_at).toBeNull();
    await sql`insert into public.notifications (user_id, kind, title) values (${w.coreA.id}, 'system.test', 'อีกอัน')`;
    const [{ n: all }] = await as(sql, w.coreA, (tx) => tx<{ n: number }[]>`select app.mark_notifications_read() n`);
    expect(all).toBe(1);
    expect(await sqlState(as(sql, w.blocked, (tx) => tx`select app.mark_notifications_read()`))).toBe('42501');
  });

  it('links must be internal paths and text must be clean', async () => {
    for (const link of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/ok path']) {
      expect(await sqlState(sql`insert into public.notifications (user_id, kind, title, link) values (${w.coreA.id}, 'x', 'y', ${link})`)).toBe('23514');
    }
    expect(await sqlState(sql`insert into public.notifications (user_id, kind, title) values (${w.coreA.id}, 'x', ${'bad\u0007bell'})`)).toBe('23514');
  });

  it('test notifications are rate limited (5 per 10 minutes)', async () => {
    await clear();
    for (let i = 0; i < 5; i++) await as(sql, w.headB, (tx) => tx`select app.send_test_notification()`);
    expect(await sqlState(as(sql, w.headB, (tx) => tx`select app.send_test_notification()`))).toBe('KK422');
  });
});

describe('push device registration', () => {
  const endpoint = (n: number | string) => `https://fcm.googleapis.com/fcm/send/fictional-${n}`;
  const p256dh = 'B'.repeat(87);
  const auth = 'a'.repeat(22);

  it('clients cannot read the table; a device moves to whoever signs in last; ten devices at most', async () => {
    await sql`delete from public.push_subscriptions`;
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select * from public.push_subscriptions`))).toBe('42501');
    await as(sql, w.coreA, (tx) => tx`select app.save_push_subscription(${endpoint('shared')}, ${p256dh}, ${auth}, 'test-agent')`);
    await as(sql, w.headA, (tx) => tx`select app.save_push_subscription(${endpoint('shared')}, ${p256dh}, ${auth}, 'test-agent')`);
    const owners = await sql<{ user_id: string }[]>`select user_id from public.push_subscriptions where endpoint = ${endpoint('shared')}`;
    expect(owners).toEqual([{ user_id: w.headA.id }]);
    // coreA can no longer remove it; headA can.
    const [{ r: notMine }] = await as(sql, w.coreA, (tx) => tx<{ r: boolean }[]>`select app.delete_push_subscription(${endpoint('shared')}) r`);
    expect(notMine).toBe(false);
    for (let i = 0; i < 12; i++) await as(sql, w.coreA, (tx) => tx`select app.save_push_subscription(${endpoint(i)}, ${p256dh}, ${auth}, null)`);
    const [{ n }] = await as(sql, w.coreA, (tx) => tx<{ n: number }[]>`select app.my_push_device_count() n`);
    expect(n).toBe(10);
    expect(await sqlState(as(sql, w.blocked, (tx) => tx`select app.save_push_subscription(${endpoint('b')}, ${p256dh}, ${auth}, null)`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.save_push_subscription('http://insecure.example/x', ${p256dh}, ${auth}, null)`))).toBe('23514');
    const [{ a }] = await sql<{ a: number }[]>`select count(*)::int a from public.audit_logs where action = 'push.subscribe'`;
    expect(a).toBeGreaterThanOrEqual(13);
  });
});

describe('broadcasts', () => {
  const send = (actor: Parameters<typeof as>[1], p: Record<string, unknown>) =>
    as(sql, actor, async (tx) => (await tx<{ r: { id: string; recipients: number } }[]>`select app.send_broadcast(${j(p)}::text::jsonb) r`)[0].r);
  const targets = (actor: Parameters<typeof as>[1]) =>
    as(sql, actor, async (tx) => (await tx<{ r: { all: boolean; departments: { code: string }[] } }[]>`select app.broadcast_targets() r`)[0].r);

  it('targets follow the scope: org/term roles reach everyone, a head only their department, core members nobody', async () => {
    const admin = await targets(w.memberAdmin);
    expect(admin.all).toBe(true);
    expect(admin.departments).toHaveLength(6);
    const exec = await targets(w.executive);
    expect(exec.all).toBe(true);
    const head = await targets(w.headA);
    expect(head.all).toBe(false);
    expect(head.departments.map((d) => d.code)).toEqual(['TEC']);
    const core = await targets(w.coreA);
    expect(core).toEqual({ all: false, departments: [] });
  });

  it('a head reaches their own department only; ALL and other departments are denied', async () => {
    await clear();
    const r = await send(w.headA, { audience: 'DEPARTMENT', department_id: w.dept.TEC, title: 'ประชุมฝ่าย (ทดสอบ)', body: 'พรุ่งนี้ 18:00 น.', priority: 'HIGH' });
    const got = await sql<{ user_id: string; priority: string; link: string }[]>`select user_id, priority, link from public.notifications where broadcast_id = ${r.id}`;
    const ids = got.map((g) => g.user_id);
    expect(ids).toContain(w.coreA.id);
    expect(ids).not.toContain(w.headA.id); // the sender
    expect(ids).not.toContain(w.headB.id); // MKT
    expect(ids).not.toContain(w.blocked.id);
    expect(r.recipients).toBe(got.length);
    expect(got.every((g) => g.priority === 'HIGH' && g.link === '/notifications')).toBe(true);
    expect(await sqlState(send(w.headA, { audience: 'ALL', title: 'ทุกคน', body: 'ข้อความ' }))).toBe('42501');
    expect(await sqlState(send(w.headA, { audience: 'DEPARTMENT', department_id: w.dept.MKT, title: 'ข้ามฝ่าย', body: 'ข้อความ' }))).toBe('42501');
    expect(await sqlState(send(w.coreA, { audience: 'DEPARTMENT', department_id: w.dept.TEC, title: 'x', body: 'y' }))).toBe('42501');
  });

  it('ALL reaches active members except the sender, alumni and blocked accounts; it is audited', async () => {
    await clear();
    const r = await send(w.memberAdmin, { audience: 'ALL', title: 'ประกาศทั้งชมรม (ทดสอบ)', body: 'บรรทัดแรก\nบรรทัดสอง', link: '/directory' });
    const ids = (await sql<{ user_id: string }[]>`select user_id from public.notifications where broadcast_id = ${r.id}`).map((x) => x.user_id);
    for (const p of [w.superAdmin, w.executive, w.headA, w.headB, w.coreA, w.advisor]) expect(ids).toContain(p.id);
    for (const p of [w.memberAdmin, w.alumni, w.blocked, w.pending]) expect(ids).not.toContain(p.id);
    const [log] = await sql`select metadata from public.audit_logs where action = 'notification.broadcast' and entity_id = ${r.id}`;
    expect(log.metadata).toMatchObject({ audience: 'ALL', recipients: ids.length });
    // History: the sender and org-level senders see it; a department head does not.
    const seen = async (actor: Parameters<typeof as>[1]) =>
      (await as(sql, actor, (tx) => tx<{ n: number }[]>`select count(*)::int n from public.notification_broadcasts where id = ${r.id}`))[0].n;
    expect(await seen(w.memberAdmin)).toBe(1);
    expect(await seen(w.superAdmin)).toBe(1);
    expect(await seen(w.headA)).toBe(0);
  });

  it('history: a head sees their own sends with sender names; org senders see all; core members are refused', async () => {
    const hist = (actor: Parameters<typeof as>[1]) =>
      as(sql, actor, async (tx) => (await tx<{ r: { title: string; mine: boolean; sender_name: string }[] }[]>`select app.broadcast_history(50) r`)[0].r);
    const head = await hist(w.headA);
    expect(head.length).toBeGreaterThan(0);
    expect(head.every((b) => b.mine)).toBe(true);
    expect(head[0].sender_name).toContain('หัวหน้าเอ');
    const admin = await hist(w.superAdmin);
    expect(admin.some((b) => b.title === 'ประกาศทั้งชมรม (ทดสอบ)')).toBe(true);
    expect(admin.some((b) => b.title === 'ประชุมฝ่าย (ทดสอบ)')).toBe(true);
    expect(await sqlState(hist(w.coreA))).toBe('42501');
  });

  it('rejects external links, empty text and an unknown audience', async () => {
    expect(await sqlState(send(w.memberAdmin, { audience: 'ALL', title: 'ลิงก์', body: 'x', link: '//evil.example' }))).toBe('23514');
    expect(await sqlState(send(w.memberAdmin, { audience: 'ALL', title: '', body: 'x' }))).toBe('23514');
    expect(await sqlState(send(w.memberAdmin, { audience: 'EVERYONE', title: 'x', body: 'y' }))).toBe('KK400');
    expect(await sqlState(send(w.memberAdmin, { audience: 'DEPARTMENT', title: 'x', body: 'y' }))).toBe('KK400');
  });
});

describe('server delivery (push.ts) against this database', () => {
  it('claims a notification once, pushes to allowed endpoints and drops gone/foreign ones', async () => {
    process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${inject('pgPort')}/${dbName}`;
    process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:1';
    process.env.VITE_SUPABASE_ANON_KEY = 'integration-test';
    const push = await import('../../server/p1/push');
    const { sql: serverSql } = await import('../../server/db');
    try {
      await clear();
      await sql`delete from public.push_subscriptions`;
      const p = await addCoreMember(sql, w, 'LRN_ASSOC', 'device');
      const ok = 'https://fcm.googleapis.com/fcm/send/fictional-ok';
      const gone = 'https://updates.push.services.mozilla.com/wpush/v2/fictional-gone';
      for (const e of [ok, gone]) {
        await sql`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret) values (${p.id}, ${e}, ${'B'.repeat(87)}, ${'a'.repeat(22)})`;
      }
      // A row that bypassed the API checks (foreign host) is never contacted.
      await sql`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret) values (${p.id}, 'https://internal.example/hook', ${'B'.repeat(87)}, ${'a'.repeat(22)})`;
      const sent: { endpoint: string; body: string; priority: string }[] = [];
      push.setPushSender(async (sub, body, priority) => {
        if (sub.endpoint === gone) throw Object.assign(new Error('gone'), { statusCode: 410 });
        sent.push({ endpoint: sub.endpoint, body, priority });
      });
      const [n] = await sql<{ id: string }[]>`
        insert into public.notifications (user_id, kind, priority, title, body, link)
        values (${p.id}, 'broadcast', 'HIGH', 'หัวข้อทดสอบ', ${'ก'.repeat(900)}, '/directory') returning id`;
      const first = await push.deliver(n.id);
      expect(first).toEqual({ delivered: true, pushed: 1, removed: 2 });
      expect(sent).toHaveLength(1);
      expect(sent[0].endpoint).toBe(ok);
      expect(sent[0].priority).toBe('HIGH');
      const payload = JSON.parse(sent[0].body);
      expect(payload).toMatchObject({ id: n.id, title: 'หัวข้อทดสอบ', link: '/directory', priority: 'HIGH', unread: 1 });
      expect(payload.body.length).toBeLessThanOrEqual(280); // fits the ~4 KB push limit
      expect(Buffer.byteLength(sent[0].body)).toBeLessThan(3000);
      const left = await sql<{ endpoint: string }[]>`select endpoint from public.push_subscriptions where user_id = ${p.id}`;
      expect(left.map((l) => l.endpoint)).toEqual([ok]);
      // Second delivery attempt (sweep or another instance) does nothing.
      expect(await push.deliver(n.id)).toEqual({ delivered: false, pushed: 0, removed: 0 });
    } finally {
      push.setPushSender(null);
      await serverSql.end();
    }
  });

  it('only well-known push services are accepted as endpoints', async () => {
    const { isAllowedPushEndpoint } = await import('../../server/p1/push');
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    for (const bad of [
      'http://fcm.googleapis.com/x',
      'https://fcm.googleapis.com.evil.example/x',
      'https://evilfcm.googleapis.com.example/x',
      'https://user:pw@fcm.googleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'https://127.0.0.1/x',
      'https://localhost/x',
      'not a url',
    ]) {
      expect(isAllowedPushEndpoint(bad)).toBe(false);
    }
  });
});
