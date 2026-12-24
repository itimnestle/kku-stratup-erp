import { Component, lazy, Suspense, useEffect, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { Link, matchPath, RouterProvider, useRouter } from './lib/router';
import { SessionProvider, useSession } from './lib/session';
import { authConfigError } from './lib/supabase';
import { P1SessionProvider, useP1 } from './p1/session';
import { NotificationsProvider } from './p1/notify/NotificationsProvider';
import { CLUB_WORK, P1Shell, PageBody } from './p1/Shell';
import { NotFound } from './p1/ui';
import {
  AcceptInvitePage,
  AccessBlockedPage,
  AccessDeniedPage,
  AccessPendingPage,
  hasPendingInvite,
  rememberInviteToken,
  SessionErrorPage,
} from './p1/pages/AccessPages';
import { LoginPage } from './pages/Login';
import { Button, EmptyState, Spinner } from './ui/primitives';
import { ToastProvider } from './ui/Sheet';
import { isFestiveSeason } from './p1/seasonal/season';

// Christmas → New Year 2570 decoration. Outside the window the chunk is never fetched.
const SeasonalDecor = lazy(() => import('./p1/seasonal/SeasonalDecor'));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function named<P>(load: () => Promise<Record<string, any>>, key: string) {
  return lazy(async () => ({ default: (await load())[key] as ComponentType<P> }));
}

// ── Phase 1 pages (each loads on first visit) ──
type OrgSection = 'chart' | 'departments' | 'positions' | 'terms' | 'appointments';
type AdminSection = 'users' | 'invitations' | 'roles' | 'master-data' | 'import' | 'audit';
const HomePage = named<object>(() => import('./p1/pages/HomePage'), 'HomePage');
const DashboardPage = named<object>(() => import('./p1/pages/org/DashboardPage'), 'DashboardPage');
const OrganizationPage = named<{ section: OrgSection }>(() => import('./p1/pages/org/OrganizationPage'), 'OrganizationPage');
const CoreTeamPage = named<object>(() => import('./p1/pages/members/CoreTeamPage'), 'CoreTeamPage');
const MemberNewPage = named<object>(() => import('./p1/pages/members/MemberNewPage'), 'MemberNewPage');
const MemberDetailPage = named<{ id: string }>(() => import('./p1/pages/members/MemberDetailPage'), 'MemberDetailPage');
const MyProfilePage = named<object>(() => import('./p1/pages/members/MyProfilePage'), 'MyProfilePage');
const DirectoryPage = named<object>(() => import('./p1/pages/directory/DirectoryPage'), 'DirectoryPage');
const DirectoryProfilePage = named<{ id: string }>(() => import('./p1/pages/directory/DirectoryProfilePage'), 'DirectoryProfilePage');
const SkillsPage = named<object>(() => import('./p1/pages/directory/SkillsPage'), 'SkillsPage');
const AdminPage = named<{ section: AdminSection }>(() => import('./p1/pages/admin/AdminPage'), 'AdminPage');
const NotificationsPage = named<object>(() => import('./p1/pages/NotificationsPage'), 'NotificationsPage');
// Public, no sign-in: what a scan of a member's card QR shows.
const PublicCardPage = named<{ token: string }>(() => import('./p1/pages/card/PublicCardPage'), 'PublicCardPage');
const PublicOrgPage = named<{ token: string }>(() => import('./p1/pages/org/PublicOrgPage'), 'PublicOrgPage');

// ── Legacy club-operations modules (frozen, ADR-003) ──
const AnnouncementsPage = named<object>(() => import('./pages/Announcements'), 'AnnouncementsPage');
const AssetsPage = named<object>(() => import('./pages/Assets'), 'AssetsPage');
const DocumentsPage = named<object>(() => import('./pages/Documents'), 'DocumentsPage');
const EventsPage = named<object>(() => import('./pages/Events'), 'EventsPage');
const CheckinPage = named<{ eventId: string }>(() => import('./pages/Events'), 'CheckinPage');
const FinancePage = named<object>(() => import('./pages/Finance'), 'FinancePage');
const TasksPage = named<object>(() => import('./pages/Tasks'), 'TasksPage');
const TeamsPage = named<object>(() => import('./pages/Teams'), 'TeamsPage');
const ApplicationPage = named<object>(() => import('./pages/Application'), 'ApplicationPage');

/*
 * Once the app is idle, fetch the code for the screens behind the tab bar so the first tap on a
 * tab opens instantly. Skipped when the browser asks to save data.
 */
const TAB_SCREENS = [
  () => import('./p1/pages/HomePage'),
  () => import('./p1/pages/directory/DirectoryPage'),
  () => import('./p1/pages/org/OrganizationPage'),
  () => import('./p1/pages/members/MyProfilePage'),
  () => import('./p1/pages/NotificationsPage'),
  () => import('./p1/pages/members/CoreTeamPage'),
];
function PrefetchScreens() {
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const run = () => TAB_SCREENS.forEach((load) => void load().catch(() => undefined));
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = globalThis.setTimeout(run, 2500);
    return () => globalThis.clearTimeout(t);
  }, []);
  return null;
}

