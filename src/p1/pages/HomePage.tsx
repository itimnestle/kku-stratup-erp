import {
  ArrowRight,
  Bell,
  BellOff,
  CalendarDays,
  ChartPie,
  ChevronUp,
  ChevronRight,
  FolderOpen,
  IdCard,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Network,
  Package,
  Rocket,
  Search,
  UserCog,
  UserPlus,
  UserRoundPen,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type SVGProps } from 'react';
import { Link, useRouter } from '../../lib/router';
import { LABEL, type Permission } from '../../shared/p1';
import { cx } from '../../ui/primitives';
import { useV1, useV1Page } from '../hooks';
import { DeviceNudge } from '../notify/DeviceSetup';
import { useNotifications } from '../notify/NotificationsProvider';
import { kindIcon, relativeThai, safeLink, type NotificationItem } from '../notify/shared';
import { CLUB_WORK, PageBody, PageHeader } from '../Shell';
import { useP1 } from '../session';
import type { MemberDetail } from '../types';
import { MemberAvatar } from '../ui';
import type { DashboardData, OrgChart } from './org/orgTypes';

/**
 * Home: the launcher every member lands on. A greeting with search, one grid of shortcuts,
 * then the people and news that matter today. The figures-heavy dashboard stays with admins.
 */

type Tone = 'red' | 'amber' | 'green' | 'blue' | 'violet' | 'ink' | 'plain';

/** Soft tile + saturated glyph; the inset shade gives each tile a little body, like a pressed key. */
const TONE: Record<Tone, string> = {
  red: 'bg-[#fde8e2] text-[#b02f18]',
  amber: 'bg-[#fdefd2] text-[#9a5a00]',
  green: 'bg-[#dcf1e6] text-[#1d7448]',
  blue: 'bg-[#e1ecfb] text-[#2a5aab]',
  violet: 'bg-[#ebe5fa] text-[#5f43b2]',
  ink: 'bg-ink text-white',
  plain: 'bg-ground text-ink-2',
};

interface Service {
  to: string;
  /** Illustrated glyph in /icons/services/<art>.png; the line icon stays as the fallback. */
  art: string;
  label: string;
  icon: LucideIcon;
  tone: Tone;
  /** Visible when the person holds any of these; omitted = everyone signed in. */
  any?: Permission[];
  adminOnly?: boolean;
}

const SERVICES: Service[] = [
  { to: '/directory', art: 'directory', label: 'สมุดรายชื่อ', icon: IdCard, tone: 'red', any: ['directory.read'] },
  { to: '/organization/chart', art: 'org-chart', label: 'ผังองค์กร', icon: Network, tone: 'blue', any: ['organization.read'] },
  { to: '/my-profile', art: 'profile', label: 'โปรไฟล์', icon: UserRoundPen, tone: 'green', any: ['profile.self.read'] },
  { to: '/notifications', art: 'notifications', label: 'แจ้งเตือน', icon: Bell, tone: 'amber' },
  { to: '/dashboard', art: 'dashboard', label: 'แดชบอร์ด', icon: ChartPie, tone: 'ink', adminOnly: true },
  { to: '/core-team', art: 'core-team', label: 'คณะทำงาน', icon: Users, tone: 'violet', any: ['members.read'] },
  { to: '/organization/appointments', art: 'appointments', label: 'แต่งตั้ง', icon: UserPlus, tone: 'red', any: ['appointments.manage'] },
  { to: '/events', art: 'events', label: 'กิจกรรม', icon: CalendarDays, tone: 'green', any: CLUB_WORK },
  { to: '/announcements', art: 'announcements', label: 'ประกาศ', icon: Megaphone, tone: 'amber', any: CLUB_WORK },
  { to: '/tasks', art: 'tasks', label: 'งาน', icon: ListChecks, tone: 'blue', any: CLUB_WORK },
  { to: '/documents', art: 'documents', label: 'เอกสาร', icon: FolderOpen, tone: 'violet', any: CLUB_WORK },
  { to: '/finance', art: 'finance', label: 'การเงิน', icon: Wallet, tone: 'green', any: CLUB_WORK },
  { to: '/assets', art: 'assets', label: 'ครุภัณฑ์', icon: Package, tone: 'amber', any: CLUB_WORK },
  { to: '/teams', art: 'teams', label: 'ทีมสตาร์ทอัพ', icon: Rocket, tone: 'red', any: CLUB_WORK },
  { to: '/admin/users', art: 'accounts', label: 'บัญชีผู้ใช้', icon: UserCog, tone: 'ink', any: ['accounts.manage'] },
];

