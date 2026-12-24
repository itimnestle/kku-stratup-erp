import {
  BadgeCheck,
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  FolderOpen,
  IdCard,
  House,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  LogOut,
  Mail,
  Megaphone,
  Network,
  Package,
  RotateCw,
  Rocket,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { canGoBack, Link, useRouter, type NavDirection } from '../lib/router';
import { LABEL, memberDisplayName, type Permission } from '../shared/p1';
import { cx } from '../ui/primitives';
import { useDragDismiss } from '../ui/Sheet';
import { refreshAll } from './hooks';
import { AppStatusStrip } from './notify/DeviceSetup';
import { NavUnread, NotificationBell } from './notify/NotificationBell';
import { useNotifications } from './notify/NotificationsProvider';
import { signOutEverywhereOnDevice } from './notify/push';
import { useP1 } from './session';
import { MemberAvatar } from './ui';
import { BRAND_MARK } from './seasonal/season';
import { FestiveHat } from './seasonal/FestiveHat';

export interface NavItem {
  path: string;
  label: string;
  /** Shorter label for the phone tab bar (must be part of `label`, which stays the accessible name). */
  short?: string;
  icon: LucideIcon;
  /** Shown when the person holds any of these (UI only; the API re-checks). */
  any?: Permission[];
  /** Only for system admins (session isAdmin). */
  adminOnly?: boolean;
  /** Also active for these path prefixes. */
  match?: string[];
}

export interface NavGroup {
  id: string;
  label?: string;
  items: NavItem[];
}

/**
 * Club work (the legacy modules) is for current members. The server decides from the registry
 * (server/auth.ts registryStanding); in the UI, internal directory access marks the same people,
 * since every current member and admin holds it and alumni do not.
 */
export const CLUB_WORK: Permission[] = ['directory.read'];

export const NAV: NavGroup[] = [
  {
    id: 'main',
    items: [
      { path: '/home', label: 'หน้าแรก', icon: House },
      { path: '/dashboard', label: 'แดชบอร์ด', icon: LayoutDashboard, any: ['dashboard.read'], adminOnly: true },
      { path: '/core-team', label: 'คณะทำงาน', icon: Users, any: ['members.read'] },
      { path: '/organization/chart', label: 'โครงสร้างองค์กร', short: 'องค์กร', icon: Network, any: ['organization.read'], match: ['/organization'] },
      { path: '/directory', label: 'สมุดรายชื่อ', short: 'รายชื่อ', icon: IdCard, any: ['directory.read'] },
      { path: '/my-profile', label: 'โปรไฟล์ของฉัน', short: 'โปรไฟล์', icon: BadgeCheck, any: ['profile.self.read'] },
      { path: '/notifications', label: 'การแจ้งเตือน', icon: Bell },
    ],
  },
  {
    id: 'admin',
    label: 'ผู้ดูแลระบบ',
    items: [
      { path: '/admin/users', label: 'บัญชีผู้ใช้', icon: UserCog, any: ['accounts.manage'] },
      { path: '/admin/invitations', label: 'คำเชิญ', icon: Mail, any: ['invitations.manage'] },
      { path: '/admin/roles', label: 'บทบาทและสิทธิ์', icon: ShieldCheck, any: ['roles.read'] },
      {
        path: '/admin/master-data',
        label: 'ข้อมูลหลัก',
        icon: Database,
        any: ['academics.manage', 'skills.catalog.manage', 'departments.manage', 'positions.manage'],
      },
      { path: '/admin/import', label: 'นำเข้า/ส่งออก', icon: FileSpreadsheet, any: ['imports.manage', 'exports.basic'] },
      { path: '/admin/audit', label: 'บันทึกการใช้งาน', icon: ScrollText, any: ['audit.read'] },
    ],
  },
  {
    id: 'ops',
    label: 'งานชมรม (ระบบเดิม)',
    items: [
      { path: '/tasks', label: 'งาน', icon: ListChecks, any: CLUB_WORK },
      { path: '/events', label: 'กิจกรรม', icon: CalendarDays, any: CLUB_WORK },
      { path: '/announcements', label: 'ประกาศ', icon: Megaphone, any: CLUB_WORK },
      { path: '/finance', label: 'การเงิน', icon: Wallet, any: CLUB_WORK },
      { path: '/assets', label: 'ครุภัณฑ์', icon: Package, any: CLUB_WORK },
      { path: '/documents', label: 'เอกสาร', icon: FolderOpen, any: CLUB_WORK },
      { path: '/teams', label: 'ทีมสตาร์ทอัพ', icon: Rocket, any: CLUB_WORK },
    ],
  },
];

export function useNav(): NavGroup[] {
  const { canAny, isAdmin } = useP1();
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => (!i.adminOnly || isAdmin) && (!i.any || canAny(...i.any))) })).filter((g) => g.items.length);
}

