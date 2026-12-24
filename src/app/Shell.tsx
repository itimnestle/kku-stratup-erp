import { ChevronRight, LayoutGrid, LogOut, X } from 'lucide-react';
import { BRAND_MARK } from '../p1/seasonal/season';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MUTATED_EVENT } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import { useSession } from '../lib/session';
import { signOutUser } from '../lib/supabase';
import { useResource } from '../lib/useResource';
import { LABELS, positionLabel, type DrawerCounts, type Profile } from '../shared/erp';
import { DRAWERS, drawerFor, type Drawer } from '../ui/drawers';
import { Avatar, Count, cx } from '../ui/primitives';
import { PageHeader as P1PageHeader } from '../p1/Shell';

type CountFor = (d: Drawer) => number;

function useDrawers(): Drawer[] {
  const { isCommittee } = useSession();
  return DRAWERS.map((d) => ({ ...d, label: !isCommittee && d.memberLabel ? d.memberLabel : d.label }));
}

/** What waits in each destination; refreshed on navigation, after any write, and when the tab regains focus. */
function useDrawerCounts(): CountFor {
  const { path } = useRouter();
  const { data, reload } = useResource<DrawerCounts>('/counts');
  const lastPath = useRef(path);

  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    void reload();
  }, [path, reload]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 350);
    };
    window.addEventListener(MUTATED_EVENT, soon);
    window.addEventListener('focus', soon);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(MUTATED_EVENT, soon);
      window.removeEventListener('focus', soon);
    };
  }, [reload]);

  return (d) => {
    if (!data) return 0;
    // The overview carries no badge: its plate already states the approval queue, and each item is counted on its own module.
    if (d.path === '/') return 0;
    return d.count ? data[d.count] : 0;
  };
}

