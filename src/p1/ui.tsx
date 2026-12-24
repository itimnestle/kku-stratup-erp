import { ChevronLeft, ChevronRight, Lock, SearchX, ShieldAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from '../lib/router';
import { initials } from '../lib/format';
import { LABEL, type AccountStatus, type AppointmentStatus, type MemberStatus, type TermStatus } from '../shared/p1';
import { Sheet } from '../ui/Sheet';
import { Button, cx, EmptyState, Spinner, Tag, TextArea, type Tone } from '../ui/primitives';
import { fieldErrorsOf, messageOf } from './api';
import { usePhoto } from './hooks';

/** Photo through the authorized proxy, initials otherwise. Decorative unless `label` is set. */
export function MemberAvatar({
  id,
  name,
  hasPhoto,
  size = 'md',
  square = false,
  bust = 0,
  className,
  src,
}: {
  id?: string | null;
  name: string;
  hasPhoto?: boolean | null;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'badge';
  /** Rounded-square photo, as on a printed ID badge. */
  square?: boolean;
  bust?: number;
  className?: string;
  /** A ready-made photo URL (public token pages); null means "no photo". Skips the signed-in fetch. */
  src?: string | null;
}) {
  const fetched = usePhoto(src === undefined ? id : null, Boolean(hasPhoto) && src === undefined, bust);
  const url = src === undefined ? fetched : src;
  const box = cx(
    'inline-grid shrink-0 place-items-center overflow-hidden bg-ink font-semibold text-white',
    square ? (size === 'badge' ? 'rounded-[30px]' : 'rounded-[14px]') : 'rounded-full',
    size === 'sm' && 'size-8 text-[12.5px]',
    size === 'md' && 'size-10 text-[14px]',
    size === 'lg' && 'size-14 text-[19px]',
    size === 'xl' && 'size-24 text-[30px]',
    size === 'badge' && 'size-[min(58vw,232px)] text-[68px] sm:size-[216px]',
    className
  );
  return url ? (
    <img src={url} alt="" aria-hidden className={cx(box, 'object-cover')} />
  ) : (
    <span aria-hidden className={box}>
      {initials(name)}
    </span>
  );
}

const MEMBER_TONE: Record<MemberStatus, Tone> = { ACTIVE: 'go', INACTIVE: 'neutral', ALUMNI: 'dark', RESIGNED: 'brand', ARCHIVED: 'neutral' };
const APPT_TONE: Record<AppointmentStatus, Tone> = { PLANNED: 'brand', ACTIVE: 'go', CLOSED: 'neutral', CANCELLED: 'neutral' };
const TERM_TONE: Record<TermStatus, Tone> = { DRAFT: 'neutral', CURRENT: 'go', CLOSED: 'dark' };
const ACCOUNT_TONE: Record<AccountStatus, Tone> = { PENDING: 'brand', ACTIVE: 'go', BLOCKED: 'dark', REVOKED: 'neutral' };

export const MemberStatusTag = ({ s }: { s: MemberStatus }) => <Tag tone={MEMBER_TONE[s]}>{LABEL.memberStatus[s]}</Tag>;
export const AppointmentStatusTag = ({ s }: { s: AppointmentStatus }) => <Tag tone={APPT_TONE[s]}>{LABEL.appointmentStatus[s]}</Tag>;
export const TermStatusTag = ({ s }: { s: TermStatus }) => <Tag tone={TERM_TONE[s]}>{LABEL.termStatus[s]}</Tag>;
export const AccountStatusTag = ({ s }: { s: AccountStatus }) => <Tag tone={ACCOUNT_TONE[s]}>{LABEL.accountStatus[s]}</Tag>;

/** Previous / next with "page x of y"; hidden when everything fits on one page. */
export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <nav aria-label="เปลี่ยนหน้า" className="mt-5 flex items-center justify-between gap-3">
      <Button size="sm" icon={<ChevronLeft />} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ก่อนหน้า
      </Button>
      <p className="num text-[15px] text-ink-3">
        หน้า {page} จาก {pages} · {total.toLocaleString('th-TH')} รายการ
      </p>
      <Button size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        ถัดไป
        <ChevronRight />
      </Button>
    </nav>
  );
}

/** Loading / error / forbidden / empty wrapper for a fetched block. */
export function Loadable({
  loading,
  error,
  status,
  onRetry,
  empty,
  children,
}: {
  loading: boolean;
  error: string | null;
  status?: number | null;
  onRetry?: () => void;
  empty?: { when: boolean; title: string; body?: string; action?: ReactNode };
  children: ReactNode;
}) {
  if (error && status === 403) return <Forbidden message={error} />;
  if (error && status === 404) return <NotFound />;
  if (error) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4" role="alert">
        <p className="text-[16px] font-medium text-brand-ink">{error}</p>
        {onRetry && (
          <Button size="sm" onClick={onRetry}>
            ลองอีกครั้ง
          </Button>
        )}
      </div>
    );
  }
  if (loading) return <Spinner />;
  if (empty?.when) return <EmptyState title={empty.title} body={empty.body} action={empty.action} />;
  return <>{children}</>;
}

