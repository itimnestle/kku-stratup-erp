/**
 * OPERATOR CLI — creates the first SUPER_ADMIN (or recovers access) for Phase 1.
 *
 *   npm run ops:bootstrap -- --email someone@kkumail.com --reason "ตั้งผู้ดูแลระบบคนแรกของชมรม"
 *   npm run ops:bootstrap -- --email ... --reason "..." --recovery     (only if no SUPER_ADMIN works)
 *
 * The person must have signed in once with Google so that auth.users has their row. This
 * uses the server's owner connection (DATABASE_URL) and writes an audit entry. It refuses to
 * run while an effective SUPER_ADMIN exists, unless --recovery is given.
 */
import '../env';
import { randomUUID } from 'node:crypto';
import { sql } from '../db';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

const email = arg('email')?.trim().toLowerCase();
const reason = arg('reason')?.trim();
const recovery = process.argv.includes('--recovery');

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('ต้องระบุ --email ที่ถูกต้อง');
if (!reason || reason.length < 10 || reason.length > 500) fail('ต้องระบุ --reason ความยาว 10–500 ตัวอักษร');

try {
  await sql.begin(async (tx) => {
    const [user] = await tx`select id from auth.users where lower(email) = ${email}`;
    if (!user) fail('ไม่พบผู้ใช้นี้ใน Supabase Auth — ให้เจ้าของอีเมลเข้าสู่ระบบด้วย Google หนึ่งครั้งก่อน');

    const [{ active }] = await tx`
      select exists (select 1 from public.user_accounts ua cross join lateral app.grants_for(ua.user_id) g
                     where g.role_code = 'SUPER_ADMIN') as active`;
    if (active && !recovery) fail('มี SUPER_ADMIN ที่ใช้งานได้อยู่แล้ว — ให้ผู้ดูแลมอบสิทธิ์ผ่านหน้า Administration แทน');

    await tx`
      insert into public.user_accounts (user_id, email_normalized, status, verified_at, is_bootstrap_operator, status_reason)
      values (${user.id}, ${email}, 'ACTIVE', now(), true, ${reason})
      on conflict (user_id) do update
        set status = 'ACTIVE', is_bootstrap_operator = true, verified_at = coalesce(public.user_accounts.verified_at, now()),
            status_reason = excluded.status_reason`;
    const [role] = await tx`select id from public.roles where code = 'SUPER_ADMIN'`;
    const [existing] = await tx`
      select id from public.user_role_grants
      where user_id = ${user.id} and role_id = ${role.id} and scope_type = 'ORGANIZATION' and revoked_at is null`;
    const grantId = existing?.id ?? (await tx`
      insert into public.user_role_grants (user_id, role_id, scope_type, reason)
      values (${user.id}, ${role.id}, 'ORGANIZATION', ${reason}) returning id`)[0].id;
    await tx`
      insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, outcome, request_id, reason, metadata)
      values (null, ${recovery ? 'ops.bootstrap_recovery' : 'ops.bootstrap'}, 'user_account', ${user.id}, 'SUCCESS',
              ${'ops-' + randomUUID()}, ${reason}, ${sql.json({ grant_id: grantId, via: 'server/ops/bootstrap.ts' })})`;
  });
  console.log(`✓ ${email} เป็น SUPER_ADMIN (bootstrap operator) แล้ว${recovery ? ' — โหมดกู้คืน' : ''}`);
  console.log('  แนะนำ: เชื่อมบัญชีนี้กับระเบียนสมาชิกจริงในหน้า Administration แล้วมอบสิทธิ์ตามตำแหน่งต่อไป');
} finally {
  await sql.end({ timeout: 5 });
}
