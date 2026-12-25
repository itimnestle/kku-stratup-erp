import { Router, type Request } from 'express';
import { ApiError, h, ok, rateLimit, withActor, withAnon } from '../core';
import { uuidParam } from '../input';
import { photoStore } from '../storage';

export const cards = Router();

const TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;

// Scans come in bursts (an event, one venue Wi-Fi or a carrier NAT shares one address), so the
// per-address limit is generous; Vercel's CDN absorbs repeat scans before they reach the function.
// Vercel-CDN-Cache-Control is read (and stripped) by Vercel's edge only; browsers keep their own policy.
// A voided card or hidden photo stops being served within max-age + stale-while-revalidate.
const CARD_CDN_CACHE = 'max-age=30, stale-while-revalidate=60';
const PHOTO_CDN_CACHE = 'max-age=300, stale-while-revalidate=60';

/** Same 404 for a malformed, unknown or replaced token: a scan learns nothing about other cards. */
function tokenParam(req: Request): string {
  const token = String(req.params.token ?? '');
  if (!TOKEN_RE.test(token)) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบบัตรนี้ หรือบัตรถูกออกใหม่แล้ว');
  return token;
}

// ── Public: what a scan of the card QR shows (no sign-in) ──
cards.get(
  '/public/cards/:token',
  rateLimit('public-card', 600, 60_000),
  h(async (req, res) => {
    const token = tokenParam(req);
    const card = await withAnon(req, async (tx) => (await tx`select app_public.card(${token}) as c`)[0].c);
    if (!card) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบบัตรนี้ หรือบัตรถูกออกใหม่แล้ว');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Vercel-CDN-Cache-Control', CARD_CDN_CACHE);
    ok(res, card);
  })
);

cards.get(
  '/public/cards/:token/photo',
  rateLimit('public-card-photo', 600, 60_000),
  h(async (req, res) => {
    const token = tokenParam(req);
    const key = await withAnon(req, async (tx) => (await tx`select app_public.card_photo(${token}) as k`)[0].k as string | null);
    const data = key ? await photoStore.get(key) : null;
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบรูป');
    res.setHeader('Content-Type', 'image/webp');
    // Short and private: a replaced card or a hidden photo stops showing within minutes.
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Vercel-CDN-Cache-Control', PHOTO_CDN_CACHE);
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.send(data);
  })
);

// ── Signed in: the holder (or an admin in scope) gets the QR token, or issues a new one ──
cards.get(
  '/members/:id/card',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    ok(res, await withActor(req, async (tx) => (await tx`select app.card_token(${id}::uuid, false) as c`)[0].c));
  })
);

cards.post(
  '/members/:id/card/rotate',
  rateLimit('card-rotate', 10, 10 * 60_000),
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    ok(res, await withActor(req, async (tx) => (await tx`select app.card_token(${id}::uuid, true) as c`)[0].c));
  })
);
