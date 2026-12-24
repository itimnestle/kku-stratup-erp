import './env';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { attachUser, HttpError } from './auth';
import { sql } from './db';
import { env } from './env';
import { createV1, securityHeaders, syncAppConfig } from './p1/index';
import { startNotificationDispatcher } from './p1/push';
import { api } from './routes/index';

const isProduction =
  process.argv.includes('--production') || process.env.NODE_ENV === 'production';
const root = path.resolve(import.meta.dirname, '..');

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);

app.set('trust proxy', 'loopback');
app.use(securityHeaders(isProduction));
// Phase 1 API first, so the legacy /api router never sees /api/v1 requests.
app.use('/api/v1', createV1(isProduction));
app.use('/api', express.json({ limit: '100kb' }), attachUser, api);

if (isProduction) {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    throw new Error('dist/ not found — run `npm run build` first.');
  }
  app.get(['/sw.js', '/manifest.webmanifest', '/offline.html'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache');
    if (req.path === '/manifest.webmanifest') res.type('application/manifest+json');
    next();
  });
  app.use(
    express.static(dist, {
      index: false,
      maxAge: '1h',
      setHeaders: (res, file) => {
        const name = path.basename(file);
        if (/^(sw\.js|manifest\.webmanifest|offline\.html)$/.test(name)) res.setHeader('Cache-Control', 'no-cache');
        // Vite's content-hashed bundles (assets/name-HASH.js|css) never change.
        else if (/[\\/]assets[\\/][^\\/]+-[A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(file)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    appType: 'spa',
    server: {
      middlewareMode: true,
      // Attach the HMR websocket to our own HTTP server so everything runs on one port.
      hmr: process.env.DISABLE_HMR !== 'true',
      ws: process.env.DISABLE_HMR === 'true' ? false : { server },
    },
  });
  app.use(vite.middlewares);
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Postgres constraint violations → 400 instead of 500.
  const code = (err as { code?: string })?.code;
  if (code === '23514' || code === '23502' || code === '22001') {
    res.status(400).json({ error: 'ข้อมูลไม่ถูกต้องตามเงื่อนไขของระบบ' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

await syncAppConfig();
await startNotificationDispatcher();

server.listen(env.port, '0.0.0.0', () => {
  console.log(
    `KKU Startup ${isProduction ? '(production)' : '(dev)'} → http://localhost:${env.port}`
  );
});

const shutdown = () => {
  server.close();
  void sql.end({ timeout: 5 }).finally(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