/** "ทั้งหมด": three solid dots, plainer than the illustrated tiles so it reads as a control, not a service. */
const MoreDots = ((props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <circle cx="4.5" cy="12" r="2.6" />
    <circle cx="12" cy="12" r="2.6" />
    <circle cx="19.5" cy="12" r="2.6" />
  </svg>
)) as unknown as LucideIcon;

/** Tiles shown on a phone before "ทั้งหมด": two rows of four with the toggle as the eighth. */
const PHONE_FIRST = 7;

function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Bangkok' }).format(now));
  if (h < 5) return 'ยังไม่นอนอีกเหรอ';
  if (h < 12) return 'สวัสดีตอนเช้า';
  if (h < 17) return 'สวัสดีตอนบ่าย';
  return 'สวัสดีตอนเย็น';
}

export function HomePage() {
  const { can, isAdmin, data } = useP1();
  const chart = useV1<OrgChart>(can('organization.read') ? '/organization/chart' : null);
  const me = data?.member ?? null;
  const myRole = me ? chart.data?.nodes.find((n) => n.memberId === me.id && n.isPrimary) ?? chart.data?.nodes.find((n) => n.memberId === me.id) : null;

  return (
    <>
      <PageHeader title="หน้าแรก" hideTitle />
      <PageBody className="flex flex-col gap-5 pt-2 md:pt-8">
        <Hero roleTh={myRole?.positionTh ?? null} />
        <DeviceNudge />
        <Services />
        <ProfileNudge />
        {isAdmin && <AdminOverview />}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
          {chart.data && <TeamRow chart={chart.data} />}
          <LatestNotifications />
        </div>
      </PageBody>
    </>
  );
}

