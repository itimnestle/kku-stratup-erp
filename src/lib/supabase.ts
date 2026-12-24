import { GoTrueClient } from '@supabase/auth-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '');
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Set when the build has no Supabase settings; the app shows it instead of crashing on import. */
export const authConfigError =
  !supabaseUrl || !supabaseAnonKey
    ? 'ยังไม่ได้ตั้งค่า VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY ในไฟล์ .env'
    : null;

const projectRef = supabaseUrl ? new URL(supabaseUrl).hostname.split('.')[0] : 'local';
/** Where GoTrueClient persists the session (also used by the LOCAL-only demo sign-in). */
export const authStorageKey = `sb-${projectRef}-auth-token`;

/**
 * Supabase Auth only. All data goes through our own /api server, so the full
 * supabase-js client (realtime, storage, PostgREST) is not shipped to the browser.
 * The storage key matches supabase-js so existing sessions carry over.
 */
export const auth: GoTrueClient | null = authConfigError
  ? null
  : new GoTrueClient({
      url: `${supabaseUrl}/auth/v1`,
      headers: { apikey: supabaseAnonKey!, Authorization: `Bearer ${supabaseAnonKey}` },
      storageKey: authStorageKey,
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    });

function requireAuth(): GoTrueClient {
  if (!auth) throw new Error(authConfigError ?? 'Auth not configured');
  return auth;
}

export async function signInWithGoogle(): Promise<void> {
  const { error } = await requireAuth().signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + window.location.pathname,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

/**
 * Sign out of this device. `scope: 'local'` clears the stored session before the revoke
 * request is sent, so an offline phone or an unreachable auth server can never leave the
 * person stuck signed in (the default `global` scope keeps the session when the request fails).
 */
export async function signOutUser(): Promise<void> {
  const client = requireAuth();
  try {
    await client.signOut({ scope: 'local' });
  } catch {
    /* the session is already gone; the revoke request is best effort */
  }
  // Belt and braces: if the client could not clear storage, drop the session ourselves.
  if (localStorage.getItem(authStorageKey)) {
    localStorage.removeItem(authStorageKey);
    window.location.replace('/');
  }
}

export async function getAccessToken(): Promise<string | null> {
  if (!auth) return null;
  const { data } = await auth.getSession();
  return data.session?.access_token ?? null;
}
