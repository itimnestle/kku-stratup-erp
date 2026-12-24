import { Search, X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { memberDisplayName } from '../../../shared/p1';
import { Button, Spinner } from '../../../ui/primitives';
import { useDebounced, useV1Page } from '../../hooks';
import type { MemberListItem } from '../../types';
import { MemberAvatar } from '../../ui';

/** Search the registry (/members?q=, members.read) and pick one ACTIVE member. */
export function MemberPicker({
  value,
  onChange,
  error,
  label = 'สมาชิก',
}: {
  value: MemberListItem | null;
  onChange: (m: MemberListItem | null) => void;
  error?: string;
  label?: string;
}) {
  const id = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [q, setQ] = useState('');
  const term = useDebounced(q.trim(), 300);
  const res = useV1Page<MemberListItem>(term ? `/members?q=${encodeURIComponent(term)}&status=ACTIVE&pageSize=8` : null);

  if (value) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="field-label">
          {label}
          <span className="ml-0.5 text-brand">*</span>
        </span>
        <div className="flex items-center gap-3 rounded-[14px] bg-ground px-3 py-2.5">
          <MemberAvatar id={value.id} name={`${value.firstNameTh} ${value.lastNameTh}`} hasPhoto={value.hasPhoto} />
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold break-words">{memberDisplayName(value)}</p>
            <p className="text-[14px] text-ink-3">
              <span className="docno">{value.memberCode}</span>
              {value.positionTh ? ` · ตอนนี้: ${value.positionTh}` : ' · ยังไม่มีตำแหน่งในวาระปัจจุบัน'}
            </p>
          </div>
          <Button size="sm" variant="ghost" icon={<X />} onClick={() => onChange(null)}>
            เปลี่ยน
          </Button>
        </div>
        {error && <p className="text-[14px] font-medium text-brand-ink">{error}</p>}
      </div>
    );
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      listRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }
  };
  const moveIn = (e: KeyboardEvent<HTMLButtonElement>) => {
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const i = items.indexOf(e.currentTarget);
    if (e.key === 'ArrowDown' && i < items.length - 1) {
      e.preventDefault();
      items[i + 1].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i > 0) items[i - 1].focus();
      else document.getElementById(id)?.focus();
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="field-label">
        {label}
        <span className="ml-0.5 text-brand">*</span>
      </label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" />
        <input
          id={id}
          type="search"
          className="input pl-11"
          placeholder="พิมพ์ชื่อ ชื่อเล่น หรือรหัสสมาชิก"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          aria-invalid={Boolean(error)}
          aria-controls={`${id}-list`}
          autoComplete="off"
        />
      </div>
      {error ? (
        <p className="text-[14px] font-medium text-brand-ink">{error}</p>
      ) : (
        <p className="text-[14px] text-ink-3">ค้นหาเฉพาะสมาชิกสถานะปฏิบัติงาน</p>
      )}
      {term && (
        <div className="rounded-[14px] shadow-[inset_0_0_0_1.5px_var(--color-rule)]" aria-live="polite">
          {res.loading ? (
            <Spinner label="กำลังค้นหา" />
          ) : res.error ? (
            <p className="px-4 py-3 text-[15px] text-brand-ink">{res.error}</p>
          ) : res.rows.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-ink-3">ไม่พบสมาชิกที่ตรงกับ “{term}”</p>
          ) : (
            <ul id={`${id}-list`} ref={listRef} className="max-h-[300px] overflow-y-auto py-1">
              {res.rows.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onKeyDown={moveIn}
                    onClick={() => {
                      onChange(m);
                      setQ('');
                    }}
                    className="flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-ground focus-visible:bg-ground"
                  >
                    <MemberAvatar id={m.id} name={`${m.firstNameTh} ${m.lastNameTh}`} hasPhoto={m.hasPhoto} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-semibold break-words">{memberDisplayName(m)}</span>
                      <span className="block text-[13.5px] text-ink-3">
                        <span className="docno">{m.memberCode}</span>
                        {m.positionTh ? ` · ${m.positionTh}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {res.pagination && res.pagination.total > res.rows.length && (
            <p className="border-t border-rule-soft px-4 py-2 text-[13.5px] text-ink-3">
              พบ <span className="num">{res.pagination.total.toLocaleString('th-TH')}</span> คน แสดง {res.rows.length} คนแรก พิมพ์เพิ่มเพื่อให้แคบลง
            </p>
          )}
        </div>
      )}
    </div>
  );
}
