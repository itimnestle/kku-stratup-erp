import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Profile } from '../shared/erp';
import { get } from './api';
import { auth } from './supabase';

interface SessionValue {
  ready: boolean;
  signedIn: boolean;
  profile: Profile | null;
  profileError: string | null;
  isCommittee: boolean;
  isAdmin: boolean;
  isActive: boolean;
  refreshProfile: () => Promise<void>;
  setProfile: (p: Profile) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    let active = true;
    void auth.getSession().then(({ data }) => {
      if (!active) return;
      setUserId(data.session?.user.id ?? null);
      setAuthReady(true);
    });
    const { data } = auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      setProfile(await get<Profile>('/me'));
      setProfileError(null);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'โหลดข้อมูลสมาชิกไม่สำเร็จ');
    } finally {
      setProfileReady(true);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!userId) {
      setProfile(null);
      setProfileReady(true);
      return;
    }
    setProfileReady(false);
    void refreshProfile();
  }, [authReady, userId, refreshProfile]);

  const value = useMemo<SessionValue>(() => {
    const isActive = profile?.status === 'active';
    return {
      ready: authReady && profileReady,
      signedIn: Boolean(userId),
      profile,
      profileError,
      isActive,
      isAdmin: isActive && profile?.role === 'admin',
      isCommittee: isActive && (profile?.role === 'admin' || profile?.role === 'committee'),
      refreshProfile,
      setProfile,
    };
  }, [authReady, profileReady, userId, profile, profileError, refreshProfile]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession outside SessionProvider');
  return ctx;
}
