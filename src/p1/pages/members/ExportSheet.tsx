import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { Permission } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Checkbox, cx } from '../../../ui/primitives';
import { download } from '../../api';
import { useP1 } from '../../session';
import { FormSheet } from './common';

/** Mirrors BASIC_FIELDS / SENSITIVE_FIELDS in server/p1/routes/imports.ts. */
const BASIC: { key: string; label: string; on: boolean }[] = [
  { key: 'member_code', label: 'รหัสสมาชิก', on: true },
  { key: 'honorific', label: 'คำนำหน้า', on: false },
  { key: 'first_name_th', label: 'ชื่อ (ไทย)', on: true },
  { key: 'last_name_th', label: 'นามสกุล (ไทย)', on: true },
  { key: 'first_name_en', label: 'ชื่อ (อังกฤษ)', on: false },
  { key: 'last_name_en', label: 'นามสกุล (อังกฤษ)', on: false },
  { key: 'nickname', label: 'ชื่อเล่น', on: true },
  { key: 'member_type', label: 'ประเภทสมาชิก', on: true },
  { key: 'status', label: 'สถานะ', on: true },
  { key: 'joined_on', label: 'วันที่เข้าร่วม', on: false },
  { key: 'faculty', label: 'คณะ', on: true },
  { key: 'major', label: 'สาขา', on: true },
  { key: 'year_of_study', label: 'ชั้นปี', on: true },
  { key: 'department', label: 'ฝ่าย', on: true },
  { key: 'position', label: 'ตำแหน่ง', on: true },
  { key: 'version', label: 'เวอร์ชันข้อมูล (สำหรับนำเข้ากลับ)', on: false },
];

const SENSITIVE: { key: string; label: string; perm: Permission }[] = [
  { key: 'student_id', label: 'รหัสนักศึกษา', perm: 'members.private.read' },
  { key: 'kku_email', label: 'อีเมล KKU', perm: 'contacts.private.read' },
  { key: 'personal_email', label: 'อีเมลส่วนตัว', perm: 'contacts.private.read' },
  { key: 'phone', label: 'เบอร์โทร', perm: 'contacts.private.read' },
  { key: 'line', label: 'LINE ID', perm: 'contacts.private.read' },
];

export function ExportSheet({
  open,
  onClose,
  filters,
  filterSummary,
}: {
  open: boolean;
  onClose: () => void;
  filters: Record<string, string>;
  filterSummary: string | null;
}) {
  const { can } = useP1();
  const toast = useToast();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(BASIC.filter((f) => f.on).map((f) => f.key)));
  const [format, setFormat] = useState<'csv' | 'xlsx'>('xlsx');
  const sensitive = can('exports.sensitive') ? SENSITIVE.filter((f) => can(f.perm)) : [];
  const pickedSensitive = sensitive.filter((f) => picked.has(f.key));
  const toggle = (key: string, on: boolean) =>
    setPicked((s) => {
      const next = new Set(s);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title="ส่งออกรายชื่อสมาชิก"
      submitLabel="ดาวน์โหลด"
      onSubmit={async () => {
        const fields = [...BASIC, ...sensitive].map((f) => f.key).filter((k) => picked.has(k));
        if (!fields.length) throw new Error('เลือกอย่างน้อยหนึ่งคอลัมน์');
        await download('POST', '/members/export', { format, fields, filters });
        toast('เริ่มดาวน์โหลดแล้ว');
        onClose();
      }}
    >
      {(fe) => (
        <>
          <p className="text-[15.5px] text-ink-2">
            ส่งออกตามตัวกรองที่ใช้อยู่ตอนนี้{filterSummary ? ` (${filterSummary})` : ' (ทุกคนที่คุณมีสิทธิ์เห็น)'} สูงสุด 5,000 รายการ
          </p>

          <fieldset>
            <legend className="field-label mb-1">รูปแบบไฟล์</legend>
            <div className="flex flex-wrap gap-x-6">
              {(['xlsx', 'csv'] as const).map((f) => (
                <label key={f} className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-[16px] select-none">
                  <input type="radio" name="export-format" checked={format === f} onChange={() => setFormat(f)} className="size-5 accent-brand" />
                  {f === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)'}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="field-label mb-1">คอลัมน์ข้อมูลทั่วไป</legend>
            <div className="grid sm:grid-cols-2">
              {BASIC.map((f) => (
                <Checkbox key={f.key} label={f.label} checked={picked.has(f.key)} onChange={(v) => toggle(f.key, v)} />
              ))}
            </div>
          </fieldset>

          {sensitive.length > 0 && (
            <fieldset className="rounded-[18px] bg-ground p-4">
              <legend className="sr-only">ข้อมูลส่วนบุคคล</legend>
              <p className="flex items-start gap-2 text-[15.5px] font-semibold">
                <ShieldAlert className="mt-0.5 size-5 shrink-0 text-brand-ink" aria-hidden />
                ข้อมูลส่วนบุคคล
              </p>
              <p className="mt-1 text-[14.5px] text-ink-2">
                การส่งออกคอลัมน์เหล่านี้จะถูกบันทึกในประวัติการใช้งาน (ใคร เมื่อไร กี่รายการ) เลือกเฉพาะที่จำเป็นต่องาน
              </p>
              <div className="mt-2 grid sm:grid-cols-2">
                {sensitive.map((f) => (
                  <Checkbox key={f.key} label={f.label} checked={picked.has(f.key)} onChange={(v) => toggle(f.key, v)} />
                ))}
              </div>
            </fieldset>
          )}

          {fe.fields && <p className="text-[14px] font-medium text-brand-ink">{fe.fields}</p>}
          <p className={cx('text-[14px]', pickedSensitive.length ? 'font-semibold text-brand-ink' : 'text-ink-3')}>
            {pickedSensitive.length
              ? `จะส่งออกข้อมูลส่วนบุคคล ${pickedSensitive.length} คอลัมน์ และบันทึกการส่งออกนี้ไว้`
              : 'ไฟล์มีเฉพาะข้อมูลที่คุณมีสิทธิ์เห็น และกันสูตรคำนวณที่แฝงมาในข้อความไว้แล้ว'}
          </p>
        </>
      )}
    </FormSheet>
  );
}
