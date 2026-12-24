import { ArrowRight, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getAccessToken } from '../../lib/supabase';
import { useRouter } from '../../lib/router';
import { cx } from '../../ui/primitives';
import { get, post } from '../api';
import { useP1 } from '../session';
import { currentSubscription, disablePush, enablePush, permissionState, pushSupport, syncPush, type PushSupport } from './push';
import { kindIcon, relativeThai, safeLink, type LiveNotification } from './shared';

/**
 * Notifications in the open app: unread count (badge, tab title, app icon), a live stream
 * from the server, prominent banners for new arrivals (with sound and vibration), and this
 * device's Web Push opt-in. When the app is closed, the service worker shows system
 * notifications instead (public/sw.js).
 */
export const V1_NOTIFICATION = 'v1:notification';

interface Summary {
  unread: number;
  pushDevices: number;
  allowed: boolean;
  push: { enabled: boolean; publicKey: string | null };
}

interface DeviceState {
  support: PushSupport;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
}

interface NotificationsValue {
  enabled: boolean;
  unread: number;
  live: boolean;
  serverPush: boolean;
  device: DeviceState;
  lastArrival: number;
  sound: boolean;
  setSound: (on: boolean) => void;
  markRead: (ids?: string[]) => Promise<void>;
  refresh: () => Promise<void>;
  enableDevicePush: () => Promise<NotificationPermission | 'unavailable'>;
  disableDevicePush: () => Promise<void>;
}

const Ctx = createContext<NotificationsValue | null>(null);

const SOUND_KEY = 'kku.notify.sound';
const BASE_TITLE = typeof document !== 'undefined' ? document.title.replace(/^\(\d+\+?\)\s*/, '') : '';

// ── Sound: a short two/three-note chime, louder pattern for important ones ──
let audio: AudioContext | null = null;
function chime(high: boolean) {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const ctx = audio;
    const notes = high ? [880, 1174.66, 1567.98] : [987.77, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(high ? 0.2 : 0.13, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  } catch {
    /* audio is optional */
  }
}

function setIconBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (n > 0) void nav.setAppBadge?.(n)?.catch(() => {});
    else void nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    /* badging is best effort */
  }
}

/** Reads a server-sent-events stream over fetch (so the request can carry the bearer token). */
async function readStream(signal: AbortSignal, onEvent: (event: string, data: unknown) => void): Promise<void> {
  const token = await getAccessToken();
  if (!token) throw new Error('no-session');
  const res = await fetch('/api/v1/notifications/stream', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
    cache: 'no-store',
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    let cut: number;
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      let event = 'message';
      let data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data) continue;
      try {
        onEvent(event, JSON.parse(data));
      } catch {
        /* ignore a malformed event */
      }
    }
  }
}

interface Banner {
  item: LiveNotification;
  shownAt: number;
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { state, data, refresh: refreshSession } = useP1();
  const { path, navigate } = useRouter();
  const enabled = state === 'active' || state === 'pending' || state === 'no-access';
  const userKey = enabled ? (data?.access.account?.memberId ?? 'self') + ':' + state : null;

  const [unread, setUnread] = useState(0);
  const [live, setLive] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [device, setDevice] = useState<DeviceState>(() => ({ support: pushSupport(), permission: permissionState(), subscribed: false }));
  const [banners, setBanners] = useState<Banner[]>([]);
  const [lastArrival, setLastArrival] = useState(0);
  const [sound, setSoundState] = useState(() => (typeof localStorage === 'undefined' ? true : localStorage.getItem(SOUND_KEY) !== 'off'));
  const seen = useRef(new Set<string>());
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const deviceRef = useRef(device);
  deviceRef.current = device;
  const refreshSessionRef = useRef(refreshSession);
  refreshSessionRef.current = refreshSession;

  const setSound = useCallback((on: boolean) => {
    setSoundState(on);
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    if (on) chime(false);
  }, []);