export function Forbidden({ message }: { message?: string }) {
  return (
    <EmptyState
      icon={<Lock />}
      title="ไม่มีสิทธิ์เข้าถึงส่วนนี้"
      body={message ?? 'บทบาทของคุณยังไม่ครอบคลุมข้อมูลนี้ หากคิดว่าควรเข้าถึงได้ ติดต่อผู้ดูแลระบบของชมรม'}
      action={
        <Link to="/home">
          <Button>กลับหน้าแรก</Button>
        </Link>
      }
    />
  );
}

export function NotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="ไม่พบหน้านี้หรือรายการนี้"
      body="ลิงก์อาจผิด รายการถูกย้าย หรือคุณไม่มีสิทธิ์เห็นรายการนี้"
      action={
        <Link to="/home">
          <Button>กลับหน้าแรก</Button>
        </Link>
      }
    />
  );
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-[14px] bg-brand-soft px-4 py-3 text-[15px] font-medium text-brand-ink">
      <ShieldAlert className="mr-2 inline size-[18px] align-[-3px]" aria-hidden />
      {messageOf(error)}
    </p>
  );
}

/**
 * Action that needs a written reason (status change, revoke, end appointment…). Opens a sheet,
 * collects the reason (+ optional extra fields), and shows server field errors inline.
 */
export function ReasonSheet({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  danger,
  minLength = 5,
  children,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  minLength?: number;
  children?: ReactNode;
  onConfirm: (reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const tooShort = reason.trim().length < minLength;
  const fe = fieldErrorsOf(error);
  const close = () => {
    setReason('');
    setError(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      setReason('');
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          <Button onClick={close}>ยกเลิก</Button>
          <Button variant={danger ? 'dark' : 'primary'} busy={busy} disabled={tooShort} onClick={() => void submit()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {description && <div className="text-[15.5px] text-ink-2">{description}</div>}
        {children}
        <TextArea
          label="เหตุผล (บันทึกลงประวัติการใช้งาน)"
          required
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint={`อย่างน้อย ${minLength} ตัวอักษร`}
          error={fe.reason}
        />
        {error && !fe.reason ? <ErrorBanner error={error} /> : null}
      </div>
    </Sheet>
  );
}

/** Thai date (Buddhist year) for 'YYYY-MM-DD' strings without time-zone drift. */
export function thaiDate(d: string | null | undefined, opts: { short?: boolean } = {}): string {
  if (!d) return '—';
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, day));
  return date.toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: opts.short ? 'short' : 'long', year: 'numeric' });
}

/** Half-open [startsOn, endsOn) shown as an inclusive range. */
export function thaiRange(startsOn: string, endsOn: string): string {
  const end = new Date(`${endsOn}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  return `${thaiDate(startsOn, { short: true })} – ${thaiDate(end.toISOString().slice(0, 10), { short: true })}`;
}

export function thaiDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
}

/** A labelled section panel used on detail and form pages. */
export function Panel({
  title,
  icon,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  /** A small icon tile before the title: lets the eye find the section before reading it. */
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('card px-5 py-5 sm:px-6', className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && (
            <h2 className="flex items-center gap-2.5 text-[18px] font-bold">
              {icon && <SectionIcon>{icon}</SectionIcon>}
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Soft square icon used in front of section titles. */
export function SectionIcon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden className={cx('grid size-9 shrink-0 place-items-center rounded-[11px] bg-ground text-ink [&_svg]:size-[19px] [&_svg]:stroke-[2.1]', className)}>
      {children}
    </span>
  );
}

/** Profile completion ring + label. */
export function CompletionMeter({ percent, size = 'md' }: { percent: number; size?: 'sm' | 'md' }) {
  const r = size === 'sm' ? 14 : 22;
  const c = 2 * Math.PI * r;
  const box = (r + 4) * 2;
  return (
    <span className="inline-flex items-center gap-2" title={`ความครบถ้วนของโปรไฟล์ ${percent}%`}>
      <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} aria-hidden className="-rotate-90">
        <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="var(--color-ground-2)" strokeWidth={size === 'sm' ? 4 : 5} />
        <circle
          cx={box / 2}
          cy={box / 2}
          r={r}
          fill="none"
          stroke={percent >= 80 ? 'var(--color-go)' : 'var(--color-brand)'}
          strokeWidth={size === 'sm' ? 4 : 5}
          strokeLinecap="round"
          strokeDasharray={`${(c * percent) / 100} ${c}`}
        />
      </svg>
      <span className={cx('num font-semibold', size === 'sm' ? 'text-[14px]' : 'text-[16px]')}>{percent}%</span>
      <span className="sr-only">ความครบถ้วนของโปรไฟล์</span>
    </span>
  );
}