function CountText({ n }: { n: number }) {
  return <span className="sr-only">{n > 0 ? ` มี ${n} รายการรอ` : ''}</span>;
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

function roleLine(profile: Pick<Profile, 'role' | 'position'>) {
  return positionLabel(profile.position) ?? LABELS.role[profile.role];
}

/** Desktop: a light rail of destinations; the current one sits on a soft brand panel. */
function Rail({ countFor }: { countFor: CountFor }) {
  const drawers = useDrawers();
  const { path } = useRouter();
  const active = drawerFor(path);
  const { profile } = useSession();

  return (
    <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r-[1.5px] border-rule-soft bg-paper md:flex">
      <Link to="/" aria-label="หน้าภาพรวม" className="mx-4 mt-5 mb-6 rounded-[14px] px-2 py-1">
        <Logo />
      </Link>
      <nav aria-label="เมนูหลัก" className="flex-1 overflow-y-auto px-3 pb-4">
        <ul className="flex flex-col gap-1">
          {drawers.map((d, i) => {
            const on = d.path === active.path && path !== '/profile';
            const n = countFor(d);
            const Icon = d.icon;
            const newGroup = i > 0 && drawers[i - 1].group !== d.group;
            return (
              <li key={d.path} className={newGroup ? 'mt-4' : undefined}>
                <Link
                  to={d.path}
                  aria-current={on ? 'page' : undefined}
                  className={cx(
                    'flex h-[50px] items-center gap-3.5 rounded-[14px] px-3.5 text-[16px] font-semibold transition-colors',
                    on ? 'bg-brand-soft text-ink' : 'text-ink-2 hover:bg-ground hover:text-ink'
                  )}
                >
                  <Icon className={cx('size-[22px] shrink-0', on && 'text-brand')} strokeWidth={2.1} aria-hidden />
                  <span className="truncate">{d.label}</span>
                  {n > 0 && <Count n={n} className="ml-auto" />}
                  <CountText n={n} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {profile && (
        <div className="border-t-[1.5px] border-rule-soft p-3">
          <Link
            to="/profile"
            aria-current={path === '/profile' ? 'page' : undefined}
            className={cx('flex items-center gap-3 rounded-[14px] p-2 transition-colors hover:bg-ground', path === '/profile' && 'bg-brand-soft')}
          >
            <Avatar name={profile.displayName} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[15px] font-semibold">{profile.displayName}</span>
              <span className="block truncate text-[13.5px] text-ink-3">{roleLine(profile)}</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="mt-1 flex h-11 w-full items-center gap-3 rounded-[14px] px-3.5 text-[15px] font-medium text-ink-2 transition-colors hover:bg-ground hover:text-ink"
          >
            <LogOut className="size-5" aria-hidden />
            ออกจากระบบ
          </button>
        </div>
      )}
    </aside>
  );
}

const MOBILE_PRIMARY = ['/', '/tasks', '/events', '/assets'];

function TabBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      aria-hidden
      className="num absolute -top-1 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[12.5px] leading-none font-bold text-white shadow-[0_0_0_2.5px_#fff]"
    >
      {n > 99 ? '99+' : n}
    </span>
  );
}

/** Phone: four destinations within thumb reach, everything else one tap away in the menu sheet. */
function BottomBar({ countFor }: { countFor: CountFor }) {
  const drawers = useDrawers();
  const { path } = useRouter();
  const active = drawerFor(path);
  const [open, setOpen] = useState(false);
  const { profile } = useSession();

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const primary = drawers.filter((d) => MOBILE_PRIMARY.includes(d.path));
  const moreActive = !MOBILE_PRIMARY.includes(active.path) || path === '/profile';
  const moreCount = drawers.filter((d) => !MOBILE_PRIMARY.includes(d.path)).reduce((sum, d) => sum + countFor(d), 0);

  return (
    <>
      <nav
        aria-label="เมนูหลัก"
        className="fixed inset-x-0 bottom-0 z-40 border-t-[1.5px] border-rule-soft bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5 px-1.5 py-2">
          {primary.map((d) => {
            const on = d.path === active.path && path !== '/profile';
            const Icon = d.icon;
            const n = countFor(d);
            return (
              <li key={d.path}>
                <Link
                  to={d.path}
                  aria-current={on ? 'page' : undefined}
                  className={cx('flex flex-col items-center gap-1 text-[12.5px] font-semibold', on ? 'text-ink' : 'text-ink-3')}
                >
                  <span className={cx('relative grid h-9 w-14 place-items-center rounded-full transition-colors', on && 'bg-ink text-white')}>
                    <Icon className="size-[22px]" strokeWidth={2.1} aria-hidden />
                    <TabBadge n={n} />
                  </span>
                  {d.label}
                  <CountText n={n} />
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              className={cx('flex w-full flex-col items-center gap-1 text-[12.5px] font-semibold', moreActive ? 'text-ink' : 'text-ink-3')}
            >
              <span className={cx('relative grid h-9 w-14 place-items-center rounded-full', moreActive && 'bg-ink text-white')}>
                <LayoutGrid className="size-[22px]" strokeWidth={2.1} aria-hidden />
                <TabBadge n={moreCount} />
              </span>
              เมนู
              <CountText n={moreCount} />
            </button>
          </li>
        </ul>
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end md:hidden" role="dialog" aria-modal="true" aria-label="เมนูทั้งหมด">
          <div className="absolute inset-0 bg-[#1c1d21]/45" onClick={() => setOpen(false)} aria-hidden />
          <div className="animate-sheet relative w-full rounded-t-[24px] bg-paper px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-sheet)]">
            <div aria-hidden className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-rule" />
            <div className="mb-4 flex items-center justify-between px-1">
              <Logo />
              <button type="button" onClick={() => setOpen(false)} aria-label="ปิด" className="grid size-11 place-items-center rounded-[12px] bg-ground">
                <X className="size-5" />
              </button>
            </div>
            <ul className="grid grid-cols-3 gap-2.5">
              {drawers.map((d) => {
                const Icon = d.icon;
                const on = d.path === active.path && path !== '/profile';
                const n = countFor(d);
                return (
                  <li key={d.path}>
                    <Link
                      to={d.path}
                      aria-current={on ? 'page' : undefined}
                      className={cx(
                        'relative flex h-[88px] flex-col items-center justify-center gap-2 rounded-[18px] px-1 text-[14.5px] font-semibold',
                        on ? 'bg-ink text-white' : 'bg-ground text-ink'
                      )}
                    >
                      <Icon className="size-6" strokeWidth={2.1} aria-hidden />
                      <span className="max-w-full truncate">{d.label}</span>
                      {n > 0 && <Count n={n} className="absolute top-2 right-2" />}
                      <CountText n={n} />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {profile && (
              <div className="mt-3 flex items-center gap-2">
                <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-3 rounded-[16px] bg-ground p-2.5">
                  <Avatar name={profile.displayName} />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[15.5px] font-semibold">{profile.displayName}</span>
                    <span className="block truncate text-[13.5px] text-ink-3">{roleLine(profile)}</span>
                  </span>
                  <ChevronRight className="size-5 text-ink-3" aria-hidden />
                </Link>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  aria-label="ออกจากระบบ"
                  className="grid size-[62px] shrink-0 place-items-center rounded-[16px] bg-ground text-ink-2"
                >
                  <LogOut className="size-5" aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const countFor = useDrawerCounts();
  return (
    <div className="flex min-h-dvh">
      <Rail countFor={countFor} />
      <div className="min-w-0 flex-1 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
      <BottomBar countFor={countFor} />
    </div>
  );
}

/**
 * Page title block. Legacy modules run inside the Phase 1 shell, so they share its phone app bar
 * (pinned logo/back, bell, profile) and collapsing title instead of drawing their own.
 */
export function PageHeader(props: { title: string; description?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return <P1PageHeader {...props} />;
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto max-w-[1200px] px-4 pt-6 pb-12 sm:px-6 lg:px-10', className)}>{children}</div>;
}