  const refreshDevice = useCallback(async () => {
    const sub = await currentSubscription().catch(() => null);
    setDevice({ support: pushSupport(), permission: permissionState(), subscribed: Boolean(sub) && permissionState() === 'granted' });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const s = await get<Summary>('/notifications/summary');
      setSummary(s);
      setUnread(s.unread);
    } catch {
      /* keep the last known count */
    }
  }, []);

  const dismiss = useCallback((id: string) => setBanners((list) => list.filter((b) => b.item.id !== id)), []);

  const arrive = useCallback((n: LiveNotification) => {
    if (!n?.id || seen.current.has(n.id)) return;
    seen.current.add(n.id);
    setUnread(typeof n.unread === 'number' ? n.unread : (u) => u + 1);
    setLastArrival(Date.now());
    window.dispatchEvent(new CustomEvent(V1_NOTIFICATION, { detail: n }));
    // Access may have changed (account ready, new role, appointment): reload what the menus show.
    if (/^(account|role|appointment|member\.status)\b/.test(n.kind)) void refreshSessionRef.current();
    const high = n.priority === 'HIGH';
    if (document.visibilityState === 'visible') {
      setBanners((list) => [{ item: n, shownAt: Date.now() }, ...list.filter((b) => b.item.id !== n.id)].slice(0, 3));
      if (soundRef.current) chime(high);
      try {
        navigator.vibrate?.(high ? [180, 80, 180, 80, 260] : [120, 60, 120]);
      } catch {
        /* not supported */
      }
    } else if (permissionState() === 'granted' && !deviceRef.current.subscribed) {
      // Tab in the background and no push on this device: show a system notification ourselves.
      void navigator.serviceWorker?.getRegistration().then((reg) =>
        reg?.showNotification(n.title, {
          body: n.body ?? '',
          icon: '/pwa/icon-192.png',
          badge: '/pwa/badge-96.png',
          tag: n.id,
          requireInteraction: high,
          data: { id: n.id, link: safeLink(n.link) },
        })
      );
    }
  }, []);

  // Start: summary, device state, and silent re-registration of this device's push.
  useEffect(() => {
    if (!userKey) {
      setUnread(0);
      setSummary(null);
      setBanners([]);
      return;
    }
    let alive = true;
    void (async () => {
      const s = await get<Summary>('/notifications/summary').catch(() => null);
      if (!alive || !s) return;
      setSummary(s);
      setUnread(s.unread);
      if (s.push.enabled) await syncPush(s.push.publicKey);
      if (alive) await refreshDevice();
    })();
    return () => {
      alive = false;
    };
  }, [userKey, refreshDevice]);

  // Live stream with reconnect/backoff; polling covers the gaps.
  useEffect(() => {
    if (!userKey) return;
    let stopped = false;
    let ctrl = new AbortController();
    let attempt = 0;
    let wake: (() => void) | null = null;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void refresh();
      wake?.();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    void (async () => {
      while (!stopped) {
        ctrl = new AbortController();
        try {
          await readStream(ctrl.signal, (event, payload) => {
            const p = payload as Partial<LiveNotification> & { unread?: number };
            if (event === 'ready') {
              attempt = 0;
              setLive(true);
              if (typeof p.unread === 'number') setUnread(p.unread);
            } else if (event === 'notification') arrive(p as LiveNotification);
            else if (event === 'unread' && typeof p.unread === 'number') setUnread(p.unread);
          });
        } catch {
          /* reconnect below */
        }
        setLive(false);
        if (stopped) break;
        const delay = Math.min(30_000, 1500 * 2 ** attempt++);
        await new Promise<void>((resolve) => {
          const t = window.setTimeout(resolve, delay);
          wake = () => {
            window.clearTimeout(t);
            resolve();
          };
        });
        wake = null;
      }
    })();
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60_000);
    return () => {
      stopped = true;
      ctrl.abort();
      wake?.();
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [userKey, arrive, refresh]);

  // Messages from the service worker: open a tapped notification, mirror pushes, re-subscribe.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const msg = e.data as { type?: string; url?: string; notification?: LiveNotification };
      if (msg?.type === 'OPEN_NOTIFICATION' && typeof msg.url === 'string' && msg.url.startsWith('/') && !msg.url.startsWith('//')) {
        navigate(msg.url);
      } else if (msg?.type === 'PUSH_RECEIVED' && msg.notification) {
        arrive(msg.notification);
      } else if (msg?.type === 'PUSH_SUBSCRIPTION_CHANGED' && summary?.push.enabled) {
        void syncPush(summary.push.publicKey).then(refreshDevice);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate, arrive, summary, refreshDevice]);

  const markRead = useCallback(async (ids?: string[]) => {
    const res = await post<{ changed: number; unread: number }>('/notifications/read', ids ? { ids } : {});
    setUnread(res.unread);
    if (ids) ids.forEach((id) => setBanners((list) => list.filter((b) => b.item.id !== id)));
    window.dispatchEvent(new CustomEvent(V1_NOTIFICATION, { detail: null }));
  }, []);

  // Opened from a system notification (?n=<id>): mark it read and tidy the address bar.
  useEffect(() => {
    if (!userKey) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('n');
    const source = params.get('source');
    if (!id && !source) return;
    params.delete('n');
    params.delete('source');
    const rest = params.toString();
    window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : ''));
    if (id && /^[0-9a-f-]{36}$/i.test(id)) void markRead([id]).catch(() => {});
  }, [path, userKey, markRead]);

  // Count everywhere: tab title and app icon badge.
  useEffect(() => {
    document.title = unread > 0 ? `(${unread > 99 ? '99+' : unread}) ${BASE_TITLE}` : BASE_TITLE;
    setIconBadge(unread);
  }, [unread]);

  const enableDevicePush = useCallback(async () => {
    if (!summary?.push.enabled || !summary.push.publicKey) return 'unavailable' as const;
    const result = await enablePush(summary.push.publicKey);
    await refreshDevice();
    await refresh();
    return result;
  }, [summary, refreshDevice, refresh]);

  const disableDevicePush = useCallback(async () => {
    await disablePush();
    await refreshDevice();
    await refresh();
  }, [refreshDevice, refresh]);

  const value = useMemo<NotificationsValue>(
    () => ({
      enabled,
      unread,
      live,
      serverPush: Boolean(summary?.push.enabled),
      device,
      lastArrival,
      sound,
      setSound,
      markRead,
      refresh,
      enableDevicePush,
      disableDevicePush,
    }),
    [enabled, unread, live, summary, device, lastArrival, sound, setSound, markRead, refresh, enableDevicePush, disableDevicePush]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {enabled && (
        <Banners
          banners={banners}
          onDismiss={dismiss}
          onOpen={(n) => {
            dismiss(n.id);
            void markRead([n.id]).catch(() => {});
            navigate(safeLink(n.link));
          }}
        />
      )}
    </Ctx.Provider>
  );
}

