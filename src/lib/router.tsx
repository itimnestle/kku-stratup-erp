import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

/** forward = a new screen was pushed; back = history pop; replace = same place, new address. */
export type NavDirection = 'forward' | 'back' | 'replace';

interface RouterValue {
  path: string;
  direction: NavDirection;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterValue>({ path: '/', direction: 'replace', navigate: () => {} });

/*
 * Scroll positions per history entry, so "back" lands where you left the list (like a native
 * app's navigation stack). Each entry carries a small key in history.state; positions stay in memory.
 */
const scrollByKey = new Map<string, number>();
/** How many in-app screens sit below the current one (approximate; resets on reload). */
let depth = 0;
/** True when "back" stays inside the app, so a back button can pop history like a native stack. */
export function canGoBack(): boolean {
  return depth > 0;
}
let keySeq = 0;
const newKey = () => `${Date.now().toString(36)}-${(keySeq++).toString(36)}`;
function entryKey(): string {
  const k = (window.history.state as { k?: string } | null)?.k;
  if (k) return k;
  const fresh = newKey();
  window.history.replaceState({ ...(window.history.state ?? {}), k: fresh }, '');
  return fresh;
}

/** Restore after the next screen has rendered; retries briefly while lazy content grows the page. */
function restoreScroll(y: number) {
  let tries = 0;
  const step = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max >= y - 4 || tries++ > 20) window.scrollTo(0, Math.min(y, Math.max(0, max)));
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ path: string; direction: NavDirection }>(() => ({
    path: window.location.pathname,
    direction: 'replace',
  }));

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    let current = entryKey();
    const onPop = () => {
      scrollByKey.set(current, window.scrollY);
      depth = Math.max(0, depth - 1);
      current = entryKey();
      const y = scrollByKey.get(current) ?? 0;
      startTransition(() => setState({ path: window.location.pathname, direction: 'back' }));
      restoreScroll(y);
    };
    // Remember where we are before every push (navigate below) so popping back can restore it.
    const onBeforeNav = () => {
      scrollByKey.set(current, window.scrollY);
    };
    const onPushed = () => {
      current = entryKey();
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener(BEFORE_NAV, onBeforeNav);
    window.addEventListener(AFTER_NAV, onPushed);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener(BEFORE_NAV, onBeforeNav);
      window.removeEventListener(AFTER_NAV, onPushed);
    };
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    if (to === window.location.pathname + window.location.search) return;
    window.dispatchEvent(new Event(BEFORE_NAV));
    if (opts?.replace) window.history.replaceState({ k: newKey() }, '', to);
    else {
      window.history.pushState({ k: newKey() }, '', to);
      depth += 1;
    }
    window.dispatchEvent(new Event(AFTER_NAV));
    const path = window.location.pathname;
    // A transition keeps the current screen on view while the next one (and its code) loads,
    // instead of flashing a blank loading state between tabs.
    startTransition(() => setState({ path, direction: opts?.replace ? 'replace' : 'forward' }));
  }, []);

  // A pushed screen starts at the top once it is actually on view (not while the old one still shows).
  useLayoutEffect(() => {
    if (state.direction !== 'back') window.scrollTo(0, 0);
  }, [state]);

  const value = useMemo(() => ({ ...state, navigate }), [state, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  return useContext(RouterContext);
}

const BEFORE_NAV = 'router:before-nav';
const AFTER_NAV = 'router:after-nav';

/** Matches "/events/:id" style patterns; returns params or null. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

export function Link({
  to,
  children,
  onClick,
  ...rest
}: { to: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { navigate } = useRouter();
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} onClick={handle} {...rest}>
      {children}
    </a>
  );
}

/** Reads a one-shot query flag (e.g. ?new=expense) and removes it from the URL. */
export function takeQueryParam(name: string): string | null {
  const params = new URLSearchParams(window.location.search);
  const value = params.get(name);
  if (value !== null) {
    params.delete(name);
    const qs = params.toString();
    window.history.replaceState(window.history.state, '', window.location.pathname + (qs ? `?${qs}` : ''));
  }
  return value;
}