function isOn(item: NavItem, path: string): boolean {
  const prefixes = [item.path, ...(item.match ?? [])];
  return prefixes.some((p) => path === p || path.startsWith(p + '/'));
}

export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className="flex items-center gap-2.5">
      <img
        src={BRAND_MARK}
        alt=""
        aria-hidden
        className={cx('shrink-0 object-contain', size === 'lg' ? 'size-12' : 'size-10')}
        width={48}
        height={48}
      />
      <span className="leading-tight">
        <span className={cx('block font-bold tracking-[0.02em]', size === 'lg' ? 'text-[19px]' : 'text-[16.5px]')}>
          <span className="text-brand">KKU</span> STARTUP
        </span>
        <span className="block text-[13px] text-ink-3">ระบบบริหารชมรม</span>
      </span>
    </span>
  );
}

function useIdentity() {
  const { data, userEmail } = useP1();
  const m = data?.member;
  const name = m ? memberDisplayName(m) : (userEmail ?? 'ผู้ใช้');
  const roles = data?.access.grants.map((g) => LABEL.role[g.role]) ?? [];
  const top = roles.find((r) => r !== LABEL.role.CORE_MEMBER) ?? roles[0] ?? LABEL.accountStatus.PENDING;
  return { member: m, name, line: top };
}

function Rail() {
  const groups = useNav();
  const { path } = useRouter();
  const { member, name, line } = useIdentity();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col border-r-[1.5px] border-rule-soft bg-paper md:flex">
      <Link to="/home" aria-label="หน้าแรก" className="mx-4 mt-5 mb-5 rounded-[14px] px-2 py-1">
        <Logo />
      </Link>
      <nav aria-label="เมนูหลัก" className="flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((g) => (
          <div key={g.id} className={g.label ? 'mt-5' : undefined}>
            {g.label && <p className="mb-1.5 px-3.5 text-[13px] font-semibold tracking-[0.02em] text-ink-3">{g.label}</p>}
            <ul className="flex flex-col gap-0.5">
              {g.items.map((item) => {
                const on = isOn(item, path);
                const Icon = item.icon;
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      aria-current={on ? 'page' : undefined}
                      className={cx(
                        'flex h-[46px] items-center gap-3.5 rounded-[14px] px-3.5 text-[15.5px] font-semibold transition-colors',
                        on ? 'bg-brand-soft text-ink' : 'text-ink-2 hover:bg-ground hover:text-ink'
                      )}
                    >
                      <Icon className={cx('size-[21px] shrink-0', on && 'text-brand')} strokeWidth={2.1} aria-hidden />
                      <span className="truncate">{item.label}</span>
                      {item.path === '/notifications' && <NavUnread className="ml-auto ring-0" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t-[1.5px] border-rule-soft p-3">
        <Link
          to="/my-profile"
          aria-current={path === '/my-profile' ? 'page' : undefined}
          className={cx('flex items-center gap-3 rounded-[14px] p-2 transition-colors hover:bg-ground', path === '/my-profile' && 'bg-brand-soft')}
        >
          <FestiveHat><MemberAvatar id={member?.id} name={name} hasPhoto={member?.hasPhoto} /></FestiveHat>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[15px] font-semibold">{name}</span>
            <span className="block truncate text-[13.5px] text-ink-3">{line}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => void signOutEverywhereOnDevice()}
          className="mt-1 flex h-11 w-full items-center gap-3 rounded-[14px] px-3.5 text-[15px] font-medium text-ink-2 transition-colors hover:bg-ground hover:text-ink"
        >
          <LogOut className="size-5" aria-hidden />
          ออกจากระบบ
        </button>
      </div>
    </aside>
  );
}

const PHONE_PRIMARY = ['/home', '/directory', '/organization/chart', '/my-profile'];

/** Light haptic tick where the platform supports it (Android); silently nothing elsewhere. */
function tick(ms = 8) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not allowed here */
  }
}