export function useNotifications(): NotificationsValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useNotifications needs NotificationsProvider');
  return v;
}

// ── Banners: impossible to miss, easy to dismiss ──
const NORMAL_MS = 9000;

function Banners({ banners, onDismiss, onOpen }: { banners: Banner[]; onDismiss: (id: string) => void; onOpen: (n: LiveNotification) => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2.5 px-3 pt-[max(12px,env(safe-area-inset-top))]"
      data-testid="notification-banners"
    >
      {banners.map((b, i) => (
        <BannerCard key={b.item.id} banner={b} stacked={i > 0} onDismiss={onDismiss} onOpen={onOpen} />
      ))}
    </div>,
    document.body
  );
}

/** `stacked`: an older banner under the newest one; on phones it shrinks to its title. */
function BannerCard({
  banner,
  stacked,
  onDismiss,
  onOpen,
}: {
  banner: Banner;
  stacked: boolean;
  onDismiss: (id: string) => void;
  onOpen: (n: LiveNotification) => void;
}) {
  const n = banner.item;
  const high = n.priority === 'HIGH';
  const Icon = kindIcon(n.kind);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (high || paused) return;
    const t = window.setTimeout(() => onDismiss(n.id), NORMAL_MS);
    return () => window.clearTimeout(t);
  }, [high, paused, n.id, onDismiss]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDismiss(n.id);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n.id, onDismiss]);

  return (
    <section
      role={high ? 'alert' : 'status'}
      aria-label={high ? 'การแจ้งเตือนสำคัญ' : 'การแจ้งเตือนใหม่'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cx(
        'animate-drop pointer-events-auto relative w-full max-w-[560px] overflow-hidden rounded-[22px] text-white',
        'shadow-[0_2px_4px_rgb(28_29_33/0.12),0_24px_48px_-16px_rgb(28_29_33/0.55)]',
        high ? 'bg-brand ring-4 ring-brand/25' : 'bg-ink'
      )}
      data-testid="notification-banner"
      data-priority={n.priority}
    >
      <div className={cx('flex items-start gap-3.5 p-4 pr-3 sm:p-5 sm:pr-4', stacked && 'max-sm:items-center max-sm:py-2.5')}>
        <span
          aria-hidden
          className={cx(
            'animate-bell grid size-12 shrink-0 place-items-center rounded-[15px] [&_svg]:size-6 [&_svg]:stroke-[2.2]',
            stacked && 'max-sm:size-9 max-sm:rounded-[11px] max-sm:[&_svg]:size-[18px]',
            high ? 'bg-white text-brand' : 'bg-brand text-white'
          )}
        >
          <Icon />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cx('text-[13px] font-semibold tracking-[0.02em]', high ? 'text-white/85' : 'text-brand-on-ink', stacked && 'max-sm:hidden')}>
            {high ? 'สำคัญ · ' : ''}KKU STARTUP · {relativeThai(n.createdAt)}
          </p>
          <p className={cx('mt-0.5 text-[17.5px] leading-snug font-bold', stacked && 'max-sm:mt-0 max-sm:truncate max-sm:text-[15.5px]')}>
            {stacked ? (
              <button type="button" onClick={() => onOpen(n)} className="max-w-full truncate text-left sm:pointer-events-none">
                {n.title}
              </button>
            ) : (
              n.title
            )}
          </p>
          {n.body && (
            <p className={cx('mt-1 line-clamp-3 text-[15px] leading-relaxed text-white/85', stacked && 'max-sm:hidden')}>{n.body}</p>
          )}
          <div className={cx('mt-3.5 flex flex-wrap gap-2', stacked && 'max-sm:hidden')}>
            <button
              type="button"
              onClick={() => onOpen(n)}
              className={cx(
                'inline-flex h-11 items-center gap-1.5 rounded-[13px] px-4 text-[15.5px] font-semibold transition-transform active:scale-[0.98]',
                high ? 'bg-white text-brand-ink hover:bg-white/90' : 'bg-white text-ink hover:bg-white/90'
              )}
            >
              เปิดดู
              <ArrowRight className="size-[18px]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => onDismiss(n.id)}
              className="inline-flex h-11 items-center rounded-[13px] px-4 text-[15.5px] font-semibold text-white/90 hover:bg-white/10"
            >
              ไว้ทีหลัง
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(n.id)}
          aria-label="ปิดการแจ้งเตือน"
          className="-mt-1 grid size-11 shrink-0 place-items-center rounded-[12px] text-white/80 hover:bg-white/10 hover:text-white"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {!high && (
        <span
          aria-hidden
          className="animate-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-brand-on-ink"
          style={{ animationDuration: `${NORMAL_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
        />
      )}
    </section>
  );
}
