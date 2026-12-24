import { Router, type Request } from 'express';
import { ApiError, h, ok, rateLimit, withAnon } from '../core';
import { uuidParam } from '../input';
import { photoStore } from '../storage';

/** Time-limited public view of the org chart (/o/<token>); expiry is enforced in the database. */
export const orgShare = Router();

const TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
const GONE = 'ลิงก์นี้หมดอายุหรือถูกยกเลิกแล้ว';

function tokenParam(req: Request): string {
  const token = String(req.params.token ?? '');
  if (!TOKEN_RE.test(token)) throw new ApiError(404, 'NOT_FOUND', GONE);
  return token;
}

orgShare.get(
  '/public/org/:token',
  rateLimit('public-org', 60, 60_000),
  h(async (req, res) => {
    const token = tokenParam(req);
    const chart = await withAnon(req, async (tx) => (await tx`select app_public.org_chart(${token}) as c`)[0].c);
    if (!chart) throw new ApiError(404, 'NOT_FOUND', GONE);
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    ok(res, chart);
  })
);

orgShare.get(
  '/public/org/:token/photo/:appointmentId',
  rateLimit('public-org-photo', 240, 60_000),
  h(async (req, res) => {
    const token = tokenParam(req);
    const appointment = uuidParam(req.params.appointmentId);
    const key = await withAnon(req, async (tx) => (await tx`select app_public.org_photo(${token}, ${appointment}::uuid) as k`)[0].k as string | null);
    const data = key ? await photoStore.get(key) : null;
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบรูป');
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.send(data);
  })
);
