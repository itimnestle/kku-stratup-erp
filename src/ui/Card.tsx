import { Check, Clock3, PackageCheck, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { dateShort, dateTH, initials } from '../lib/format';
import type { Loan, Transaction } from '../shared/erp';
import { Button, cx, Picto } from './primitives';

// ── Card: the unit of record ──

interface CardProps {
  /** Pictogram shown as the card's module mark. */
  icon?: ReactNode;
  docNo?: string | null;
  title?: ReactNode;
  meta?: ReactNode;
  /** Top-right slot, e.g. an amount. */
  aside?: ReactNode;
  /** Current state of the record (a <Status>). */
  status?: ReactNode;
  className?: string;
  children?: ReactNode;
  footer?: ReactNode;
  onOpen?: () => void;
}

export function Card({ icon, docNo, title, meta, aside, status, className, children, footer, onOpen }: CardProps) {
  const clickable = Boolean(onOpen);
  const hasBody = (children !== undefined && children !== null && children !== false) || Boolean(status);
  return (
    <article
      className={cx(
        'card group/card transition-[box-shadow,transform,opacity] duration-200',
        clickable && 'cursor-pointer hover:shadow-[var(--shadow-lift)]',
        className
      )}
      onClick={onOpen}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpen?.();
              }
            }
          : undefined
      }
      tabIndex={clickable ? 0 : undefined}
      role={clickable ? 'button' : undefined}
    >
      {(title || docNo || meta || aside) && (
        <header className={cx('flex items-start gap-3.5 px-5 pt-5', !hasBody && !footer && 'pb-5', !hasBody && Boolean(footer) && 'pb-4')}>
          {icon && <Picto>{icon}</Picto>}
          <div className="min-w-0 flex-1">
            {title && <h3 className="text-[17px] leading-snug font-semibold text-ink">{title}</h3>}
            {meta && <div className="mt-0.5 text-[14.5px] text-ink-3">{meta}</div>}
            {docNo && <div className="docno mt-0.5">{docNo}</div>}
          </div>
          {aside && <div className="shrink-0 text-right">{aside}</div>}
        </header>
      )}
      {hasBody && (
        <div className="px-5 pt-3.5 pb-5">
          {children}
          {status && <div className={cx(children ? 'mt-3.5' : undefined)}>{status}</div>}
        </div>
      )}
      {footer && <footer className="flex flex-wrap items-center gap-2.5 px-5 pb-5">{footer}</footer>}
    </article>
  );
}

/** Amount for a card's aside: tabular figures with a small unit below. */
export function AmountAside({ value, unit = 'บาท' }: { value: string; unit?: string }) {
  return (
    <div className="num text-[20px] leading-tight font-bold">
      {value}
      <span className="block text-[13px] font-medium text-ink-3">{unit}</span>
    </div>
  );
}

// ── Status: who decided what, and when ──

export type StatusKind = 'approved' | 'rejected' | 'pending' | 'received' | 'returned' | 'out' | 'attended' | 'active' | 'done';

const STATUS: Record<StatusKind, { word: string; tone: 'go' | 'neutral'; icon: ReactNode }> = {
  approved: { word: 'อนุมัติแล้ว', tone: 'go', icon: <Check /> },
  active: { word: 'รับเข้าชมรมแล้ว', tone: 'go', icon: <Check /> },
  rejected: { word: 'ไม่อนุมัติ', tone: 'neutral', icon: <X /> },
  pending: { word: 'รอพิจารณา', tone: 'neutral', icon: <Clock3 /> },
  received: { word: 'รับเงินแล้ว', tone: 'go', icon: <Check /> },
  returned: { word: 'คืนแล้ว', tone: 'go', icon: <Check /> },
  out: { word: 'ส่งมอบแล้ว', tone: 'go', icon: <PackageCheck /> },
  attended: { word: 'เข้าร่วมแล้ว', tone: 'go', icon: <Check /> },
  done: { word: 'เสร็จแล้ว', tone: 'go', icon: <Check /> },
};

/** Which status a money request carries once decided; null while it waits. */
export function txStatus(t: Pick<Transaction, 'status' | 'kind'>): StatusKind | null {
  if (t.status === 'rejected') return 'rejected';
  if (t.status === 'approved') return t.kind === 'income' ? 'received' : 'approved';
  return null;
}

interface StatusProps {
  kind: StatusKind;
  by?: string | null;
  at?: string | null;
  size?: 'sm' | 'md' | 'lg';
  /** Just decided: play the arrival animation. */
  fresh?: boolean;
  word?: string;
  className?: string;
}

/** A decided state: pill with the outcome, followed by who and when. */
export function Status({ kind, by, at, size = 'md', fresh, word, className }: StatusProps) {
  const s = STATUS[kind];
  const label = word ?? s.word;
  const signer = by ? (size === 'sm' ? initials(by) : by) : null;
  const when = at ? (size === 'lg' ? dateTH(at) : dateShort(at)) : null;
  const pill = (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap',
        s.tone === 'go' ? 'bg-go-soft text-go' : 'bg-ground-2 text-ink-2',
        size === 'sm' && 'px-2.5 py-0.5 text-[13.5px] [&_svg]:size-3.5 [&_svg]:stroke-[2.75]',
        size === 'md' && 'px-3 py-1 text-[14.5px] [&_svg]:size-4 [&_svg]:stroke-[2.75]',
        size === 'lg' && 'px-4 py-2 text-[17px] [&_svg]:size-5 [&_svg]:stroke-[2.75]'
      )}
    >
      {s.icon}
      {label}
    </span>
  );
  return (
    <span
      className={cx('inline-flex flex-wrap items-center gap-x-2 gap-y-1', fresh && 'animate-pop', className)}
      aria-label={`${label}${by ? ` โดย ${by}` : ''}${at ? ` ${dateTH(at)}` : ''}`}
      role="img"
    >
      {pill}
      {(signer || when) && (
        <span className={cx('num text-ink-3', size === 'lg' ? 'text-[15px]' : 'text-[13.5px]')}>
          {signer}
          {signer && when ? ' · ' : ''}
          {when}
        </span>
      )}
    </span>
  );
}

