import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage, get } from './api';

/** GET a resource, with reload and local replacement after mutations. */
export function useResource<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const latest = useRef(path);
  latest.current = path;

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const next = await get<T>(path);
      if (latest.current === path) {
        setData(next);
        setError(null);
      }
    } catch (e) {
      if (latest.current === path) setError(errorMessage(e));
    } finally {
      if (latest.current === path) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}
