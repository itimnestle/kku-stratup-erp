import { useCallback, useEffect, useRef, useState } from 'react';
import { blobUrl, currentPhotoRevision, get, messageOf, V1_PHOTO_CHANGED, v1Page, type Page } from './api';

/*
 * Screen cache (memory only): revisiting a tab shows the last result at once and refreshes it in
 * the background, the way installed apps feel. Cleared on sign-out and when the user changes.
 * Pull-to-refresh dispatches V1_REFRESH, which every mounted resource answers with a reload.
 */
const CACHE_MAX = 80;
const screenCache = new Map<string, unknown>();
export const V1_REFRESH = 'v1:refresh';

function cacheGet<T>(key: string | null): T | null {
  if (!key || !screenCache.has(key)) return null;
  const v = screenCache.get(key) as T;
  screenCache.delete(key); // keep most-recent last
  screenCache.set(key, v);
  return v;
}
function cachePut(key: string, value: unknown) {
  screenCache.delete(key);
  screenCache.set(key, value);
  while (screenCache.size > CACHE_MAX) screenCache.delete(screenCache.keys().next().value as string);
}
export function clearV1Cache() {
  screenCache.clear();
}

/** Ask every mounted resource to reload; resolves when they have all settled (for the pull indicator). */
export function refreshAll(): Promise<void> {
  const pending: Promise<unknown>[] = [];
  window.dispatchEvent(new CustomEvent(V1_REFRESH, { detail: pending }));
  return Promise.allSettled(pending).then(() => undefined);
}

function useRefreshListener(reload: () => Promise<void>, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const on = (e: Event) => {
      const list = (e as CustomEvent<Promise<unknown>[]>).detail;
      const p = reload();
      if (Array.isArray(list)) list.push(p);
    };
    window.addEventListener(V1_REFRESH, on);
    return () => window.removeEventListener(V1_REFRESH, on);
  }, [reload, enabled]);
}

/** GET a /api/v1 resource (unwrapped `data`), with reload and local replacement. */
export function useV1<T>(path: string | null) {
  const key = path ? `v1:${path}` : null;
  const [data, setDataState] = useState<T | null>(() => cacheGet<T>(key));
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(() => (cacheGet(key) !== null ? 200 : null));
  const [loading, setLoading] = useState(Boolean(path));
  const latest = useRef(path);
  latest.current = path;

  // A new path shows its cached copy (if any) straight away instead of the previous path's data.
  const shown = useRef(key);
  if (shown.current !== key) {
    shown.current = key;
    const cached = cacheGet<T>(key);
    if (cached !== null) {
      setDataState(cached);
      setStatus(200);
    }
  }

  const setData = useCallback(
    (next: T | null | ((prev: T | null) => T | null)) => {
      setDataState((prev) => {
        const value = typeof next === 'function' ? (next as (p: T | null) => T | null)(prev) : next;
        if (key && value !== null) cachePut(key, value);
        return value;
      });
    },
    [key]
  );

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const next = await get<T>(path);
      if (latest.current === path) {
        cachePut(`v1:${path}`, next);
        setDataState(next);
        setError(null);
        setStatus(200);
      }
    } catch (e) {
      if (latest.current === path) {
        setError(messageOf(e));
        setStatus((e as { status?: number }).status ?? 0);
      }
    } finally {
      if (latest.current === path) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);
  useRefreshListener(reload, Boolean(path));

  return { data, error, status, loading, reload, setData };
}

/** Paged list endpoint: keeps `pagination` alongside the rows. */
export function useV1Page<T>(path: string | null) {
  const key = path ? `page:${path}` : null;
  const [page, setPage] = useState<Page<T> | null>(() => cacheGet<Page<T>>(key));
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const latest = useRef(path);
  latest.current = path;

  const shown = useRef(key);
  if (shown.current !== key) {
    shown.current = key;
    const cached = cacheGet<Page<T>>(key);
    if (cached !== null) setPage(cached);
  }

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const next = await v1Page<T>(path);
      if (latest.current === path) {
        cachePut(`page:${path}`, next);
        setPage(next);
        setError(null);
        setStatus(200);
      }
    } catch (e) {
      if (latest.current === path) {
        setError(messageOf(e));
        setStatus((e as { status?: number }).status ?? 0);
      }
    } finally {
      if (latest.current === path) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);
  useRefreshListener(reload, Boolean(path));

  return { rows: page?.data ?? [], pagination: page?.pagination ?? null, error, status, loading, reload };
}

/** Member photo through the authorized proxy (an <img> cannot send the Bearer token). */
export function usePhoto(memberId: string | null | undefined, enabled = true, bust = 0): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const [revision, setRevision] = useState(currentPhotoRevision);
  useEffect(() => {
    const onChange = () => setRevision(currentPhotoRevision());
    window.addEventListener(V1_PHOTO_CHANGED, onChange);
    return () => window.removeEventListener(V1_PHOTO_CHANGED, onChange);
  }, []);
  useEffect(() => {
    if (!memberId || !enabled) {
      setUrl(null);
      return;
    }
    let alive = true;
    let current: string | null = null;
    void blobUrl(`/members/${memberId}/photo`).then((u) => {
      current = u;
      if (alive) setUrl(u);
      else if (u) URL.revokeObjectURL(u);
    }).catch(() => alive && setUrl(null));
    return () => {
      alive = false;
      if (current) URL.revokeObjectURL(current);
    };
  }, [memberId, enabled, bust, revision]);
  return url;
}

/** Debounced value for search boxes. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Query-string state that survives reloads and back/forward (filters, page, tab). */
export function useQueryState(key: string, fallback = ''): [string, (v: string) => void] {
  const read = () => new URLSearchParams(window.location.search).get(key) ?? fallback;
  const [value, setValue] = useState(read);
  useEffect(() => {
    const onPop = () => setValue(read());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (v: string) => {
      const params = new URLSearchParams(window.location.search);
      if (v && v !== fallback) params.set(key, v);
      else params.delete(key);
      const qs = params.toString();
      window.history.replaceState(window.history.state, '', window.location.pathname + (qs ? `?${qs}` : ''));
      setValue(v);
    },
    [key, fallback]
  );
  return [value, set];
}
