import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth } from '../lib/supabase';
import type { Permission } from '../shared/p1';
import { get, messageOf, V1Error } from './api';
import type { SessionData } from './types';
import { clearV1Cache } from './hooks';

/**
 * Phase 1 session: the Supabase identity plus what /api/v1/session says this person may do.
 * Permissions here only shape the UI; every request is authorized again by the database.
 */
export type AccessState = 'signed-out' | 'loading' | 'error' | 'denied' | 'pending' | 'blocked' | 'no-access' | 'active';

interface P1SessionValue {
  state: AccessState;
  data: SessionData | null;
  error: string | null;
  userEmail: string | null;
  can: (p: Permission) => boolean;
  canAny: (...p: Permission[]) => boolean;
  canOrg: (p: Permission) => boolean;
  /** Holds a system-admin role (SUPER_ADMIN or MEMBER_ADMIN). UI only: decides who sees the dashboard. */
  isAdmin: boolean;
  refresh: () => Promise<void>;
}

const ADMIN_ROLES = new Set<string>(['SUPER_ADMIN', 'MEMBER_ADMIN']);

const Ctx = createContext<P1SessionValue | null>(null);

export function P1SessionProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(!auth);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [data, setData] = useState<SessionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let alive = true;
    void auth.getSession().then(({ data: s }) => {
      if (!alive) return;
      setUserId(s.session?.user.id ?? null);
      setUserEmail(s.session?.user.email ?? null);
      setAuthReady(true);
    });
    const { data: sub } = auth.onAuthStateChange((_e, s) => {
      setUserId(s?.user.id ?? null);
      setUserEmail(s?.user.email ?? null);
      setAuthReady(true);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      setData(await get<SessionData>('/session'));
      setError(null);
    } catch (e) {
      setData(null);
      setError(e instanceof V1Error && e.status === 401 ? null : messageOf(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    clearV1Cache(); // never show one person's cached screens to another
    if (!userId) {
      setData(null);
      setLoaded(true);
      return;
    }
    setLoaded(false);
    void refresh();
  }, [authReady, userId, refresh]);

  const value = useMemo<P1SessionValue>(() => {
    const perms = new Set(data?.access.permissions ?? []);
    const org = new Set(data?.access.orgPermissions ?? []);
    let state: AccessState;
    if (!authReady || (userId && !loaded)) state = 'loading';
    else if (!userId) state = 'signed-out';
    else if (error) state = 'error';
    else if (!data) state = 'signed-out';
    else if (data.account.status === 'DENIED') state = 'denied';
    else if (data.account.status === 'BLOCKED' || data.account.status === 'REVOKED') state = 'blocked';
    else if (data.account.status === 'PENDING' || !data.access.active) state = 'pending';
    else if (perms.size === 0) state = 'no-access';
    else state = 'active';
    return {
      state,
      data,
      error,
      userEmail,
      can: (p) => perms.has(p),
      canAny: (...ps) => ps.some((p) => perms.has(p)),
      canOrg: (p) => org.has(p),
      isAdmin: (data?.access.grants ?? []).some((g) => ADMIN_ROLES.has(g.role)),
      refresh,
    };
  }, [authReady, userId, loaded, data, error, userEmail, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useP1(): P1SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useP1 outside P1SessionProvider');
  return v;
}
