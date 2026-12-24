import { Router } from 'express';
import { SignJWT } from 'jose';
import { sql } from '../db';
import { env } from '../env';
import { ApiError, h, ok } from './core';

/**
 * LOCAL ONLY. Signs synthetic demo identities in without Google, so the app and E2E tests can
 * exercise every role against the local database. Never mounted unless all guards pass.
 */
export function localAuthAllowed(isProduction: boolean): boolean {
  return (
    env.localAuth &&
    !isProduction &&
    process.env.NODE_ENV !== 'production' &&
    /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(env.databaseUrl) &&
    env.supabaseJwtSecret.length >= 32
  );
}

export const devAuth = Router();

devAuth.get(
  '/dev/users',
  h(async (_req, res) => {
    const rows = await sql`
      select u.id, u.email, ua.status, m.first_name_th, m.last_name_th, m.nickname
      from auth.users u
      left join public.user_accounts ua on ua.user_id = u.id
      left join public.members m on m.id = ua.member_id
      order by u.email`;
    ok(res, rows);
  })
);

devAuth.post(
  '/dev/login',
  h(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    let [user] = await sql`select id, email from auth.users where lower(email) = ${email}`;
    // `create: true` simulates a first Google sign-in (Supabase creates auth.users on first login).
    // Only for the reserved .test TLD, so local runs can never mint an identity that looks real.
    if (!user && req.body?.create === true && /^[a-z0-9._+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.test$/.test(email)) {
      [user] = await sql`insert into auth.users (id, email, email_confirmed_at) values (gen_random_uuid(), ${email}, now()) returning id, email`;
    }
    if (!user) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบผู้ใช้ทดสอบนี้');
    const now = Math.floor(Date.now() / 1000);
    const expiresIn = 12 * 3600;
    const userMetadata = { email_verified: true, full_name: user.email.split('@')[0] };
    const token = await new SignJWT({
      email: user.email,
      role: 'authenticated',
      aal: 'aal1',
      is_anonymous: false,
      user_metadata: userMetadata,
      app_metadata: { provider: 'local', providers: ['local'] },
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(user.id)
      .setIssuer(`${env.supabaseUrl}/auth/v1`)
      .setAudience('authenticated')
      .setIssuedAt(now)
      .setExpirationTime(now + expiresIn)
      .sign(new TextEncoder().encode(env.supabaseJwtSecret));
    // Same shape GoTrueClient persists, so the browser can store it directly.
    ok(res, {
      access_token: token,
      token_type: 'bearer',
      expires_in: expiresIn,
      expires_at: now + expiresIn,
      refresh_token: 'local-dev-no-refresh',
      user: {
        id: user.id,
        aud: 'authenticated',
        role: 'authenticated',
        email: user.email,
        email_confirmed_at: new Date().toISOString(),
        app_metadata: { provider: 'local', providers: ['local'] },
        user_metadata: userMetadata,
        identities: [],
        created_at: new Date().toISOString(),
      },
    });
  })
);
