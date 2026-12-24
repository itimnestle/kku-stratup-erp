import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { TransactionSql } from 'postgres';
import { HttpError, verifyToken, type VerifiedIdentity } from '../auth';
import { sql } from '../db';

// ── Request context ──
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
      identity?: VerifiedIdentity | null;
    }
  }
}

export class ApiError extends HttpError {
  constructor(
    status: number,
    public code: string,
    message: string,
    public fieldErrors?: Record<string, string>
  ) {
    super(status, message);
  }
}

/** Per-request id (also echoed to the client) for audit correlation. */
export function requestContext(req: Request, res: Response, next: NextFunction) {
  req.requestId = randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  res.setHeader('Cache-Control', 'no-store');
  next();
}

/** Verifies a Bearer token if present. Phase 1 never creates legacy `profiles` rows. */
export async function identify(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    req.identity = null;
    return next();
  }
  try {
    req.identity = await verifyToken(header.slice(7).trim());
    next();
  } catch {
    next(new ApiError(401, 'UNAUTHENTICATED', 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่'));
  }
}

export function requireIdentity(req: Request): VerifiedIdentity {
  if (!req.identity) throw new ApiError(401, 'UNAUTHENTICATED', 'กรุณาเข้าสู่ระบบก่อน');
  return req.identity;
}

export type Tx = TransactionSql;

/**
 * Runs `fn` the way PostgREST would: one transaction as role `authenticated`, with the
 * verified JWT claims in `request.jwt.claims`. Every RLS policy and RPC check applies; the
 * server's own privileges are never used for Phase 1 data.
 */
export async function withActor<T>(req: Request, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const id = requireIdentity(req);
  const claims = {
    sub: id.id,
    role: 'authenticated',
    email: id.email,
    email_verified: id.emailVerified,
    user_metadata: { email_verified: id.emailVerified },
  };
  return (await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true),
                    set_config('app.request_id', ${req.requestId ?? randomUUID()}, true)`;
    await tx.unsafe('set local role authenticated');
    return fn(tx);
  })) as T;
}

/**
 * Same as withActor, for routes anyone may call without signing in: role `anon`, no claims.
 * Anon can reach only the app_public schema (022); everything else stays 42501.
 */
export async function withAnon<T>(req: Request, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', '{"role":"anon"}', true),
                    set_config('app.request_id', ${req.requestId ?? randomUUID()}, true)`;
    await tx.unsafe('set local role anon');
    return fn(tx);
  })) as T;
}

export const h =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

export function ok(res: Response, data: unknown, extra: Record<string, unknown> = {}) {
  res.json({ data, requestId: res.getHeader('X-Request-Id'), ...extra });
}

// ── Errors: SQLSTATE → HTTP, no internals leaked ──
const PG_MAP: Record<string, [number, string, string | null]> = {
  '42501': [403, 'FORBIDDEN', null],
  KK404: [404, 'NOT_FOUND', null],
  KK409: [409, 'CONFLICT', null],
  KK422: [422, 'DOMAIN_RULE', null],
  KK400: [400, 'VALIDATION', null],
  '23505': [409, 'DUPLICATE', 'ข้อมูลซ้ำกับรายการที่มีอยู่แล้ว'],
  '23P01': [409, 'CONFLICT', 'ช่วงเวลาซ้อนทับกับรายการที่มีอยู่ (ตำแหน่งเดียวกันหรือตำแหน่งหลักซ้ำ)'],
  '23514': [422, 'VALIDATION', 'ข้อมูลไม่ผ่านเงื่อนไขของระบบ'],
  '23502': [422, 'VALIDATION', 'ข้อมูลที่จำเป็นไม่ครบ'],
  '23503': [422, 'VALIDATION', 'ข้อมูลอ้างอิงไม่ถูกต้อง'],
  '22001': [422, 'VALIDATION', 'ข้อความยาวเกินกำหนด'],
  '22P02': [400, 'VALIDATION', 'รูปแบบข้อมูลไม่ถูกต้อง'],
  '22007': [400, 'VALIDATION', 'รูปแบบวันที่ไม่ถูกต้อง'],
  '22008': [400, 'VALIDATION', 'วันที่ไม่ถูกต้อง'],
  '40001': [409, 'CONFLICT', 'มีการแก้ไขพร้อมกัน กรุณาลองใหม่'],
  '40P01': [409, 'CONFLICT', 'มีการแก้ไขพร้อมกัน กรุณาลองใหม่'],
};

