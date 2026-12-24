/**
 * Vercel entry: the Phase 1 API (/api/v1) as one serverless function.
 * The SPA is served as static files from dist/. Legacy /api modules, the push dispatcher and
 * long-lived streams are not part of this entry (see docs in vercel.json / README).
 * Bundled to api/index.mjs by `npm run build:vercel`; packages stay external so Vercel
 * installs native modules (sharp) for Linux itself.
 */
import express, { type Request, type Response } from 'express';
import { createV1, securityHeaders } from './p1/index';

const app = express();
app.disable('x-powered-by');
// Vercel's edge sets X-Forwarded-For; the rate limiter keys on the client address.
app.set('trust proxy', true);
app.use(securityHeaders(true));
app.use('/api/v1', createV1(true));
app.use((_req: Request, res: Response) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'ไม่พบ API นี้' } }));

export default app;