function Hero({ roleTh }: { roleTh: string | null }) {
  const { can, data } = useP1();
  const { navigate } = useRouter();
  const [q, setQ] = useState('');
  const me = data?.member ?? null;
  const name = me ? (me.nickname ?? me.firstNameTh) : 'สมาชิก';
  const role = roleTh ?? (data?.access.grants[0] ? LABEL.role[data.access.grants[0].role] : null);
  const badgeTo = me && can('directory.read') ? `/directory/${me.id}` : '/my-profile';
  const canSearch = can('directory.read');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    navigate(text ? `/directory?q=${encodeURIComponent(text)}` : '/directory');
  };

  return (
    <section aria-label="ทักทาย" className="animate-rise relative isolate overflow-hidden rounded-[28px] bg-brand px-5 pt-5 pb-5 text-white sm:px-7 sm:pt-7 sm:pb-7">
      {/* Decoration: two soft rings and the club mark, kept behind the content. */}
      <span aria-hidden className="absolute -top-16 -right-14 -z-10 size-56 rounded-full border-[28px] border-white/[0.07]" />
      <span aria-hidden className="absolute -bottom-24 left-[38%] -z-10 size-48 rounded-full bg-white/[0.05]" />
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-white/80">{greeting()}</p>
          <p className="mt-0.5 truncate text-[30px] leading-tight font-bold tracking-[-0.01em] sm:text-[34px]">{name}</p>
          <p className="mt-2 flex flex-wrap items-center gap-1.5">
            {role && <span className="truncate rounded-full bg-white/15 px-3 py-1 text-[13.5px] font-semibold">{role}</span>}
            {me && <span className="docno rounded-full bg-black/15 px-3 py-1 text-[13px] font-semibold text-white/90">{me.memberCode}</span>}
          </p>
        </div>
        {me && (
          <Link
            to={badgeTo}
            aria-label="บัตรสมาชิกของฉัน"
            className="group relative shrink-0 rounded-[22px] transition-transform active:scale-95"
          >
            <MemberAvatar
              id={me.id}
              name={me.firstNameTh}
              hasPhoto={me.hasPhoto}
              size="xl"
              square
              className="rounded-[22px] ring-4 ring-white/90 max-[380px]:size-20"
            />
            <span aria-hidden className="absolute -right-1.5 -bottom-1.5 grid size-8 place-items-center rounded-full bg-white text-brand shadow-[0_2px_6px_rgb(0_0_0/0.2)]">
              <IdCard className="size-[17px] stroke-[2.2]" />
            </span>
          </Link>
        )}
      </div>
      {canSearch && (
        <form role="search" onSubmit={submit} className="mt-5">
          <div className="flex h-[54px] items-center gap-2.5 rounded-[18px] bg-paper pr-2 pl-4 text-ink shadow-[0_8px_20px_-10px_rgb(0_0_0/0.45)] focus-within:ring-[3px] focus-within:ring-white/60">
            <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
            <input
              type="search"
              aria-label="ค้นหาสมาชิก"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาสมาชิก ชื่อ หรือชื่อเล่น"
              enterKeyHint="search"
              className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="ล้างคำค้น" className="grid size-9 place-items-center rounded-full text-ink-3 hover:bg-ground">
                <X className="size-[18px]" aria-hidden />
              </button>
            )}
            <button type="submit" aria-label="ค้นหา" className="grid size-10 place-items-center rounded-[13px] bg-ink text-white transition-transform active:scale-90">
              <ArrowRight className="size-5 stroke-[2.4]" aria-hidden />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function Services() {
  const { canAny, isAdmin } = useP1();
  const { unread } = useNotifications();
  const [all, setAll] = useState(false);
  const items = SERVICES.filter((s) => (s.adminOnly ? isAdmin : !s.any || canAny(...s.any)));
  const folds = items.length > PHONE_FIRST + 1;

  return (
    <nav aria-label="บริการ" className="card px-2 pt-5 pb-4 sm:px-4">
      <ul className="grid grid-cols-4 gap-y-4 sm:grid-cols-6 lg:grid-cols-8">
        {items.map((s, i) => (
          <li key={s.to} className={cx(folds && !all && i >= PHONE_FIRST && 'max-sm:hidden')}>
            <Tile to={s.to} label={s.label} icon={s.icon} tone={s.tone} art={s.art} count={s.to === '/notifications' ? unread : 0} />
          </li>
        ))}
        {folds && (
          <li className="sm:hidden">
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              aria-expanded={all}
              className="group flex w-full flex-col items-center gap-2 px-1 text-center"
            >
              <TileFace icon={all ? ChevronUp : MoreDots} tone="plain" />
              <span className="text-[13px] leading-tight font-semibold text-ink-2">{all ? 'ย่อ' : 'ทั้งหมด'}</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

function TileFace({ icon: Icon, tone, art, count = 0 }: { icon: LucideIcon; tone: Tone; art?: string; count?: number }) {
  const [broken, setBroken] = useState(false);
  const drawn = art && !broken;
  return (
    <span
      aria-hidden
      className={cx(
        'relative grid size-[60px] place-items-center rounded-[20px] transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:-translate-y-0.5 group-active:scale-90',
        // The 3D art stands on its own, no key behind it; the line icon keeps its tinted key as the fallback.
        !drawn && (tone === 'plain' ? 'text-ink [&>svg]:size-[44px] [&>svg]:stroke-[2.2]' : cx('shadow-[inset_0_-3px_0_rgb(0_0_0/0.07)] [&>svg]:size-[27px] [&>svg]:stroke-[2]', TONE[tone]))
      )}
    >
      {drawn ? (
        <img
          src={`/icons/services/${art}.png?v=5`}
          alt=""
          width={256}
          height={256}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
          className="size-[60px] drop-shadow-[0_4px_4px_rgb(28_29_33/0.16)] transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:scale-[1.06]"
        />
      ) : (
        <Icon />
      )}
      {count > 0 && (
        <span className="num absolute -top-1.5 -right-1.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-brand px-1.5 text-[12px] font-bold text-white ring-[2.5px] ring-paper">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </span>
  );
}

function Tile({ to, label, icon, tone, art, count }: { to: string; label: string; icon: LucideIcon; tone: Tone; art: string; count: number }) {
  return (
    <Link
      to={to}
      aria-label={count > 0 ? `${label} (${count} ใหม่)` : label}
      className="group flex flex-col items-center gap-2 rounded-[16px] px-1 text-center"
    >
      <TileFace icon={icon} tone={tone} art={art} count={count} />
      <span className="text-[13px] leading-tight font-semibold text-ink-2 group-hover:text-ink">{label}</span>
    </Link>
  );
}

function ProfileNudge() {
  const { can, data } = useP1();
  const me = useV1<MemberDetail>(can('profile.self.read') && data?.member ? '/me/profile' : null);
  const c = me.data?.completion;
  if (!c || c.percent >= 100) return null;
  return (
    <Link
      to="/my-profile"
      className="card flex items-center gap-4 px-4 py-3.5 transition-shadow hover:shadow-[var(--shadow-lift)] sm:px-5"
      aria-label={`โปรไฟล์ครบ ${c.percent}% เติมให้ครบ`}
    >
      <span aria-hidden className="relative grid size-12 shrink-0 place-items-center">
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" className="stroke-ground-2" />
          <circle
            cx="18"
            cy="18"
            r="15.5"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            className="stroke-brand"
            strokeDasharray={`${(c.percent / 100) * 97.4} 97.4`}
          />
        </svg>
        <span className="num text-[13px] font-bold">{c.percent}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-bold">เติมโปรไฟล์ให้ครบ</span>
        <span className="block truncate text-[14px] text-ink-3">
          {c.missing.length ? `ยังขาด ${c.missing.slice(0, 3).map((m) => LABEL.missing[m] ?? m).join(' · ')}` : 'อีกนิดเดียว'}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
    </Link>
  );
}

/** Admins only: three figures and the way into the full dashboard. */
function AdminOverview() {
  const dash = useV1<DashboardData>('/dashboard');
  const d = dash.data && dash.data.term ? dash.data : null;
  if (!d) return null;
  const figures = [
    { label: 'คณะทำงาน', value: d.coreTeamActive, unit: 'คน' },
    { label: 'ฝ่ายที่มีคน', value: d.departmentsActive, of: d.departmentsTotal },
    { label: 'ตำแหน่งว่าง', value: d.vacancies.length, alert: d.vacancies.length > 0 },
  ];
  return (
    <section aria-labelledby="home-overview" className="rounded-[24px] bg-ink px-5 py-5 text-white sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-overview" className="flex items-center gap-2 text-[16px] font-bold">
          <LayoutDashboard className="size-[18px] text-white/70" aria-hidden />
          ภาพรวมชมรม
          <span className="font-medium text-white/60">· {d.term.nameTh}</span>
        </h2>
        <Link to="/dashboard" className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/10 pr-2.5 pl-3.5 text-[13.5px] font-semibold hover:bg-white/15">
          แดชบอร์ด
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {figures.map((f) => (
          <div key={f.label} className="rounded-[16px] bg-white/[0.07] px-3 py-3">
            <dd className={cx('num text-[28px] leading-none font-bold', f.alert && 'text-brand-on-ink')}>
              {f.value}
              {f.of !== undefined && <span className="text-[16px] text-white/50">/{f.of}</span>}
              {f.unit && <span className="ml-1 text-[13px] font-medium text-white/60">{f.unit}</span>}
            </dd>
            <dt className="mt-1.5 text-[13px] font-medium text-white/70">{f.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

function shortName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

/** The executive board as story-style rings: tap a face to open that person's badge. */
function TeamRow({ chart }: { chart: OrgChart }) {
  const { can } = useP1();
  const seen = new Set<string>();
  const board = chart.nodes.filter((n) => n.tier === 'EXECUTIVE' && !seen.has(n.memberId) && seen.add(n.memberId));
  if (!board.length) return null;
  const linkable = can('directory.read');
  return (
    <section aria-labelledby="home-team" className="card px-4 pt-4 pb-3 sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-team" className="text-[17px] font-bold">
          ทีมบริหาร
        </h2>
        <Link to="/organization/chart" className="flex items-center gap-0.5 text-[14px] font-semibold text-brand-ink hover:underline">
          ผังองค์กร
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <ul className="-mx-4 mt-3 flex snap-x gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:-mx-5 sm:px-4">
        {board.map((n) => {
          const face = (
            <>
              <span className="rounded-full bg-[conic-gradient(from_200deg,var(--color-brand),#f2a33a,var(--color-brand))] p-[3px]">
                <span className="block rounded-full bg-paper p-[3px]">
                  <MemberAvatar id={n.memberId} name={n.name} hasPhoto={n.hasPhoto} size="lg" className="size-[60px]" />
                </span>
              </span>
              <span className="mt-1.5 block w-full truncate text-[14px] font-bold">{n.nickname ?? shortName(n.name)}</span>
              <span className="block w-full truncate text-[12.5px] text-ink-3">{n.positionTh}</span>
            </>
          );
          return (
            <li key={n.memberId} className="w-[88px] shrink-0 snap-start">
              {linkable ? (
                <Link to={`/directory/${n.memberId}`} aria-label={`${n.name} ${n.positionTh}`} className="flex flex-col items-center rounded-[16px] px-1 py-1 text-center transition-transform active:scale-95">
                  {face}
                </Link>
              ) : (
                <div className="flex flex-col items-center px-1 py-1 text-center">{face}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LatestNotifications() {
  const { markRead } = useNotifications();
  const list = useV1Page<NotificationItem>('/notifications?page=1&pageSize=4');
  return (
    <section aria-labelledby="home-news" className="card px-4 pt-4 pb-2 sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-news" className="text-[17px] font-bold">
          ล่าสุดสำหรับคุณ
        </h2>
        <Link to="/notifications" className="flex items-center gap-0.5 text-[14px] font-semibold text-brand-ink hover:underline">
          ทั้งหมด
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      {list.rows.length === 0 ? (
        <p className="flex items-center gap-3 py-6 text-[14.5px] text-ink-3">
          <span aria-hidden className="grid size-10 place-items-center rounded-[13px] bg-ground">
            <BellOff className="size-5" />
          </span>
          {list.loading ? 'กำลังโหลด…' : 'ยังไม่มีอะไรใหม่ เรื่องสำคัญจากชมรมจะขึ้นตรงนี้'}
        </p>
      ) : (
        <ul className="mt-1">
          {list.rows.map((n) => {
            const Icon = kindIcon(n.kind);
            const unread = !n.readAt;
            return (
              <li key={n.id} className="border-b border-rule-soft last:border-0">
                <Link
                  to={safeLink(n.link)}
                  onClick={() => unread && void markRead([n.id]).catch(() => {})}
                  className="flex items-center gap-3 py-3"
                >
                  <span aria-hidden className={cx('grid size-10 shrink-0 place-items-center rounded-[13px] [&>svg]:size-5', unread ? 'bg-brand-soft text-brand' : 'bg-ground text-ink-2')}>
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate text-[15px]', unread ? 'font-bold' : 'font-semibold text-ink-2')}>{n.title}</span>
                    <span className="block truncate text-[13px] text-ink-3">
                      {relativeThai(n.createdAt)}
                      {n.body && ` · ${n.body}`}
                    </span>
                  </span>
                  {unread && <span aria-label="ยังไม่อ่าน" className="size-2.5 shrink-0 rounded-full bg-brand" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