const CONSTRAINT_HINT: Record<string, string> = {
  fk_member_academic_major_faculty: 'สาขาที่เลือกไม่ได้อยู่ในคณะที่เลือก',
  chk_major_requires_faculty: 'ต้องเลือกคณะก่อนเลือกสาขา',
  chk_contact_format: 'รูปแบบช่องทางติดต่อไม่ถูกต้อง',
  uq_member_private_student_id: 'รหัสนักศึกษานี้มีในทะเบียนแล้ว',
  uq_member_contact_kind: 'มีช่องทางติดต่อประเภทนี้แล้ว',
  ex_member_position_period: 'สมาชิกคนนี้มีตำแหน่งนี้ในช่วงเวลาดังกล่าวแล้ว',
  ex_member_primary_period: 'สมาชิกคนนี้มีตำแหน่งหลักในช่วงเวลาดังกล่าวแล้ว — ตั้งเป็นตำแหน่งรองแทน',
  ex_term_overlap: 'ช่วงวันที่ทับกับวาระอื่น',
  uq_academic_terms_current: 'มีวาระปัจจุบันได้เพียงวาระเดียว',
  uq_user_role_grants_live: 'มีสิทธิ์นี้ในขอบเขตเดียวกันอยู่แล้ว',
  uq_invitations_live: 'สมาชิกนี้มีคำเชิญที่รอตอบรับอยู่แล้ว',
  chk_appointment_dates: 'วันสิ้นสุดต้องอยู่หลังวันเริ่ม',
  chk_term_dates: 'วันสิ้นสุดต้องอยู่หลังวันเริ่ม',
  chk_position_department: 'ตำแหน่งระดับที่ปรึกษา/บริหารต้องไม่มีฝ่าย และตำแหน่งอื่นต้องมีฝ่าย',
  faculties_code_key: 'รหัสคณะนี้มีแล้ว',
  departments_code_key: 'รหัสฝ่ายนี้มีแล้ว',
  positions_code_key: 'รหัสตำแหน่งนี้มีแล้ว',
  skills_code_key: 'รหัสทักษะนี้มีแล้ว',
  uq_skill_category_name: 'มีทักษะชื่อนี้ในหมวดนี้แล้ว',
  academic_terms_code_key: 'รหัสวาระนี้มีแล้ว',
};

interface PgLikeError {
  code?: string;
  message?: string;
  constraint_name?: string;
  constraint?: string;
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof HttpError) {
    const code = err.status === 401 ? 'UNAUTHENTICATED' : err.status === 403 ? 'FORBIDDEN' : err.status === 404 ? 'NOT_FOUND' : 'ERROR';
    return new ApiError(err.status, code, err.message);
  }
  const pg = err as PgLikeError;
  const mapped = pg?.code ? PG_MAP[pg.code] : undefined;
  if (mapped) {
    const [status, code, generic] = mapped;
    const constraint = pg.constraint_name ?? pg.constraint;
    // Our own RPC messages (42501/KK***) are written for end users; PostgreSQL's built-in
    // texts (constraint names, "permission denied for table …") are not shown.
    const own = generic === null && pg.message && !/^(permission denied|new row violates)/i.test(pg.message);
    const message =
      (constraint && CONSTRAINT_HINT[constraint]) ||
      (own ? pg.message : generic) ||
      (status === 403 ? 'คุณไม่มีสิทธิ์ทำรายการนี้' : 'เกิดข้อผิดพลาด');
    return new ApiError(status, code, message!);
  }
  return new ApiError(500, 'INTERNAL', 'เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่ภายหลัง');
}

/** Security telemetry for denials: written outside the rolled-back request transaction. */
async function recordDenied(req: Request, code: string) {
  try {
    const actor = req.identity?.id ?? null;
    const exists = actor ? (await sql`select 1 from auth.users where id = ${actor}`).length > 0 : false;
    await sql`
      insert into public.audit_logs (actor_user_id, action, entity_type, outcome, request_id, metadata)
      values (${exists ? actor : null}, 'access.denied', 'route', 'DENIED', ${req.requestId ?? 'unknown'},
              ${sql.json({ method: req.method, route: (req.baseUrl + (req.route?.path ?? '')).slice(0, 120), code })})`;
  } catch {
    /* telemetry must never break the response */
  }
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const apiError = toApiError(err);
  if (apiError.status >= 500) {
    // Log the class of failure only; never request bodies, tokens or row values.
    console.error(`[${req.requestId}] ${req.method} ${req.baseUrl}${req.route?.path ?? ''}:`, (err as Error)?.message);
  }
  if (apiError.status === 403) void recordDenied(req, apiError.code);
  res.status(apiError.status).json({
    error: { code: apiError.code, message: apiError.message, fieldErrors: apiError.fieldErrors },
    requestId: req.requestId,
  });
}

// ── Tiny in-memory rate limiter (per signed-in user, else per IP; per bucket). ──
// Keyed by user when there is one: members often share a campus NAT address, and one busy
// sender must not lock out everyone behind it. Good enough for a single instance.
const buckets = new Map<string, { count: number; reset: number }>();
export function rateLimit(bucket: string, max: number, windowMs: number) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = `${bucket}:${req.identity?.id ? `u:${req.identity.id}` : `ip:${req.ip}`}`;
    const now = Date.now();
    const entry = buckets.get(key);
    if (!entry || entry.reset < now) {
      buckets.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > max) return next(new ApiError(429, 'RATE_LIMITED', 'ส่งคำขอบ่อยเกินไป กรุณารอสักครู่'));
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
}, 60_000).unref();

/**
 * A jsonb parameter. Never bind JSON.stringify(...) to a `::jsonb` placeholder: postgres.js
 * serializes jsonb parameters itself, so a pre-stringified value arrives as a jsonb *string*.
 */
export const jb = (value: unknown) => sql.json(value as Parameters<typeof sql.json>[0]);
