import dotenv from 'dotenv';

// .env.local wins over .env (dotenv never overrides already-set vars).
dotenv.config({ path: '.env.local', quiet: true });
dotenv.config({ path: '.env', quiet: true });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env and fill it in.`
    );
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT || 8080),
  databaseUrl: required('DATABASE_URL'),
  supabaseUrl: required('VITE_SUPABASE_URL').replace(/\/+$/, ''),
  supabaseAnonKey: required('VITE_SUPABASE_ANON_KEY'),
  // Only needed for projects still signing tokens with the legacy HS256 secret.
  supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET?.trim() || '',
  // Legacy modules only (pre-Phase-1 `profiles.role`). Comma-separated verified Google
  // accounts that are always legacy admins. No default: nothing is hard-coded.
  bootstrapAdminEmails: (process.env.BOOTSTRAP_ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  // Phase 1: verified emails on these domains may sign in and wait for an invitation/link.
  // Everyone else needs an invitation. Comma-separated, e.g. "kkumail.com,kku.ac.th".
  allowedEmailDomains: (process.env.ALLOWED_EMAIL_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)),
  // Public origin used to build invitation links (no trailing slash).
  publicOrigin: (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
  // Profile photos: "local" (dev/test, files under STORAGE_LOCAL_DIR) or "supabase"
  // (private bucket, needs SUPABASE_SERVICE_ROLE_KEY on the server only).
  storageDriver: (process.env.STORAGE_DRIVER || 'local') as 'local' | 'supabase',
  storageLocalDir: process.env.STORAGE_LOCAL_DIR || '.local/storage',
  storageBucket: process.env.STORAGE_BUCKET || 'member-avatars',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '',
  // LOCAL ONLY: enables /api/v1/dev/login for synthetic demo identities. Refused unless the
  // database is on localhost and the server is not in production (see server/p1/dev.ts).
  localAuth: process.env.KKU_LOCAL_AUTH === '1',
  // Web Push (VAPID). Both keys unset → push is off; the in-app inbox still works.
  // Generate once with `npm run push:keys`. The private key stays on the server only.
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY?.trim() || '',
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY?.trim() || '',
  // Contact for push services: "mailto:…" or an https URL you control.
  vapidSubject:
    process.env.VAPID_SUBJECT?.trim() ||
    (/^https:\/\//.test(process.env.PUBLIC_ORIGIN || '') ? (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, '') : 'mailto:webpush@kku-startup.local'),
};