const LEGACY = ['/tasks', '/events', '/announcements', '/finance', '/assets', '/documents', '/teams'];
const ORG_SECTIONS: OrgSection[] = ['chart', 'departments', 'positions', 'terms', 'appointments'];
const ADMIN_SECTIONS: AdminSection[] = ['users', 'invitations', 'roles', 'master-data', 'import', 'audit'];

function PageLoading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <Spinner label="กำลังโหลด" />
    </div>
  );
}

function Redirect({ to }: { to: string }) {
  const { navigate } = useRouter();
  useEffect(() => navigate(to, { replace: true }), [to, navigate]);
  return null;
}

function NotFoundPage() {
  return (
    <PageBody className="max-w-[560px] pt-16">
      <NotFound />
    </PageBody>
  );
}

/** Legacy modules keep their own approval (profiles.status) until a later phase migrates them. */
function LegacyGate({ children }: { children: ReactNode }) {
  const { ready, profile, profileError, isActive, refreshProfile } = useSession();
  const { canAny, state: p1State } = useP1();
  const clubMember = canAny(...CLUB_WORK);
  if (!ready) return <PageLoading />;
  if (profileError || !profile) {
    return (
      <PageBody className="max-w-[560px] pt-16">
        <EmptyState
          title="โหลดข้อมูลระบบงานเดิมไม่สำเร็จ"
          body={profileError ?? undefined}
          action={<Button onClick={() => void refreshProfile()}>ลองอีกครั้ง</Button>}
        />
      </PageBody>
    );
  }
  if (!isActive) {
    // Members come from the Phase 1 registry now; the old application form only makes sense for
    // someone the registry does not know. A former member (alumni) is told plainly instead.
    if (!clubMember && p1State === 'active') {
      return (
        <PageBody className="max-w-[560px] pt-16">
          <EmptyState
            title="ส่วนนี้สำหรับสมาชิกปัจจุบัน"
            body="งานชมรมเปิดให้ผู้ที่มีตำแหน่งในวาระปัจจุบัน หากคิดว่าควรเข้าได้ ติดต่อผู้ดูแลทะเบียนของชมรม"
            action={
              <Link to="/home">
                <Button>กลับหน้าแรก</Button>
              </Link>
            }
          />
        </PageBody>
      );
    }
    return <ApplicationPage />;
  }
  return <>{children}</>;
}

function CheckinOrEvents({ id }: { id: string }) {
  const { isCommittee } = useSession();
  return isCommittee ? <CheckinPage eventId={id} /> : <EventsPage />;
}

function legacyRoute(path: string): ReactNode | null {
  const checkin = matchPath('/events/:id', path);
  if (checkin) return <CheckinOrEvents id={checkin.id} />;
  switch (path) {
    case '/tasks':
      return <TasksPage />;
    case '/events':
      return <EventsPage />;
    case '/announcements':
      return <AnnouncementsPage />;
    case '/finance':
      return <FinancePage />;
    case '/assets':
      return <AssetsPage />;
    case '/documents':
      return <DocumentsPage />;
    case '/teams':
      return <TeamsPage />;
    default:
      return null;
  }
}

function DashboardRoute() {
  const { isAdmin } = useP1();
  return isAdmin ? <DashboardPage /> : <Redirect to="/home" />;
}

function SkillsRoute() {
  const { can } = useP1();
  return can('skills.catalog.manage') ? <SkillsPage /> : <Redirect to="/directory" />;
}

