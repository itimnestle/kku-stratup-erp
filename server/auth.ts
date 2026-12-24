import type { NextFunction, Request, Response } from 'express';
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JWTPayload,
} from 'jose';
import type { MemberStatus, Role } from '../src/shared/erp';
import { sql } from './db';
import { env } from './env';

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  emailVerified: boolean;
  role: Role;
  status: MemberStatus;
  /** Active admin or committee: may run club operations. */
  isCommittee: boolean;
  isAdmin: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

const issuer = `${env.supabaseUrl}/auth/v1`;
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
const hsSecret = env.supabaseJwtSecret
  ? new TextEncoder().encode(env.supabaseJwtSecret)
  : null;

interface SupabaseClaims extends JWTPayload {
  email?: string;
  role?: string;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown>;
}

export interface VerifiedIdentity {
  id: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

function displayNameFrom(meta: Record<string, unknown> | undefined): string | null {
  const name = meta?.full_name ?? meta?.name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

function fromClaims(claims: SupabaseClaims): VerifiedIdentity {
  if (!claims.sub || claims.role !== 'authenticated' || claims.is_anonymous) {
    throw new HttpError(401, 'Not an authenticated user token');
  }
  return {
    id: claims.sub,
    email: claims.email?.toLowerCase() ?? null,
    displayName: displayNameFrom(claims.user_metadata),
    // Google OAuth sets user_metadata.email_verified = true.
    emailVerified: claims.user_metadata?.email_verified === true,
  };
}

/** Fallback for legacy HS256 projects without SUPABASE_JWT_SECRET: ask Supabase Auth. */
async function fromAuthServer(token: string): Promise<VerifiedIdentity> {
  const res = await fetch(`${issuer}/user`, {
    headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new HttpError(401, 'Invalid or expired session');
  const user = (await res.json()) as {
    id: string;
    email?: string;
    email_confirmed_at?: string | null;
    is_anonymous?: boolean;
    user_metadata?: Record<string, unknown>;
  };
  if (user.is_anonymous) throw new HttpError(401, 'Anonymous sessions not allowed');
  return {
    id: user.id,
    email: user.email?.toLowerCase() ?? null,
    displayName: displayNameFrom(user.user_metadata),
    emailVerified:
      Boolean(user.email_confirmed_at) || user.user_metadata?.email_verified === true,
  };
}

export async function verifyToken(token: string): Promise<VerifiedIdentity> {
  let alg: string | undefined;
  try {
    alg = decodeProtectedHeader(token).alg;
  } catch {
    throw new HttpError(401, 'Malformed token');
  }

  try {
    if (alg === 'HS256') {
      if (!hsSecret) return await fromAuthServer(token);
      const { payload } = await jwtVerify<SupabaseClaims>(token, hsSecret, {
        issuer,
        audience: 'authenticated',
      });
      return fromClaims(payload);
    }
    const { payload } = await jwtVerify<SupabaseClaims>(token, jwks, {
      issuer,
      audience: 'authenticated',
    });
    return fromClaims(payload);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, 'Invalid or expired session');
  }
}

/** Legacy roles in rising order of power; a derived role never lowers the stored one. */
const ROLE_RANK: Record<Role, number> = { member: 0, committee: 1, admin: 2 };

/**
 * Standing in the Phase 1 registry, which is the member register now. Read live on every request
 * and never written back, so it ends the moment an appointment ends or a term closes.
 *   member: an ACTIVE account linked to an ACTIVE member with an ACTIVE appointment in the CURRENT
 *           term today, or an unrevoked SUPER_ADMIN / MEMBER_ADMIN grant.
 *   role:   SUPER_ADMIN → admin; an Executive Board or Advisory Board appointment → committee
 *           (the boards that run club work); everyone else → member.
 */
async function registryStanding(userId: string): Promise<{ member: boolean; role: Role }> {
  const [r] = await sql<{ appointed: boolean; board: boolean; superAdmin: boolean; memberAdmin: boolean }[]>`
    with appts as (
      select p.tier
      from public.user_accounts ua
      join public.members m on m.id = ua.member_id and m.status = 'ACTIVE'
      join public.member_appointments a on a.member_id = m.id and a.status = 'ACTIVE'
      join public.academic_terms t on t.id = a.term_id and t.status = 'CURRENT'
      join public.positions p on p.id = a.position_id
      where ua.user_id = ${userId} and ua.status = 'ACTIVE'
        and a.starts_on <= (now() at time zone 'Asia/Bangkok')::date
        and (now() at time zone 'Asia/Bangkok')::date < a.ends_on
    ), admin as (
      select ro.code
      from public.user_accounts ua
      join public.user_role_grants g on g.user_id = ua.user_id
      join public.roles ro on ro.id = g.role_id and ro.code in ('SUPER_ADMIN', 'MEMBER_ADMIN')
      where ua.user_id = ${userId} and ua.status = 'ACTIVE'
        and g.revoked_at is null and g.starts_at <= now() and (g.expires_at is null or g.expires_at > now())
    )
    select exists (select 1 from appts) as appointed,
           exists (select 1 from appts where tier in ('EXECUTIVE', 'ADVISOR')) as board,
           exists (select 1 from admin where code = 'SUPER_ADMIN') as super_admin,
           exists (select 1 from admin where code = 'MEMBER_ADMIN') as member_admin`;
  if (!r) return { member: false, role: 'member' };
  return {
    member: r.appointed || r.superAdmin || r.memberAdmin,
    role: r.superAdmin ? 'admin' : r.board ? 'committee' : 'member',
  };
}

/** Loads (or creates on first sign-in) the member profile behind a verified identity. */
async function loadProfile(identity: VerifiedIdentity): Promise<AuthUser> {
  if (!identity.email) throw new HttpError(401, 'บัญชีนี้ไม่มีอีเมล');
  const isBootstrap =
    identity.emailVerified && env.bootstrapAdminEmails.includes(identity.email);
  const fallbackName = (identity.displayName || identity.email.split('@')[0]).slice(0, 80);

  type Row = { role: Role; status: MemberStatus; displayName: string };
  let [row] = await sql<Row[]>`
    select role, status, display_name from profiles where user_id = ${identity.id}`;

  if (!row) {
    [row] = await sql<Row[]>`
      insert into profiles (user_id, email, display_name, role, status)
      values (${identity.id}, ${identity.email}, ${fallbackName},
              ${isBootstrap ? 'admin' : 'member'}, ${isBootstrap ? 'active' : 'pending'})
      on conflict (user_id) do update set email = excluded.email
      returning role, status, display_name`;
  } else if (isBootstrap && (row.role !== 'admin' || row.status !== 'active')) {
    [row] = await sql<Row[]>`
      update profiles set role = 'admin', status = 'active'
      where user_id = ${identity.id}
      returning role, status, display_name`;
  }

  // The legacy modules follow the Phase 1 registry: an appointed member never meets the old
  // application form, and the boards get committee powers there (see registryStanding).
  const standing = await registryStanding(identity.id);
  const status: MemberStatus = standing.member ? 'active' : row.status;
  const role: Role = standing.member && ROLE_RANK[standing.role] > ROLE_RANK[row.role] ? standing.role : row.role;
  const active = status === 'active';
  return {
    id: identity.id,
    email: identity.email,
    displayName: row.displayName,
    emailVerified: identity.emailVerified,
    role,
    status,
    isAdmin: active && role === 'admin',
    isCommittee: active && (role === 'admin' || role === 'committee'),
  };
}

/** Attaches req.user when a valid Bearer token is present; rejects bad tokens. */
export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next();
  try {
    const identity = await verifyToken(header.slice(7).trim());
    req.user = await loadProfile(identity);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireUser(req: Request): AuthUser {
  if (!req.user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบก่อน');
  return req.user;
}

export function requireVerified(req: Request): AuthUser {
  const user = requireUser(req);
  if (!user.emailVerified) throw new HttpError(403, 'ต้องยืนยันอีเมลก่อนใช้งาน');
  return user;
}

/** Approved member (any role). Pending applicants only reach their own application. */
export function requireActive(req: Request): AuthUser {
  const user = requireVerified(req);
  if (user.status !== 'active') throw new HttpError(403, 'ใบสมัครของคุณยังรอการอนุมัติ');
  return user;
}

export function requireCommittee(req: Request): AuthUser {
  const user = requireActive(req);
  if (!user.isCommittee) throw new HttpError(403, 'เฉพาะกรรมการบริหารเท่านั้น');
  return user;
}

export function requireAdmin(req: Request): AuthUser {
  const user = requireActive(req);
  if (!user.isAdmin) throw new HttpError(403, 'เฉพาะผู้ดูแลระบบเท่านั้น');
  return user;
}