/** True while the on-screen keyboard covers the lower part of the screen (hide the tab bar then). */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setOpen(window.innerHeight - vv.height > 140);
    vv.addEventListener('resize', on);
    return () => vv.removeEventListener('resize', on);
  }, []);
  return open;
}

/** Re-tapping the tab you are on scrolls back to the top, as in native apps. */
function onTabTap(e: MouseEvent<HTMLAnchorElement>, on: boolean, exact: boolean) {
  if (!on || !exact) return;
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function TabIcon({ icon: Icon, on }: { icon: LucideIcon; on: boolean }) {
  return (
    <span
      className={cx(
        'tab-pill grid h-8 w-14 place-items-center rounded-full transition-[background-color,color,transform] duration-200 ease-[var(--ease-out-expo)] group-active:scale-90',
        on ? 'bg-ink text-white' : 'text-ink-3'
      )}
    >
      <Icon className="size-[22px]" strokeWidth={on ? 2.3 : 2} aria-hidden />
    </span>
  );
}

function BottomBar() {
  const groups = useNav();
  const { path } = useRouter();
  const [open, setOpen] = useState(false);
  const keyboard = useKeyboardOpen();
  const all = groups.flatMap((g) => g.items);
  const primary = PHONE_PRIMARY.map((p) => all.find((i) => i.path === p)).filter((i): i is NavItem => Boolean(i));
  const moreOn = !primary.some((i) => isOn(i, path));

  useEffect(() => setOpen(false), [path]);

  return (
    <>
      <nav
        aria-label="เมนูหลัก"
        className={cx(
          'app-chrome fixed inset-x-0 bottom-0 z-40 border-t-[1.5px] border-rule-soft bg-paper pb-[env(safe-area-inset-bottom)] transition-transform duration-200 md:hidden',
          keyboard && 'translate-y-full'
        )}
      >
        <ul className="grid h-[64px] px-1" style={{ gridTemplateColumns: `repeat(${primary.length + 1}, minmax(0, 1fr))` }}>
          {primary.map((item) => {
            const on = isOn(item, path);
            return (
              <li key={item.path} className="flex">
                <Link
                  to={item.path}
                  aria-label={item.label}
                  aria-current={on ? 'page' : undefined}
                  onClick={(e) => onTabTap(e, on, path === item.path)}
                  className={cx(
                    'group flex flex-1 flex-col items-center justify-center gap-[3px] text-[12.5px] font-semibold',
                    on ? 'text-ink' : 'text-ink-3'
                  )}
                >
                  <TabIcon icon={item.icon} on={on} />
                  <span className="max-w-full truncate px-0.5 leading-tight">{item.short ?? item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-haspopup="dialog"
              className={cx(
                'group flex flex-1 flex-col items-center justify-center gap-[3px] text-[12.5px] font-semibold',
                moreOn || open ? 'text-ink' : 'text-ink-3'
              )}
            >
              <TabIcon icon={LayoutGrid} on={moreOn} />
              <span className="leading-tight">เมนู</span>
            </button>
          </li>
        </ul>
      </nav>

      {open && <MenuSheet groups={groups} path={path} onClose={() => setOpen(false)} />}
    </>
  );
}

function MenuSheet({ groups, path, onClose }: { groups: NavGroup[]; path: string; onClose: () => void }) {
  const { member, name, line } = useIdentity();
  const { panel, handle } = useDragDismiss(onClose);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:hidden" role="dialog" aria-modal="true" aria-label="เมนูทั้งหมด">
      <div className="animate-fade absolute inset-0 bg-[#1c1d21]/45" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        className="animate-sheet relative flex max-h-[88dvh] w-full flex-col rounded-t-[24px] bg-paper shadow-[var(--shadow-sheet)]"
      >
        <div {...handle} className="app-chrome shrink-0 px-4 pt-2.5">
          <div aria-hidden className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-rule" />
          <div className="mb-1 flex items-center justify-between px-1">
            <Logo />
            <button type="button" onClick={onClose} aria-label="ปิด" className="grid size-11 place-items-center rounded-[12px] bg-ground active:scale-95">
              <X className="size-5" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {groups.map((g) => (
            <section key={g.id} className="mt-3">
              {g.label && <h2 className="mb-2 px-1 text-[13.5px] font-semibold text-ink-3">{g.label}</h2>}
              <ul className="grid grid-cols-3 gap-2.5">
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const on = isOn(item, path);
                  return (
                    <li key={item.path}>
                      <Link
                        to={item.path}
                        aria-current={on ? 'page' : undefined}
                        onClick={(e) => {
                          if (on) {
                            e.preventDefault();
                            onClose();
                          }
                        }}
                        className={cx(
                          'app-chrome flex h-[84px] flex-col items-center justify-center gap-2 rounded-[18px] px-1 text-center text-[13.5px] leading-tight font-semibold transition-transform duration-150 active:scale-[0.96]',
                          on ? 'bg-ink text-white' : 'bg-ground text-ink active:bg-ground-2'
                        )}
                      >
                        <span className="relative">
                          <Icon className="size-6 shrink-0" strokeWidth={2.1} aria-hidden />
                          {item.path === '/notifications' && <NavUnread className="absolute -top-2.5 -right-3.5" />}
                        </span>
                        <span className="line-clamp-2">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <div className="mt-4 flex items-center gap-2">
            <Link to="/my-profile" className="flex min-w-0 flex-1 items-center gap-3 rounded-[16px] bg-ground p-2.5 active:bg-ground-2">
              <FestiveHat><MemberAvatar id={member?.id} name={name} hasPhoto={member?.hasPhoto} /></FestiveHat>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[15.5px] font-semibold">{name}</span>
                <span className="block truncate text-[13.5px] text-ink-3">{line}</span>
              </span>
              <ChevronRight className="size-5 text-ink-3" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={() => void signOutEverywhereOnDevice()}
              aria-label="ออกจากระบบ"
              className="grid size-[62px] shrink-0 place-items-center rounded-[16px] bg-ground text-ink-2 active:bg-ground-2"
            >
              <LogOut className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Pull down at the top of a screen to refresh its data (installed apps have no browser reload).
 * Touch only. Moves a small indicator with transforms; nothing re-renders while the finger moves.
 */
function PullToRefresh() {
  const dot = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const { refresh: refreshInbox } = useNotifications();
  const busy = useRef(false);

  useEffect(() => {
    const THRESHOLD = 72;
    const MAX = 110;
    let startY = 0;
    let startX = 0;
    let pulling = false;
    let armed = false;
    let dy = 0;

    const place = (y: number, spin = false) => {
      const el = dot.current;
      const ic = icon.current;
      if (!el || !ic) return;
      el.style.transform = `translate3d(-50%, ${y - 56}px, 0)`;
      el.style.opacity = String(Math.min(1, y / 40));
      ic.style.transform = spin ? '' : `rotate(${Math.min(1, y / THRESHOLD) * 270}deg)`;
      el.dataset.armed = y >= THRESHOLD ? 'true' : 'false';
    };
    const reset = () => {
      const el = dot.current;
      if (!el) return;
      el.style.transition = 'transform 260ms var(--ease-out-expo), opacity 200ms';
      el.dataset.spinning = 'false';
      place(0);
    };

    const blocked = (t: EventTarget | null) =>
      document.body.style.overflow === 'hidden' ||
      (t instanceof Element && Boolean(t.closest('[role="dialog"], [data-no-pull], input, textarea, select')));

    const onStart = (e: TouchEvent) => {
      if (busy.current || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      pulling = true;
      armed = false;
      dy = 0;
      if (dot.current) dot.current.style.transition = 'none';
    };
    const onMove = (e: TouchEvent) => {
      if (!pulling) return;
      const raw = e.touches[0].clientY - startY;
      if (raw <= 0 || window.scrollY > 0 || Math.abs(e.touches[0].clientX - startX) > raw) {
        if (dy > 0) place(0);
        dy = 0;
        return;
      }
      dy = Math.min(MAX, raw * 0.5);
      if (!armed && dy >= THRESHOLD) {
        armed = true;
        tick(10);
      } else if (armed && dy < THRESHOLD) armed = false;
      place(dy);
    };
    const onEnd = () => {
      if (!pulling) return;
      pulling = false;
      const el = dot.current;
      if (!el) return;
      if (dy < THRESHOLD) {
        reset();
        return;
      }
      busy.current = true;
      el.style.transition = 'transform 200ms var(--ease-out-expo)';
      el.dataset.spinning = 'true';
      place(THRESHOLD, true);
      const minimum = new Promise((r) => window.setTimeout(r, 550));
      void Promise.allSettled([refreshAll(), refreshInbox(), minimum]).then(() => {
        busy.current = false;
        reset();
      });
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [refreshInbox]);

  return (
    <div
      ref={dot}
      aria-hidden
      className="ptr-dot pointer-events-none fixed top-[calc(env(safe-area-inset-top)+64px)] left-1/2 z-[35] grid size-10 place-items-center rounded-full bg-paper text-ink-2 opacity-0 shadow-[var(--shadow-lift)] md:hidden"
      style={{ transform: 'translate3d(-50%, -56px, 0)' }}
    >
      <span ref={icon} className="ptr-icon grid place-items-center">
        <RotateCw className="size-5" strokeWidth={2.4} />
      </span>
    </div>
  );
}

/** Screens slide in when you go deeper and back out when you return; tab switches only cross-fade. */
function useScreenMotion(path: string, direction: NavDirection) {
  const box = useRef<HTMLDivElement>(null);
  const prev = useRef(path);
  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = path;
    const el = box.current;
    if (!el || from === path || direction === 'replace' || typeof el.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const phone = window.matchMedia('(max-width: 767px)').matches;
    const deeper = path.startsWith(from + '/');
    const shallower = from.startsWith(path + '/');
    const slide = phone && ((direction === 'forward' && deeper) || (direction === 'back' && shallower));
    const dx = direction === 'back' ? -28 : 28;
    el.animate(
      slide
        ? [
            { opacity: 0.4, transform: `translate3d(${dx}px,0,0)` },
            { opacity: 1, transform: 'none' },
          ]
        : [{ opacity: 0 }, { opacity: 1 }],
      { duration: slide ? 280 : 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    );
  }, [path, direction]);
  return box;
}

export function P1Shell({ children }: { children: ReactNode }) {
  const { path, direction } = useRouter();
  const screen = useScreenMotion(path, direction);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-[12px] focus:bg-ink focus:px-4 focus:py-2.5 focus:text-white">
        ข้ามไปยังเนื้อหา
      </a>
      <Rail />
      <main id="main" className="min-w-0 flex-1 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0">
        <AppStatusStrip />
        <div ref={screen}>{children}</div>
      </main>
      <PullToRefresh />
      <BottomBar />
    </div>
  );
}

/**
 * Phone app bar: stays pinned while the page scrolls. At the top it shows the club mark (or a back
 * button on inner screens); once the large title scrolls away, the title moves into the bar.
 */
function AppBar({ title, back, collapsed }: { title: ReactNode; back?: { to: string; label: string }; collapsed: boolean }) {
  const { member, name } = useIdentity();
  const { navigate } = useRouter();
  const goBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!back || !canGoBack()) return;
    e.preventDefault();
    window.history.back();
  };
  return (
    <div
      className={cx(
        'app-chrome sticky top-0 z-30 bg-ground pt-[env(safe-area-inset-top)] transition-shadow duration-200 md:hidden',
        collapsed && 'shadow-[0_1.5px_0_var(--color-rule-soft)]'
      )}
    >
      <div className="relative flex h-[60px] items-center gap-2 px-4 sm:px-6">
        {back ? (
          <Link
            to={back.to}
            onClick={goBack}
            aria-label={`กลับไป${back.label}`}
            className="-ml-1.5 grid size-11 shrink-0 place-items-center rounded-full text-ink transition-transform active:scale-90 active:bg-ground-2"
          >
            <ChevronLeft className="size-[26px]" strokeWidth={2.3} aria-hidden />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => (collapsed ? window.scrollTo({ top: 0, behavior: 'smooth' }) : navigate('/home'))}
            aria-label={collapsed ? 'เลื่อนขึ้นบนสุด' : 'หน้าแรก'}
            className={cx(
              'shrink-0 rounded-[12px] transition-[opacity,transform] duration-200 ease-[var(--ease-out-expo)]',
              collapsed && 'scale-90'
            )}
          >
            {collapsed ? (
              <img src={BRAND_MARK} alt="" aria-hidden className="size-9 object-contain" width={36} height={36} />
            ) : (
              <Logo />
            )}
          </button>
        )}
        <p
          aria-hidden={!collapsed}
          className={cx(
            'min-w-0 flex-1 truncate text-[17px] font-bold transition-[opacity,transform] duration-200 ease-[var(--ease-out-expo)]',
            collapsed ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-1.5 opacity-0'
          )}
        >
          {title}
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <NotificationBell className="active:scale-90" />
          <Link to="/my-profile" aria-label="โปรไฟล์ของฉัน" className="-mr-0.5 grid size-11 place-items-center rounded-full transition-transform active:scale-90">
            <FestiveHat><MemberAvatar id={member?.id} name={name} hasPhoto={member?.hasPhoto} /></FestiveHat>
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Large title scrolled out of view (under the app bar)? Observed, not polled on scroll. */
function useTitleCollapsed() {
  const ref = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting && entry.boundingClientRect.top < 80), {
      rootMargin: '-64px 0px 0px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, collapsed };
}

/** Page title block. On phones it sits under the pinned app bar (logo or back, bell, profile). */
export function PageHeader({
  title,
  description,
  actions,
  back,
  children,
  hideTitle,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
  children?: ReactNode;
  /** Keep the h1 for screen readers and the pinned bar, but let the page draw its own title. */
  hideTitle?: boolean;
}) {
  const { ref, collapsed } = useTitleCollapsed();
  return (
    <>
      <AppBar title={title} back={back} collapsed={collapsed} />
      <header className="mx-auto max-w-[1200px] px-4 pt-2 sm:px-6 md:pt-10 lg:px-10">
        {back && (
          <Link to={back.to} className="hidden items-center gap-1 text-[15px] font-semibold text-ink-2 hover:text-ink md:inline-flex">
            <ChevronRight className="size-4 rotate-180" aria-hidden />
            {back.label}
          </Link>
        )}
        <div className={cx('flex flex-wrap items-end justify-between gap-x-6 gap-y-4', back && 'md:mt-2')}>
          <div className="min-w-0">
            <h1 ref={ref} className={cx('text-[28px] leading-[1.2] font-bold md:text-[34px]', hideTitle && 'sr-only')}>
              {title}
            </h1>
            {description && <div className="mt-1.5 max-w-[66ch] text-[15.5px] text-ink-3 md:text-[16px]">{description}</div>}
          </div>
          {actions && <div className="flex w-full flex-wrap gap-2.5 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
        </div>
        {children && <div className="mt-5">{children}</div>}
      </header>
    </>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto max-w-[1200px] px-4 pt-6 pb-12 sm:px-6 lg:px-10', className)}>{children}</div>;
}
