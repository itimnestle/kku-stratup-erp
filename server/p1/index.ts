import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { sql } from '../db';
import { env } from '../env';
import { ApiError, errorHandler, identify, requestContext } from './core';
import { devAuth, localAuthAllowed } from './dev';
import { admin } from './routes/admin';
import { cards } from './routes/cards';
import { orgShare } from './routes/orgShare';
import { directory } from './routes/directory';
import { imports } from './routes/imports';
import { me } from './routes/me';
import { members } from './routes/members';
import { notifications } from './routes/notifications';
import { organization } from './routes/organization';

/** Phase 1 API, mounted at /api/v1 (ADR-003: legacy /api stays untouched). */
export function createV1(isProduction: boolean): Router {
  const v1 = Router();
  v1.use(requestContext);
  v1.use(express.json({ limit: '256kb' }));
  if (localAuthAllowed(isProduction)) {
    console.warn('⚠  KKU_LOCAL_AUTH: /api/v1/dev/login is enabled (local synthetic users only).');
    v1.use(devAuth);
  }
  v1.use(identify);
  v1.use(me, members, organization, directory, admin, imports, notifications, cards, orgShare);
  v1.use((_req: Request, _res: Response, next: NextFunction) => next(new ApiError(404, 'NOT_FOUND', 'ไม่พบ API นี้')));
  v1.use(errorHandler);
  return v1;
}

/**
 * Keeps app.config.allowed_email_domains in step with ALLOWED_EMAIL_DOMAINS. Runs as the
 * server's owner connection at startup; an unset env leaves the stored value alone.
 */
export async function syncAppConfig(): Promise<void> {
  if (!process.env.ALLOWED_EMAIL_DOMAINS) return;
  try {
    await sql`
      insert into app.config (key, value) values ('allowed_email_domains', ${env.allowedEmailDomains.join(',')})
      on conflict (key) do update set value = excluded.value`;
  } catch (err) {
    console.warn('Could not sync app.config (migrations applied?):', (err as Error).message);
  }
}

/** Baseline security headers for every response. */
export function securityHeaders(isProduction: boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    // Public token pages (/c/<token> cards, /o/<token> shared org chart): the token is the whole
    // secret, so never send it on and keep it out of search.
    const card = req.path.startsWith('/c/') || req.path.startsWith('/o/');
    res.setHeader('Referrer-Policy', card ? 'no-referrer' : 'strict-origin-when-cross-origin');
    if (card) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com",
          "img-src 'self' data: blob: https://*.googleusercontent.com",
          // The service worker caches Google Fonts with fetch(), which connect-src governs.
          `connect-src 'self' ${env.supabaseUrl} https://fonts.googleapis.com https://fonts.gstatic.com`,
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "object-src 'none'",
        ].join('; ')
      );
    }
    next();
  };
}
