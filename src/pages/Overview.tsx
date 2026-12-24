import {
  ArrowRight,
  CalendarCheck,
  ChevronRight,
  Circle,
  CircleDot,
  ListPlus,
  Megaphone,
  Package,
  Pin,
  ReceiptText,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { errorMessage, post } from '../lib/api';
import { dateShort, dateTH, greeting, relativeDue, todayISO } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { departmentLabel, LABELS, type InboxItem, type Overview } from '../shared/erp';
import { ActionButton, AmountAside, Card, loanRoute, RouteLine, Status, txRoute, type StatusKind } from '../ui/Card';
import { CapacityBar } from '../ui/CapacityBar';
import { EventRow } from '../ui/EventRow';
import { Button, cx, EmptyState, ErrorNote, Money, SectionHead, Spinner, Tag } from '../ui/primitives';
import { useToast } from '../ui/Sheet';

const INBOX: Record<InboxItem['kind'], { label: string; short: string; icon: LucideIcon; path: string }> = {
  applicant: { label: 'ใบสมัครสมาชิก', short: 'ใบสมัคร', icon: UserPlus, path: '/members' },
  expense: { label: 'ใบเบิกเงิน', short: 'ใบเบิก', icon: ReceiptText, path: '/finance' },
  loan: { label: 'ขอยืมครุภัณฑ์', short: 'ยืมของ', icon: Package, path: '/assets' },
  overdue: { label: 'เลยกำหนดคืน', short: 'เลยกำหนด', icon: Package, path: '/assets' },
};

function decisionPath(item: InboxItem): string {
  if (item.kind === 'applicant') return `/members/${item.id}/decision`;
  if (item.kind === 'expense') return `/finance/transactions/${item.id}/decision`;
  return `/loans/${item.id}/decision`;
}

function SeeAll({ to, label = 'ทั้งหมด' }: { to: string; label?: string }) {
  return (
    <Link to={to} className="flex h-11 items-center gap-0.5 rounded-[12px] px-2 text-[15.5px] font-semibold text-ink-2 hover:text-ink">
      {label}
      <ChevronRight className="size-[18px]" aria-hidden />
    </Link>
  );
}

// ── The one sign per screen: what to do next ──

function NextPlate({
  eyebrow,
  title,
  chips,
  to,
  href,
  cta,
}: {
  eyebrow?: string;
  title: ReactNode;
  chips?: { label: string; n: number }[];
  to?: string;
  href?: string;
  cta: string;
}) {
  const { navigate } = useRouter();
  const go = () => {
    if (href) document.getElementById(href)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (to) navigate(to);
  };
  return (
    <section aria-label="ถัดไปของคุณ" className="animate-rise rounded-[24px] bg-ink px-5 py-5 text-white md:px-7 md:py-6">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[26px] leading-tight font-bold md:text-[30px]">{title}</p>
          {eyebrow && <p className="mt-1.5 text-[15.5px] text-white/75">{eyebrow}</p>}
        </div>
        <button
          type="button"
          onClick={go}
          aria-label={cta}
          className="grid size-[60px] shrink-0 place-items-center rounded-full bg-brand transition-[background-color,transform] hover:bg-brand-hover active:scale-95"
        >
          <ArrowRight className="size-7 stroke-[2.5]" aria-hidden />
        </button>
      </div>
      {chips && chips.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {chips.map((c) => (
            <li key={c.label} className="flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-semibold shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.28)]">
              {c.label}
              <span className="num text-brand-on-ink">{c.n}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function nextFor(data: Overview, isCommittee: boolean): Parameters<typeof NextPlate>[0] {
  const actionable = data.inbox.filter((i) => i.kind !== 'overdue');
  if (isCommittee && actionable.length) {
    const kinds = (['expense', 'applicant', 'loan'] as const)
      .map((k) => ({ label: INBOX[k].short, n: actionable.filter((i) => i.kind === k).length }))
      .filter((c) => c.n > 0);
    return { title: `รออนุมัติ ${actionable.length} เรื่อง`, chips: kinds, href: 'approvals', cta: 'ไปที่รายการรออนุมัติ' };
  }
  const lateLoan = data.myLoans.find((l) => l.status === 'out' && relativeDue(l.dueOn)?.tone !== 'ok');
  if (lateLoan) return { title: `คืน ${lateLoan.assetName}`, eyebrow: relativeDue(lateLoan.dueOn)?.text, to: '/assets', cta: 'ดูของที่ยืม' };
  const task = [...data.myTasks]
    .filter((t) => t.status !== 'done')
    .sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999'))[0];
  if (task) {
    const due = relativeDue(task.dueOn);
    return { title: task.title, eyebrow: due ? `งานถัดไป · ${due.text}` : 'งานถัดไป', to: '/tasks', cta: 'เปิดงาน' };
  }
  const ev = data.upcoming[0];
  if (ev) return { title: ev.title, eyebrow: `กิจกรรมถัดไป · ${dateShort(ev.startsAt)}`, to: '/events', cta: 'ดูกิจกรรม' };
  return { title: 'วันนี้ไม่มีอะไรค้าง', to: '/events', cta: 'ดูกิจกรรมทั้งหมด' };
}

// ── Quick actions ──

function QuickActions({ isCommittee }: { isCommittee: boolean }) {
  const items: { label: string; to: string; icon: LucideIcon }[] = [
    { label: 'เขียนใบเบิก', to: '/finance?new=expense', icon: ReceiptText },
    { label: 'ขอยืมของ', to: '/assets?new=1', icon: Package },
    { label: 'เพิ่มงาน', to: '/tasks?new=1', icon: ListPlus },
    { label: isCommittee ? 'เช็คชื่อ' : 'ลงกิจกรรม', to: '/events', icon: CalendarCheck },
  ];
  return (
    <nav aria-label="ทางลัด" className="grid grid-cols-4 gap-2.5 md:gap-3">
      {items.map(({ label, to, icon: Icon }) => (
        <Link
          key={label}
          to={to}
          className="card flex flex-col items-center justify-center gap-2 px-1 py-4 text-center text-[14.5px] leading-tight font-semibold transition-shadow hover:shadow-[var(--shadow-lift)] md:flex-row md:justify-start md:gap-3 md:px-4 md:text-left md:text-[16px]"
        >
          <Icon className="size-7 shrink-0 stroke-[1.9] md:size-6" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

// ── Approvals ──

function ApprovalCard({ item, onDone }: { item: InboxItem; onDone: () => void }) {
  const toast = useToast();
  const { navigate } = useRouter();
  const { profile } = useSession();
  const [decided, setDecided] = useState<StatusKind | null>(null);
  const meta = INBOX[item.kind];
  const Icon = meta.icon;

  const decide = async (decision: 'approve' | 'reject') => {
    try {
      await post(decisionPath(item), { decision });
      setDecided(decision === 'approve' ? (item.kind === 'applicant' ? 'active' : 'approved') : 'rejected');
      window.setTimeout(onDone, 1200);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const meta2 =
    item.kind === 'applicant'
      ? item.title
      : item.kind === 'overdue'
        ? `${item.who} · ครบกำหนด ${dateShort(item.date)}`
        : `${meta.short} · ${item.who} · ${dateShort(item.date)}`;

  return (
    <Card
      className={cx('animate-rise', decided && 'opacity-90')}
      icon={<Icon />}
      title={item.kind === 'applicant' ? item.who : item.title}
      meta={meta2}
      aside={item.amount !== null ? <AmountAside value={Math.round(item.amount).toLocaleString('th-TH')} /> : undefined}
      status={decided ? <Status kind={decided} by={profile?.displayName} at={new Date().toISOString()} fresh /> : undefined}
      footer={
        decided ? undefined : item.kind === 'overdue' ? (
          <Button className="w-full" onClick={() => navigate(meta.path)} icon={<ArrowRight />}>
            ไปที่รายการยืม
          </Button>
        ) : (
          <div className="grid w-full grid-cols-2 gap-2.5">
            <ActionButton kind="approved" label={item.kind === 'applicant' ? 'รับเข้าชมรม' : 'อนุมัติ'} onPress={() => decide('approve')} />
            <ActionButton kind="rejected" label="ไม่อนุมัติ" onPress={() => decide('reject')} />
          </div>
        )
      }
    />
  );
}

function Approvals({ items, onDone }: { items: InboxItem[]; onDone: () => void }) {
  return (
    <section aria-labelledby="approvals" className="scroll-mt-6">
      <SectionHead id="approvals" title="รออนุมัติ" count={items.length} />
      {items.length === 0 ? (
        <EmptyState title="ไม่มีเรื่องรออนุมัติ" body="ใบสมัคร ใบเบิก และคำขอยืมที่ต้องให้กรรมการตัดสินจะขึ้นที่นี่" />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {items.map((item) => (
            <ApprovalCard key={`${item.kind}-${item.id}`} item={item} onDone={onDone} />
          ))}
        </div>
      )}
    </section>
  );
}

// ── Events, requests, tasks ──

function Upcoming({ events }: { events: Overview['upcoming'] }) {
  return (
    <section aria-labelledby="upcoming">
      <SectionHead id="upcoming" title="กิจกรรมถัดไป" action={<SeeAll to="/events" />} />
      {events.length === 0 ? (
        <EmptyState title="ยังไม่มีกิจกรรมที่กำลังจะมาถึง" />
      ) : (
        <ul className="card divide-y-[1.5px] divide-rule-soft px-5">
          {events.map((e) => (
            <li key={e.id}>
              <Link to="/events" className="block py-4">
                <EventRow event={e} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MyRequests({ data }: { data: Overview }) {
  if (!data.myRequests.length && !data.myLoans.length) return null;
  return (
    <section aria-labelledby="requests">
      <SectionHead id="requests" title="คำขอของฉัน" />
      <div className="grid gap-3 xl:grid-cols-2">
        {data.myRequests.map((t) => (
          <Link key={t.id} to="/finance" className="block rounded-[20px]">
            <Card
              icon={<ReceiptText />}
              title={t.title}
              docNo={t.docNo}
              aside={<AmountAside value={Math.round(t.amount).toLocaleString('th-TH')} />}
              className="h-full transition-shadow hover:shadow-[var(--shadow-lift)]"
            >
              <RouteLine stops={txRoute(t)} className="mt-1" />
            </Card>
          </Link>
        ))}
        {data.myLoans.map((l) => (
          <Link key={l.id} to="/assets" className="block rounded-[20px]">
            <Card
              icon={<Package />}
              title={l.assetName}
              docNo={l.docNo}
              className="h-full transition-shadow hover:shadow-[var(--shadow-lift)]"
            >
              <RouteLine stops={loanRoute(l)} className="mt-1" />
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}

function DuePill({ dueOn }: { dueOn: string | null }) {
  const due = relativeDue(dueOn);
  if (!due) return null;
  return (
    <Tag tone={due.tone === 'ok' ? 'neutral' : 'brand'} className="num shrink-0 px-3 py-1 text-[14px]">
      {due.text}
    </Tag>
  );
}

function MyTasks({ tasks }: { tasks: Overview['myTasks'] }) {
  return (
    <section aria-labelledby="mytasks">
      <SectionHead id="mytasks" title="งานของฉัน" count={tasks.length} action={<SeeAll to="/tasks" />} />
      {tasks.length === 0 ? (
        <EmptyState
          title="ไม่มีงานค้าง"
          body="งานที่คุณรับผิดชอบจะแสดงที่นี่"
          action={
            <Link to="/tasks?new=1" className="text-[16px] font-semibold text-brand-ink underline">
              เพิ่มงานใหม่
            </Link>
          }
        />
      ) : (
        <ul className="card divide-y-[1.5px] divide-rule-soft">
          {tasks.map((t) => {
            const StateIcon = t.status === 'todo' ? Circle : CircleDot;
            return (
              <li key={t.id}>
                <Link to="/tasks" className="flex min-h-[72px] items-center gap-3.5 px-5 py-3.5">
                  <StateIcon className={cx('size-6 shrink-0 stroke-[2]', t.status === 'todo' ? 'text-rule' : 'text-ink')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16.5px] leading-snug font-semibold">{t.title}</span>
                    <span className="text-[14.5px] text-ink-3">
                      {LABELS.taskStatus[t.status]} · {departmentLabel(t.division)}
                    </span>
                  </span>
                  <DuePill dueOn={t.dueOn} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Budget({ data }: { data: NonNullable<Overview['finance']> }) {
  return (
    <section aria-labelledby="budget" className="card px-5 py-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="budget" className="text-[17px] font-bold">
          เงินชมรม
        </h2>
        <SeeAll to="/finance" label="บัญชี" />
      </div>
      <div className="mt-1 text-[14.5px] text-ink-3">ยอดคงเหลือ (บาท)</div>
      <div className={cx('num text-[40px] leading-tight font-bold', data.balance < 0 && 'text-brand-ink')}>
        <Money value={data.balance} />
      </div>
      <dl className="num mt-4 grid grid-cols-3 gap-2 rounded-[14px] bg-ground px-3.5 py-3 text-[15px]">
        <div>
          <dt className="text-[13.5px] text-ink-3">รับ</dt>
          <dd className="font-semibold">
            <Money value={data.income} />
          </dd>
        </div>
        <div>
          <dt className="text-[13.5px] text-ink-3">จ่าย</dt>
          <dd className="font-semibold">
            <Money value={data.expense} />
          </dd>
        </div>
        <div>
          <dt className="text-[13.5px] text-ink-3">รออนุมัติ</dt>
          <dd className="font-semibold">
            <Money value={data.pendingExpense} />
          </dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-col gap-4">
        {data.budgets.length === 0 ? (
          <p className="text-[15px] text-ink-3">ยังไม่ได้ตั้งงบประมาณ ตั้งได้ที่หน้าการเงิน</p>
        ) : (
          data.budgets.slice(0, 4).map((b) => <CapacityBar key={b.id} name={b.name} cap={b.cap} spent={b.spent} pending={b.pending} compact />)
        )}
      </div>
    </section>
  );
}

function News({ items }: { items: Overview['announcements'] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="news">
      <SectionHead id="news" title="ประกาศล่าสุด" action={<SeeAll to="/announcements" />} />
      <ul className="card divide-y-[1.5px] divide-rule-soft">
        {items.slice(0, 3).map((n) => (
          <li key={n.id}>
            <Link to="/announcements" className="flex gap-3.5 px-5 py-4">
              <Megaphone className="mt-0.5 size-5 shrink-0 text-ink-3" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  {n.isPinned && <Pin className="size-4 shrink-0" aria-label="ปักหมุด" />}
                  <span className="truncate text-[16.5px] font-semibold">{n.title}</span>
                  {n.category === 'ด่วน' && <Tag tone="brand">ด่วน</Tag>}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[15px] text-ink-2">{n.body}</span>
                <span className="mt-1 block text-[13.5px] text-ink-3">
                  {n.authorName} · {dateShort(n.createdAt)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OverviewPage() {
  const { profile, isCommittee } = useSession();
  const { data, error, loading, reload } = useResource<Overview>('/overview');
  const firstName = profile?.displayName.split(/\s+/)[0] ?? '';

  return (
    <>
      <PageHeader title={`${greeting()} ${firstName}`} description={dateTH(todayISO())} />
      <PageBody>
        {loading && !data ? (
          <Spinner />
        ) : error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : data ? (
          <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr]">
            <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">
              <NextPlate {...nextFor(data, isCommittee)} />
              <QuickActions isCommittee={isCommittee} />
              {isCommittee && <Approvals items={data.inbox} onDone={reload} />}
            </div>
            <aside className="flex min-w-0 flex-col gap-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <Upcoming events={data.upcoming} />
              {data.finance && <Budget data={data.finance} />}
            </aside>
            <div className="flex min-w-0 flex-col gap-8 lg:col-start-1 lg:row-start-2">
              <MyRequests data={data} />
              <MyTasks tasks={data.myTasks} />
              <News items={data.announcements} />
            </div>
          </div>
        ) : null}
      </PageBody>
    </>
  );
}