/** A decision button: the positive outcome is the brand action, the negative is an outline. */
export function ActionButton({
  kind,
  label,
  onPress,
  disabled,
  className,
}: {
  kind: StatusKind;
  label?: string;
  onPress: () => Promise<unknown> | void;
  disabled?: boolean;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const negative = kind === 'rejected';
  return (
    <Button
      variant={negative ? 'secondary' : 'primary'}
      icon={negative ? undefined : <Check />}
      busy={busy}
      disabled={disabled}
      className={className}
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
    >
      {label ?? STATUS[kind].word}
    </Button>
  );
}

// ── Route: the stops a request passes through, all drawn at one scale ──

export interface RouteStop {
  label: string;
  /** Who / when, under the label. */
  sub?: string | null;
  state: 'done' | 'now' | 'todo' | 'stopped';
}

export function RouteLine({ stops, className }: { stops: RouteStop[]; className?: string }) {
  return (
    <ol className={cx('grid', className)} style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}>
      {stops.map((s, i) => {
        const reached = s.state === 'done' || s.state === 'now' || s.state === 'stopped';
        return (
          <li
            key={`${s.label}-${i}`}
            className={cx(
              'relative flex flex-col items-center gap-1.5 px-0.5 text-center text-[13.5px] leading-tight font-semibold',
              s.state === 'todo' ? 'text-ink-3' : 'text-ink'
            )}
            aria-current={s.state === 'now' ? 'step' : undefined}
          >
            {i > 0 && (
              <span
                aria-hidden
                className={cx('absolute top-[11px] right-1/2 h-1 w-full rounded-full', reached ? 'bg-go' : 'bg-rule')}
              />
            )}
            <span
              aria-hidden
              className={cx(
                'relative z-[1] grid size-[26px] place-items-center rounded-full [&_svg]:size-[15px] [&_svg]:stroke-[3.25]',
                s.state === 'done' && 'bg-go text-white',
                s.state === 'now' && 'bg-paper shadow-[inset_0_0_0_4px_var(--color-brand)]',
                s.state === 'todo' && 'bg-paper shadow-[inset_0_0_0_3px_var(--color-rule)]',
                s.state === 'stopped' && 'bg-ink-3 text-white'
              )}
            >
              {s.state === 'done' && <Check />}
              {s.state === 'stopped' && <X />}
            </span>
            <span>{s.label}</span>
            {s.sub && <span className="num text-[12.5px] font-medium text-ink-3">{s.sub}</span>}
            <span className="sr-only">
              {s.state === 'done' ? ' (ผ่านแล้ว)' : s.state === 'now' ? ' (ขั้นปัจจุบัน)' : s.state === 'stopped' ? ' (สิ้นสุด)' : ''}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Where a money request is on its way: submitted, under review, decided. */
export function txRoute(t: Pick<Transaction, 'status' | 'kind' | 'createdAt' | 'decidedAt' | 'decidedByName'>): RouteStop[] {
  const decided = t.decidedAt ? dateShort(t.decidedAt) : null;
  const finalLabel = t.kind === 'income' ? 'รับเงินแล้ว' : 'อนุมัติ';
  return [
    { label: t.kind === 'income' ? 'บันทึก' : 'ส่งแล้ว', sub: dateShort(t.createdAt), state: 'done' },
    { label: 'กรรมการดู', sub: t.status === 'pending' ? 'ตอนนี้' : null, state: t.status === 'pending' ? 'now' : 'done' },
    t.status === 'rejected'
      ? { label: 'ไม่อนุมัติ', sub: decided, state: 'stopped' }
      : { label: finalLabel, sub: decided, state: t.status === 'approved' ? 'done' : 'todo' },
  ];
}

/** Where a loan is on its way: requested, handed over, returned. */
export function loanRoute(l: Pick<Loan, 'status' | 'createdAt' | 'decidedAt' | 'returnedAt' | 'dueOn'>): RouteStop[] {
  if (l.status === 'rejected') {
    return [
      { label: 'ขอยืม', sub: dateShort(l.createdAt), state: 'done' },
      { label: 'ไม่อนุมัติ', sub: l.decidedAt ? dateShort(l.decidedAt) : null, state: 'stopped' },
      { label: 'คืนของ', state: 'todo' },
    ];
  }
  return [
    { label: 'ขอยืม', sub: dateShort(l.createdAt), state: 'done' },
    {
      label: 'รับของ',
      sub: l.status === 'requested' ? 'รออนุมัติ' : l.decidedAt ? dateShort(l.decidedAt) : null,
      state: l.status === 'requested' ? 'now' : 'done',
    },
    {
      label: 'คืนของ',
      sub: l.status === 'returned' ? (l.returnedAt ? dateShort(l.returnedAt) : null) : `ภายใน ${dateShort(l.dueOn)}`,
      state: l.status === 'returned' ? 'done' : l.status === 'out' ? 'now' : 'todo',
    },
  ];
}
