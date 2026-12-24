import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  CONTACT_HINT,
  CONTACT_KINDS,
  CONTACT_VISIBILITIES,
  isValidContact,
  LABEL,
  type ContactKind,
  type ContactVisibility,
} from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, cx, SelectField, TextField } from '../../../ui/primitives';
import { put } from '../../api';
import type { Contact } from '../../types';
import { FormSheet, validationError } from './common';

export interface ContactDraft {
  key: string;
  kind: ContactKind;
  value: string;
  visibility: ContactVisibility;
  isPrimary: boolean;
}

let seq = 0;
const nextKey = () => `c${++seq}`;

export function toDrafts(contacts: Contact[]): ContactDraft[] {
  return contacts.map((c) => ({ key: nextKey(), kind: c.kind, value: c.value, visibility: c.visibility, isPrimary: c.isPrimary }));
}

/** Request body rows (empty rows are dropped). */
export function contactsBody(drafts: ContactDraft[]) {
  return drafts
    .filter((d) => d.value.trim())
    .map((d) => ({ kind: d.kind, value: d.value.trim(), visibility: d.visibility, isPrimary: d.isPrimary }));
}

/** Same checks the server makes, keyed like the server's field errors (`contacts.0.value`). */
export function contactErrors(drafts: ContactDraft[], prefix = 'contacts'): Record<string, string> {
  const errors: Record<string, string> = {};
  let i = 0;
  for (const d of drafts) {
    if (!d.value.trim()) continue;
    if (!isValidContact(d.kind, d.value.trim())) errors[`${prefix}.${i}.value`] = `รูปแบบไม่ถูกต้อง — ${CONTACT_HINT[d.kind]}`;
    i++;
  }
  return errors;
}

/** Server field errors are indexed over the non-empty rows that were sent; map them back to draft rows. */
function errorFor(drafts: ContactDraft[], index: number, errors: Record<string, string>, prefix: string, field: string) {
  let sent = -1;
  for (let j = 0; j <= index; j++) if (drafts[j].value.trim()) sent++;
  if (!drafts[index].value.trim()) return undefined;
  return errors[`${prefix}.${sent}.${field}`];
}

export function ContactsEditor({
  value,
  onChange,
  errors = {},
  prefix = 'contacts',
}: {
  value: ContactDraft[];
  onChange: (next: ContactDraft[]) => void;
  errors?: Record<string, string>;
  prefix?: string;
}) {
  const used = new Set(value.map((d) => d.kind));
  const free = CONTACT_KINDS.filter((k) => !used.has(k));
  const update = (key: string, patch: Partial<ContactDraft>) =>
    onChange(
      value.map((d) => {
        if (d.key === key) return { ...d, ...patch };
        // Only one preferred channel.
        if (patch.isPrimary) return { ...d, isPrimary: false };
        return d;
      })
    );
  const add = () => {
    if (!free.length) return;
    onChange([...value, { key: nextKey(), kind: free[0], value: '', visibility: 'PRIVATE', isPrimary: value.length === 0 }]);
  };
  const remove = (key: string) => onChange(value.filter((d) => d.key !== key));

  return (
    <div className="flex flex-col gap-3">
      {value.length === 0 && <p className="text-[15.5px] text-ink-3">ยังไม่มีช่องทางติดต่อ เพิ่มอย่างน้อยหนึ่งช่องทางเพื่อให้ทีมติดต่อได้</p>}
      {value.map((d, i) => {
        const trimmed = d.value.trim();
        const live = trimmed && !isValidContact(d.kind, trimmed) ? `รูปแบบยังไม่ถูกต้อง — ${CONTACT_HINT[d.kind]}` : null;
        const serverValue = errorFor(value, i, errors, prefix, 'value');
        const serverKind = errorFor(value, i, errors, prefix, 'kind');
        return (
          <fieldset key={d.key} className="rounded-[18px] bg-ground p-4">
            <legend className="sr-only">ช่องทางติดต่อที่ {i + 1}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="ประเภท"
                value={d.kind}
                error={serverKind}
                onChange={(e) => update(d.key, { kind: e.target.value as ContactKind })}
                options={CONTACT_KINDS.filter((k) => k === d.kind || !used.has(k)).map((k) => ({ value: k, label: LABEL.contactKind[k] }))}
              />
              <SelectField
                label="ใครเห็นได้"
                value={d.visibility}
                onChange={(e) => update(d.key, { visibility: e.target.value as ContactVisibility })}
                options={CONTACT_VISIBILITIES.map((v) => ({ value: v, label: LABEL.contactVisibility[v] }))}
              />
              <TextField
                label={LABEL.contactKind[d.kind]}
                className="sm:col-span-2"
                value={d.value}
                maxLength={500}
                autoComplete="off"
                spellCheck={false}
                inputMode={d.kind === 'PHONE' ? 'tel' : d.kind.endsWith('EMAIL') ? 'email' : 'text'}
                hint={CONTACT_HINT[d.kind]}
                error={serverValue ?? live}
                onChange={(e) => update(d.key, { value: e.target.value })}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-[15.5px] select-none">
                <input
                  type="radio"
                  name={`${prefix}-primary`}
                  checked={d.isPrimary}
                  onChange={() => update(d.key, { isPrimary: true })}
                  className="size-5 accent-brand"
                />
                ช่องทางหลักที่สะดวกให้ติดต่อ
              </label>
              <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => remove(d.key)}>
                ลบช่องทางนี้
              </Button>
            </div>
          </fieldset>
        );
      })}
      {errors[prefix] && <p className="text-[14px] font-medium text-brand-ink">{errors[prefix]}</p>}
      <Button icon={<Plus />} onClick={add} disabled={!free.length} className={cx('self-start')}>
        เพิ่มช่องทางติดต่อ
      </Button>
      <p className="text-[14px] text-ink-3">
        ส่วนตัว = เห็นเฉพาะเจ้าของและผู้ดูแลที่ได้รับสิทธิ์ · คนในฝ่ายเดียวกัน = สมาชิกที่อยู่ฝ่ายเดียวกันในวาระปัจจุบัน · สมาชิกภายในทั้งหมด =
        ทุกคนที่เข้าสมุดรายชื่อได้
      </p>
    </div>
  );
}

/** Sheet that replaces a member's whole contact list (PUT). */
export function ContactsSheet({
  open,
  onClose,
  path,
  contacts,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** `/me/contacts` or `/members/:id/contacts`. */
  path: string;
  contacts: Contact[];
  onSaved: () => void;
}) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<ContactDraft[]>(() => toDrafts(contacts));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDrafts(toDrafts(contacts));
  }
  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title="แก้ไขช่องทางติดต่อ"
      wide
      onSubmit={async () => {
        const invalid = validationError(contactErrors(drafts));
        if (invalid) throw invalid;
        await put(path, { contacts: contactsBody(drafts) });
        toast('บันทึกช่องทางติดต่อแล้ว');
        onSaved();
        onClose();
      }}
    >
      {(fe) => <ContactsEditor value={drafts} onChange={setDrafts} errors={fe} />}
    </FormSheet>
  );
}
