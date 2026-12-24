/**
 * LOCAL ONLY — runs the full app against the embedded PostgreSQL with synthetic demo users.
 * No Supabase project, Google account or real member data is involved.
 *
 *   npm run dev:local            start DB (if needed) + app on http://localhost:8090
 *   npm run dev:local -- reset   wipe the local DB first
 *
 * Sign in on the login page with one of the demo accounts (local sign-in panel).
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import webpush from 'web-push';
import { startLocalDb } from './local-pg';

const args = new Set(process.argv.slice(2));
const db = await startLocalDb({ reset: args.has('reset'), demo: args.has('demo') });

// Local Web Push keys, generated once and kept in the git-ignored .local/ folder.
const vapidFile = '.local/vapid.json';
if (!fs.existsSync(vapidFile)) {
  fs.mkdirSync('.local', { recursive: true });
  fs.writeFileSync(vapidFile, JSON.stringify(webpush.generateVAPIDKeys()));
}
const vapid = JSON.parse(fs.readFileSync(vapidFile, 'utf8')) as { publicKey: string; privateKey: string };

// Local-only values. They override .env because dotenv never replaces variables already set.
const fakeSupabase = 'http://127.0.0.1:54321';
Object.assign(process.env, {
  DATABASE_URL: db.url,
  VITE_SUPABASE_URL: fakeSupabase,
  VITE_SUPABASE_ANON_KEY: 'local-anon-key-not-a-secret',
  SUPABASE_JWT_SECRET: process.env.LOCAL_JWT_SECRET || randomBytes(32).toString('hex'),
  SUPABASE_SERVICE_ROLE_KEY: '',
  KKU_LOCAL_AUTH: '1',
  VITE_LOCAL_AUTH: '1',
  ALLOWED_EMAIL_DOMAINS: 'demo.kku-startup.test',
  STORAGE_DRIVER: 'local',
  STORAGE_LOCAL_DIR: '.local/storage',
  BOOTSTRAP_ADMIN_EMAIL: '',
  PUBLIC_ORIGIN: '',
  PORT: process.env.LOCAL_APP_PORT || '8090',
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: 'mailto:webpush@kku-startup.local',
});

const stop = async () => {
  await db.stop().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

await import('../server/index');