function Routes() {
  const { path } = useRouter();

  if (LEGACY.some((p) => path === p || path.startsWith(p + '/'))) {
    const page = legacyRoute(path);
    return page ? (
      <SessionProvider>
        <LegacyGate>{page}</LegacyGate>
      </SessionProvider>
    ) : (
      <NotFoundPage />
    );
  }

  const org = matchPath('/organization/:section', path);
  if (org) {
    const section = org.section as OrgSection;
    return ORG_SECTIONS.includes(section) ? <OrganizationPage section={section} /> : <NotFoundPage />;
  }
  const admin = matchPath('/admin/:section', path);
  if (admin) {
    const section = admin.section as AdminSection;
    return ADMIN_SECTIONS.includes(section) ? <AdminPage section={section} /> : <NotFoundPage />;
  }
  const member = matchPath('/core-team/:id', path);
  if (member) return member.id === 'new' ? <MemberNewPage /> : <MemberDetailPage id={member.id} />;
  const dir = matchPath('/directory/:id', path);
  if (dir) return <DirectoryProfilePage id={dir.id} />;

  switch (path) {
    case '/':
    case '/login': // already signed in (e.g. returning from the sign-in page)
      return <Redirect to="/home" />;
    case '/profile':
      return <Redirect to="/my-profile" />;
    case '/members':
      return <Redirect to="/core-team" />;
    case '/organization':
      return <Redirect to="/organization/chart" />;
    case '/admin':
      return <Redirect to="/admin/users" />;
    case '/home':
      return <HomePage />;
    case '/dashboard':
      // The figures dashboard is an admin screen; everyone else is sent to Home.
      return <DashboardRoute />;
    case '/core-team':
      return <CoreTeamPage />;
    case '/my-profile':
      return <MyProfilePage />;
    case '/directory':
      return <DirectoryPage />;
    case '/skills':
      // The skill catalog is an admin tool now (ข้อมูลหลัก); everyone else lands on the directory.
      return <SkillsRoute />;
    case '/notifications':
      return <NotificationsPage />;
    default:
      return <NotFoundPage />;
  }
}

function Gate() {
  const { state } = useP1();
  const { path } = useRouter();
  const inviting = path === '/accept-invite';
  if (inviting) rememberInviteToken();

  // Scanned card QR: public, never behind the sign-in screen.
  const scanned = matchPath('/c/:token', path);
  if (scanned) {
    return (
      <Suspense fallback={<PageLoading />}>
        <PublicCardPage token={scanned.token} />
      </Suspense>
    );
  }

  // Time-limited shared org chart: public while the link is valid (expiry enforced by the server).
  const sharedChart = matchPath('/o/:token', path);
  if (sharedChart) {
    return (
      <Suspense fallback={<PageLoading />}>
        <PublicOrgPage token={sharedChart.token} />
      </Suspense>
    );
  }

  if (authConfigError) {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div className="w-full max-w-[480px]">
          <EmptyState title="ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase" body={authConfigError} />
        </div>
      </div>
    );
  }
  if (state === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner label="กำลังโหลด" />
      </div>
    );
  }
  if (state === 'signed-out') {
    return <LoginPage notice={inviting ? 'เข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ เพื่อยืนยันคำเชิญ' : null} />;
  }
  if (state === 'error') return <SessionErrorPage />;
  // A pending invitation is accepted before anything else, whatever the account state.
  if ((inviting || hasPendingInvite()) && state !== 'blocked') return <AcceptInvitePage />;
  if (state === 'denied') return <AccessDeniedPage />;
  if (state === 'blocked') return <AccessBlockedPage />;
  if (state === 'pending' || state === 'no-access') return <AccessPendingPage />;
  return (
    <P1Shell>
      <PrefetchScreens />
      <Suspense fallback={<PageLoading />}>
        <Routes />
      </Suspense>
    </P1Shell>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error:', error, info);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div className="w-full max-w-[480px]">
          <EmptyState
            title="ระบบสะดุด"
            body="เกิดข้อผิดพลาดที่ไม่คาดคิด ลองโหลดหน้าใหม่อีกครั้ง"
            action={
              <Button variant="primary" onClick={() => window.location.reload()}>
                โหลดหน้าใหม่
              </Button>
            }
          />
        </div>
      </div>
    );
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider>
        <P1SessionProvider>
          <ToastProvider>
            <NotificationsProvider>
              <Gate />
            </NotificationsProvider>
          </ToastProvider>
        </P1SessionProvider>
      </RouterProvider>
      {isFestiveSeason() && (
        <Suspense fallback={null}>
          <SeasonalDecor />
        </Suspense>
      )}
    </ErrorBoundary>
  );
}
