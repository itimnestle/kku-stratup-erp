import { Check, Copy, Search, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { LABEL, type MemberStatus, type ScopeType } from '../../../shared/p1';
import { Button, cx, IconButton, Spinner, Tag } from '../../../ui/primitives';
import { Sheet, useToast } from '../../../ui/Sheet';
import { messageOf, V1Error, v1Page } from '../../api';
import { useDebounced } from '../../hooks';
import { useP1 } from '../../session';
import { MemberStatusTag } from '../../ui';
import type { PickedMember } from './types';

/** True when the row is the signed-in person (the server refuses self-actions; the UI explains first). */
export function useIsSelf() {
  const { data, userEmail } = useP1();
  const myMember = data?.access.account?.memberId ?? null;
  const myEmail = userEmail?.toLowerCase() ?? null;
  return (row: { email: string | null; memberId?: string | null }) =>
    Boolean((myMember && row.memberId === myMember) || (myEmail && row.email && row.email.toLowerCase() === myEmail));
}

/** Re-throws a 409 with a reload hint after refreshing the list behind it. */
export async function withConflictReload<T>(run: () => Promise<T>, reload: () => unknown): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof V1Error && e.status === 409) {
      void reload();
      throw new V1Error(409, e.code, `${e.message} — โหลดรายการล่าสุดให้แล้ว ตรวจสอบอีกครั้งก่อนทำต่อ`, e.fieldErrors, e.requestId);
    }
    throw e;
  }
}

export function scopeText(g: { scopeType: ScopeType; departmentCode?: string | null; termCode?: string | null }): string {
  const parts: string[] = [LABEL.scope[g.scopeType]];
  if (g.scopeType === 'DEPARTMENT' && g.departmentCode) parts.push(g.departmentCode);
  if (g.scopeType !== 'ORGANIZATION' && g.termCode) parts.push(g.termCode);
  return parts.join(' · ');
}

/** Search the registry (GET /members?q=) and pick one member. Needs members.read. */
export function MemberPicker({
  label,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  value: PickedMember | null;
  onChange: (m: PickedMember | null) => void;
  error?: string | null;
  hint?: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const [rows, setRows] = useState<PickedMember[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (value || q.length < 1) {
      setRows([]);
      setErr(null);
      return;
    }
    let alive = true;
    setBusy(true);
    v1Page<PickedMember>(`/members?q=${encodeURIComponent(q)}&pageSize=8`)
      .then((p) => {
        if (!alive) return;
        setRows(p.data);
        setErr(null);
      })
      .catch((e) => alive && setErr(messageOf(e)))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [q, value]);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="field-label">
        {label}
        <span className="ml-0.5 text-brand">*</span>
      </label>
      {value ? (
        <div className="flex items-center justify-between gap-3 rounded-[14px] bg-ground px-4 py-2.5">
          <span className="min-w-0">
            <span className="block font-semibold break-words">
              {value.honorific ? `${value.honorific} ` : ''}
              {value.firstNameTh} {value.lastNameTh}
              {value.nickname && <span className="font-normal text-ink-2"> ({value.nickname})</span>}
            </span>
            <span className="num block text-[14px] text-ink-3">{value.memberCode}</span>
          </span>
          <IconButton label="เปลี่ยนสมาชิก" onClick={() => onChange(null)}>
            <X />
          </IconButton>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
            <input
              id={id}
              type="search"
              className="input pl-11"
              placeholder="พิมพ์ชื่อ ชื่อเล่น หรือรหัสสมาชิก"
              value={text}
              maxLength={100}
              aria-invalid={Boolean(error)}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          {busy && <Spinner label="กำลังค้นหา" />}
          {err && <p className="text-[14px] font-medium text-brand-ink">{err}</p>}
          {!busy && !err && q && rows.length === 0 && <p className="text-[14px] text-ink-3">ไม่พบสมาชิกที่ตรงกับคำค้น</p>}
          {rows.length > 0 && (
            <ul className="flex flex-col overflow-hidden rounded-[14px] shadow-[inset_0_0_0_1.5px_var(--color-rule)]" aria-label="ผลการค้นหาสมาชิก">
              {rows.map((m) => (
                <li key={m.id} className="border-b border-rule-soft last:border-b-0">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(m);
                      setText('');
                    }}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-ground"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold break-words">
                        {m.firstNameTh} {m.lastNameTh}
                        {m.nickname && <span className="font-normal text-ink-2"> ({m.nickname})</span>}
                      </span>
                      <span className="num block text-[13.5px] text-ink-3">{m.memberCode}</span>
                    </span>
                    <MemberStatusTag s={m.status as MemberStatus} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {error ? <p className="text-[14px] font-medium text-brand-ink">{error}</p> : hint ? <p className="text-[14px] text-ink-3">{hint}</p> : null}
    </div>
  );
}

export function CopyButton({ text, label = 'คัดลอก' }: { text: string; label?: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      toast('คัดลอกแล้ว');
      window.setTimeout(() => setDone(false), 2500);
    } catch {
      toast('คัดลอกอัตโนมัติไม่ได้ เลือกข้อความแล้วคัดลอกเอง', 'error');
    }
  };
  return (
    <Button variant="dark" icon={done ? <Check /> : <Copy />} onClick={() => void copy()}>
      {done ? 'คัดลอกแล้ว' : label}
    </Button>
  );
}

/** Small "key: value" line used in list cards. */
export function Meta({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <p className={cx('text-[14.5px] text-ink-2', className)}>
      <span className="text-ink-3">{label} </span>
      {children}
    </p>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return <Tag className="max-w-full whitespace-normal">{children}</Tag>;
}

/**
 * Sheet with a stable onClose. The shared Sheet re-runs its focus effect whenever onClose changes
 * identity, which moves focus back to the first field while typing in forms with several inputs.
 */
export function StableSheet({
  open,
  onClose,
  title,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef(onClose);
  ref.current = onClose;
  const stable = useCallback(() => ref.current(), []);
  return (
    <Sheet open={open} onClose={stable} title={title} wide={wide}>
      {children}
    </Sheet>
  );
}
