import type { LucideIcon } from 'lucide-react';
import { RefreshCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from '../../../lib/router';
import { addDays, LABEL, lastDayOf, type Permission } from '../../../shared/p1';
import { Sheet } from '../../../ui/Sheet';
import { Button, cx, SelectField } from '../../../ui/primitives';
import { fieldErrorsOf, V1Error } from '../../api';
import { useV1 } from '../../hooks';
import { ErrorBanner, thaiDate } from '../../ui';
import type { TermsResponse } from './orgTypes';

export const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString('th-TH');

/** Member names open the registry record for people who may read it, the directory card otherwise. */
export function memberHref(can: (p: Permission) => boolean, memberId: string): string {
  return can('members.read') ? `/core-team/${memberId}` : `/directory/${memberId}`;
}

export function displayName(name: string, nickname?: string | null): string {
  return nickname ? `${name} (${nickname})` : name;
}

/** All terms (newest first), with the business date and whether this person may manage them. */
export function useTerms(enabled = true) {
  return useV1<TermsResponse>(enabled ? '/organization/terms' : null);
}

/** 'YYYY-MM-DD' (exclusive end) ↔ inclusive last day shown in forms. */
export const lastDay = (endsOnExclusive: string) => lastDayOf(endsOnExclusive);
export const endFromLastDay = (last: string) => (last ? addDays(last, 1) : '');

export function dayCount(startsOn: string, endsOnExclusive: string): number {
  if (!startsOn || !endsOnExclusive) return 0;
  return Math.round((Date.parse(`${endsOnExclusive}T00:00:00Z`) - Date.parse(`${startsOn}T00:00:00Z`)) / 86_400_000);
}

export function TermSelect({
  terms,
  value,
  onChange,
  label = 'วาระ',
  className,
  allowEmpty,
}: {
  terms: TermsResponse['terms'];
  value: string;
  onChange: (id: string) => void;
  label?: string;
  className?: string;
  allowEmpty?: string;
}) {
  return (
    <SelectField
      label={label}
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={allowEmpty}
      options={terms.map((t) => ({ value: t.id, label: `${t.nameTh} · ${LABEL.termStatus[t.status]}` }))}
    />
  );
}

/** Section switcher for /organization/*: real links, styled like the filter tabs. */
export function SectionNav({ items, current }: { items: { path: string; label: string; icon?: LucideIcon }[]; current: string }) {
  return (
    <nav aria-label="ส่วนของโครงสร้างองค์กร" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {items.map((t) => {
        const active = t.path === current;
        return (
          <Link
            key={t.path}
            to={t.path}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors [&_svg]:size-[18px] [&_svg]:stroke-[2.1]',
              active ? 'bg-ink text-white' : 'bg-paper text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:text-ink'
            )}
          >
            {t.icon && <t.icon aria-hidden />}
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Horizontal bars built from divs. Every bar carries its number in text, so colour is never the only signal. */
export function BarList({
  items,
  unit = 'คน',
  emptyText = 'ยังไม่มีข้อมูล',
}: {
  items: { key: string; label: ReactNode; value: number; note?: ReactNode }[];
  unit?: string;
  emptyText?: string;
}) {
  if (!items.length) return <p className="py-2 text-[15px] text-ink-3">{emptyText}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-3.5">
      {items.map((i) => (
        <li key={i.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-[15px] font-medium break-words text-ink">{i.label}</span>
            <span className="num shrink-0 text-[15px] font-bold">
              {fmt(i.value)} <span className="text-[13px] font-medium text-ink-3">{unit}</span>
            </span>
          </div>
          <div aria-hidden className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ground-2">
            <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(i.value > 0 ? 3 : 0, (i.value / max) * 100)}%` }} />
          </div>
          {i.note && <p className="mt-1 text-[13.5px] text-ink-3">{i.note}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Server error with a reload hint on conflicts (stale version, capacity taken meanwhile). */
export function MutationError({ error, onReload }: { error: unknown; onReload?: () => void }) {
  if (!error) return null;
  const conflict = error instanceof V1Error && error.status === 409;
  return (
    <div className="flex flex-col gap-2.5">
      <ErrorBanner error={error} />
      {conflict && onReload && (
        <div className="flex flex-wrap items-center gap-2.5 px-1">
          <p className="text-[14.5px] text-ink-3">ข้อมูลอาจเปลี่ยนไปแล้วระหว่างนี้ โหลดข้อมูลล่าสุดแล้วลองอีกครั้ง</p>
          <Button size="sm" icon={<RefreshCw />} onClick={onReload}>
            โหลดข้อมูลล่าสุด
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Sheet with a form: busy state, server field errors handed to the fields, and the conflict hint.
 * `fieldMap` renames server keys (e.g. endsOn) to the form's own field names.
 */
export function FormSheet({
  open,
  onClose,
  title,
  submitLabel = 'บันทึก',
  wide,
  onSubmit,
  onReload,
  fieldMap,
  closeOnReload = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  submitLabel?: string;
  wide?: boolean;
  onSubmit: () => Promise<unknown>;
  onReload?: () => void;
  fieldMap?: Record<string, string>;
  /** Close after "reload" (the form holds a stale snapshot) or keep the typed values. */
  closeOnReload?: boolean;
  children: (fe: Record<string, string>) => ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const raw = fieldErrorsOf(error);
  const fe: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) fe[fieldMap?.[k] ?? k] = v;
  const close = () => {
    setError(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const hasFieldErrors = Object.keys(raw).length > 0;
  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      wide={wide}
      footer={
        <>
          <Button onClick={close}>ยกเลิก</Button>
          <Button variant="primary" type="submit" form="org-form-sheet" busy={busy}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="org-form-sheet"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-5"
      >
        {children(fe)}
        {error ? (
          hasFieldErrors ? (
            <p role="alert" className="rounded-[14px] bg-brand-soft px-4 py-3 text-[15px] font-medium text-brand-ink">
              {error instanceof Error ? error.message : 'กรุณาตรวจสอบข้อมูลที่กรอก'}: {Object.values(raw).join(' · ')}
            </p>
          ) : (
            <MutationError
              error={error}
              onReload={
                onReload
                  ? () => {
                      onReload();
                      if (closeOnReload) close();
                      else setError(null);
                    }
                  : undefined
              }
            />
          )
        ) : null}
      </form>
    </Sheet>
  );
}

/** Confirmation without a reason (activate a term, delete a draft). */
export function ConfirmSheet({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  danger,
  onConfirm,
  onReload,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown>;
  onReload?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      close();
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
          <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={() => void go()} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 text-[15.5px] text-ink-2">
        {children}
        <MutationError
          error={error}
          onReload={
            onReload
              ? () => {
                  onReload();
                  close();
                }
              : undefined
          }
        />
      </div>
    </Sheet>
  );
}

/** "Range: 26 ส.ค. 2569 – 25 ส.ค. 2570 (365 วัน)" under a pair of date inputs. */
export function RangeHint({ startsOn, last }: { startsOn: string; last: string }) {
  if (!startsOn || !last) return null;
  const days = dayCount(startsOn, addDays(last, 1));
  if (days <= 0) return <p className="text-[14px] font-medium text-brand-ink">วันสุดท้ายต้องไม่ก่อนวันเริ่ม</p>;
  return (
    <p className="num text-[14px] text-ink-3">
      ช่วงที่บันทึก: {thaiDate(startsOn, { short: true })} ถึง {thaiDate(last, { short: true })} (รวม {fmt(days)} วัน นับวันสุดท้ายด้วย)
    </p>
  );
}
