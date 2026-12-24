import { CheckCircle2, Download, FileSpreadsheet, FileUp, RotateCcw, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from '../../../lib/router';
import { Button, cx, EmptyState, Tag, type Tone } from '../../../ui/primitives';
import { useToast } from '../../../ui/Sheet';
import { download, messageOf, post, upload, V1Error } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { ErrorBanner, Forbidden, Loadable, Panel, thaiDateTime } from '../../ui';
import type { ImportCommitResult, ImportJob, ImportMode, ImportPreview, ImportStatus, RowIssue } from './types';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 1000;

const MODE: Record<ImportMode, { label: string; body: string }> = {
  CREATE_ONLY: {
    label: 'เพิ่มใหม่',
    body: 'สร้างสมาชิกใหม่ทุกแถว ไม่แตะข้อมูลที่มีอยู่ ใช้เมื่อรับสมาชิกรุ่นใหม่ (ค่าเริ่มต้น)',
  },
  UPDATE: {
    label: 'ปรับปรุง',
    body: 'แก้ข้อมูลสมาชิกที่มีอยู่โดยจับคู่ด้วยรหัสสมาชิก ต้องใช้ไฟล์ที่ส่งออกจากหน้า “คณะทำงาน” ซึ่งมีคอลัมน์เวอร์ชัน หากมีคนแก้ข้อมูลหลังส่งออก แถวนั้นจะถูกปฏิเสธ ช่องทางติดต่อจะไม่ถูกแทนที่',
  },
};

const STATUS: Record<ImportStatus, { label: string; tone: Tone }> = {
  VALIDATED: { label: 'ตรวจแล้ว รอยืนยัน', tone: 'brand' },
  COMMITTING: { label: 'กำลังบันทึก', tone: 'neutral' },
  COMPLETED: { label: 'บันทึกแล้ว', tone: 'go' },
  FAILED: { label: 'ไม่สำเร็จ', tone: 'dark' },
  EXPIRED: { label: 'หมดอายุ', tone: 'neutral' },
};

export function ImportSection() {
  const { can } = useP1();
  if (!can('imports.manage')) {
    if (can('exports.basic')) {
      return (
        <EmptyState
          icon={<FileSpreadsheet />}
          title="ส่งออกข้อมูลได้ที่หน้าคณะทำงาน"
          body="บทบาทของคุณส่งออกรายชื่อตามสิทธิ์ที่มีได้ แต่ยังไม่มีสิทธิ์นำเข้าข้อมูล เลือกตัวกรองและคอลัมน์ที่ต้องการในหน้าคณะทำงาน แล้วกดส่งออก"
          action={
            <Link to="/core-team">
              <Button variant="primary">ไปหน้าคณะทำงาน</Button>
            </Link>
          }
        />
      );
    }
    return <Forbidden />;
  }
  return <Importer />;
}

function Importer() {
  const toast = useToast();
  const { can } = useP1();
  const history = useV1<ImportJob[]>('/imports');
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<ImportMode>('CREATE_ONLY');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'preview' | 'commit' | 'csv' | 'xlsx' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportCommitResult | null>(null);
  // One key per chosen file: re-sending the same preview reuses the staged job instead of duplicating it.
  const [key, setKey] = useState(() => crypto.randomUUID());

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setKey(crypto.randomUUID());
    if (fileRef.current) fileRef.current.value = '';
  };

  const pick = (f: File | null) => {
    setPreview(null);
    setResult(null);
    setError(null);
    setKey(crypto.randomUUID());
    if (!f) {
      setFile(null);
      return;
    }
    const lower = f.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      setFile(null);
      setFileError('รองรับเฉพาะไฟล์ .csv หรือ .xlsx');
      return;
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      setFileError('ไฟล์ใหญ่เกิน 5 MB แบ่งเป็นหลายไฟล์แล้วนำเข้าทีละชุด');
      return;
    }
    setFileError(null);
    setFile(f);
  };

  const template = async (format: 'csv' | 'xlsx') => {
    setBusy(format);
    try {
      await download('GET', `/imports/template?format=${format}`);
    } catch (e) {
      toast(messageOf(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const runPreview = async () => {
    if (!file) return;
    setBusy('preview');
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append('mode', mode);
      form.append('idempotencyKey', key);
      form.append('file', file);
      const p = await upload<ImportPreview>('/imports/preview', form);
      setPreview(p);
      void history.reload();
    } catch (e) {
      setPreview(null);
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  const commit = async () => {
    if (!preview) return;
    setBusy('commit');
    setError(null);
    try {
      const r = await post<ImportCommitResult>(`/imports/${preview.job.id}/commit`);
      setResult(r);
      toast(r.repeated ? 'ชุดนี้บันทึกไปแล้วก่อนหน้า ไม่มีการสร้างซ้ำ' : 'บันทึกข้อมูลแล้ว');
      void history.reload();
    } catch (e) {
      setError(
        e instanceof V1Error && e.status === 409
          ? new V1Error(409, e.code, `${e.message} — เลือกไฟล์แล้วตรวจสอบใหม่อีกครั้ง`, e.fieldErrors, e.requestId)
          : e
      );
      void history.reload();
    } finally {
      setBusy(null);
    }
  };

  const canCommit = preview && preview.errorCount === 0 && preview.job.status === 'VALIDATED' && !result;

  return (
    <div className="flex flex-col gap-4">
      {can('exports.basic') && (
        <p className="px-1 text-[15px] text-ink-3">
          ต้องการส่งออกรายชื่อ? ไปที่{' '}
          <Link to="/core-team" className="font-semibold text-ink underline decoration-rule underline-offset-4">
            หน้าคณะทำงาน
          </Link>{' '}
          แล้วกดส่งออก
        </p>
      )}

      <Panel title="1. ดาวน์โหลดแม่แบบ">
        <p className="text-[15.5px] text-ink-2">
          แถวแรกเป็นชื่อคอลัมน์ แถวที่สองเป็นคำอธิบาย (ลบหรือเก็บไว้ก็ได้) คณะและสาขาใช้ “รหัส” จากหน้าข้อมูลหลัก ระบบไม่สร้างคณะ สาขา
          บทบาท หรือบัญชีผู้ใช้จากไฟล์ให้อัตโนมัติ
        </p>
        <div className="mt-3 flex flex-wrap gap-2.5">
          <Button icon={<Download />} busy={busy === 'csv'} onClick={() => void template('csv')}>
            แม่แบบ CSV (UTF-8)
          </Button>
          <Button icon={<Download />} busy={busy === 'xlsx'} onClick={() => void template('xlsx')}>
            แม่แบบ Excel (.xlsx)
          </Button>
        </div>
      </Panel>

      <Panel title="2. เลือกโหมดและไฟล์">
        <fieldset>
          <legend className="field-label mb-2">โหมดการนำเข้า</legend>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {(Object.keys(MODE) as ImportMode[]).map((m) => (
              <label
                key={m}
                className={cx(
                  'flex cursor-pointer items-start gap-3 rounded-[14px] px-4 py-3 shadow-[inset_0_0_0_1.5px_var(--color-rule)]',
                  mode === m && 'shadow-[inset_0_0_0_2px_var(--color-ink)]'
                )}
              >
                <input
                  type="radio"
                  name="import-mode"
                  value={m}
                  checked={mode === m}
                  onChange={() => {
                    setMode(m);
                    setPreview(null);
                    setResult(null);
                    setKey(crypto.randomUUID());
                  }}
                  className="mt-1 size-5 shrink-0 accent-brand"
                />
                <span>
                  <span className="block font-semibold">
                    {MODE[m].label} <span className="num text-[13.5px] font-medium text-ink-3">({m})</span>
                  </span>
                  <span className="block text-[14.5px] text-ink-2">{MODE[m].body}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor="import-file" className="field-label">
            ไฟล์ข้อมูล
          </label>
          <input
            id="import-file"
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
            className="input py-2.5 file:mr-3 file:rounded-[10px] file:border-0 file:bg-ground file:px-3 file:py-1.5 file:font-semibold file:text-ink"
            aria-describedby="import-file-hint"
          />
          {fileError ? (
            <p className="text-[14px] font-medium text-brand-ink">{fileError}</p>
          ) : (
            <p id="import-file-hint" className="text-[14px] text-ink-3">
              .csv หรือ .xlsx ไม่เกิน 5 MB และไม่เกิน {MAX_ROWS.toLocaleString('th-TH')} แถวต่อครั้ง สูตรในไฟล์จะไม่ถูกคำนวณ
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button variant={preview ? 'secondary' : 'primary'} icon={<FileUp />} busy={busy === 'preview'} disabled={!file} onClick={() => void runPreview()}>
            ตรวจสอบไฟล์
          </Button>
          {(file || preview) && (
            <Button variant="ghost" icon={<RotateCcw />} onClick={reset}>
              เริ่มใหม่
            </Button>
          )}
        </div>
        {Boolean(error) && (
          <div className="mt-4">
            <ErrorBanner error={error} />
          </div>
        )}
      </Panel>

      {preview && <PreviewPanel preview={preview} />}

      {preview && (
        <Panel title="3. ยืนยันการบันทึก">
          {result ? (
            <div className="flex flex-col gap-2" role="status">
              <p className="flex items-center gap-2 text-[17px] font-bold text-go">
                <CheckCircle2 className="size-5" aria-hidden />
                {result.repeated ? 'ชุดนี้บันทึกไปแล้วก่อนหน้า' : 'บันทึกเรียบร้อย'}
              </p>
              <p className="text-[15.5px] text-ink-2">
                เพิ่มใหม่ <span className="num font-semibold text-ink">{result.created ?? 0}</span> คน · ปรับปรุง{' '}
                <span className="num font-semibold text-ink">{result.updated ?? 0}</span> คน
                {result.repeated && ' — ไม่มีการสร้างข้อมูลซ้ำ'}
              </p>
              <div className="mt-1 flex flex-wrap gap-2.5">
                <Link to="/core-team">
                  <Button>ดูในทะเบียน</Button>
                </Link>
                <Button variant="ghost" icon={<Upload />} onClick={reset}>
                  นำเข้าไฟล์อื่น
                </Button>
              </div>
            </div>
          ) : preview.errorCount > 0 ? (
            <p className="text-[15.5px] text-ink-2">
              ยังบันทึกไม่ได้ มีข้อผิดพลาด <span className="num font-semibold text-brand-ink">{preview.errorCount}</span> จุด
              แก้ในไฟล์แล้วเลือกไฟล์ใหม่ ระบบจะบันทึกทั้งชุดหรือไม่บันทึกเลย จึงไม่มีข้อมูลบันทึกไปครึ่งเดียว
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-[15.5px] text-ink-2">
                จะ{preview.mode === 'UPDATE' ? 'ปรับปรุง' : 'เพิ่ม'}สมาชิก <span className="num font-semibold text-ink">{preview.validCount}</span> คน
                ในครั้งเดียว หากเกิดปัญหาระหว่างบันทึก ระบบจะยกเลิกทั้งชุด
                {preview.warnings.length > 0 && ' ตรวจคำเตือนด้านบนก่อนยืนยัน'}
              </p>
              <div>
                <Button variant="primary" icon={<CheckCircle2 />} busy={busy === 'commit'} disabled={!canCommit} onClick={() => void commit()}>
                  ยืนยันบันทึก {preview.validCount} แถว
                </Button>
              </div>
              <p className="text-[14px] text-ink-3">ตัวอย่างที่ตรวจแล้วมีอายุจำกัด หากหมดอายุ ให้เลือกไฟล์แล้วตรวจสอบใหม่</p>
            </div>
          )}
        </Panel>
      )}

      <Panel title="ประวัติการนำเข้า">
        <Loadable
          loading={history.loading && !history.data}
          error={history.error}
          status={history.status}
          onRetry={() => void history.reload()}
          empty={{ when: (history.data ?? []).length === 0, title: 'ยังไม่เคยนำเข้า' }}
        >
          <ul className="flex flex-col">
            {(history.data ?? []).map((j) => (
              <li key={j.id} className="list-row flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 last:border-b-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag tone={STATUS[j.status]?.tone ?? 'neutral'}>{STATUS[j.status]?.label ?? j.status}</Tag>
                    <Tag>{MODE[j.mode]?.label ?? j.mode}</Tag>
                  </div>
                  <p className="mt-1 text-[14.5px] text-ink-2">
                    {j.rowCount} แถว · ผ่าน {j.validCount} · ข้อผิดพลาด {j.errorCount}
                    {j.status === 'COMPLETED' && ` · เพิ่ม ${j.summary?.created ?? 0} · ปรับปรุง ${j.summary?.updated ?? 0}`}
                    {j.summary?.errorCode && ` · รหัสปัญหา ${j.summary.errorCode}`}
                  </p>
                </div>
                <div className="text-[14px] text-ink-3">
                  <p>ตรวจเมื่อ {thaiDateTime(j.createdAt)}</p>
                  {j.committedAt && <p>บันทึกเมื่อ {thaiDateTime(j.committedAt)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Loadable>
      </Panel>
    </div>
  );
}

function PreviewPanel({ preview: p }: { preview: ImportPreview }) {
  const stats: { label: string; value: number; tone?: 'bad' | 'warn' }[] = [
    { label: 'แถวทั้งหมด', value: p.rowCount },
    { label: 'แถวที่ผ่าน', value: p.validCount },
    { label: 'ข้อผิดพลาด', value: p.errorCount, tone: p.errorCount ? 'bad' : undefined },
    { label: 'คำเตือน', value: p.warnings.length, tone: p.warnings.length ? 'warn' : undefined },
  ];
  return (
    <Panel title="ผลการตรวจสอบ" action={<Tag>{MODE[p.mode].label}</Tag>}>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={cx('rounded-[14px] px-4 py-3', s.tone === 'bad' ? 'bg-brand-soft' : 'bg-ground')}>
            <dt className="text-[14px] text-ink-3">{s.label}</dt>
            <dd className={cx('num text-[22px] font-bold', s.tone === 'bad' && 'text-brand-ink')}>{s.value.toLocaleString('th-TH')}</dd>
          </div>
        ))}
      </dl>
      {p.job.reused && <p className="mt-3 text-[14.5px] text-ink-3">ไฟล์นี้ถูกตรวจไปแล้วด้วยคำขอเดียวกัน ระบบใช้ผลเดิม ไม่สร้างงานซ้ำ</p>}
      {p.unknownColumns.length > 0 && (
        <div className="mt-4">
          <h3 className="text-[15px] font-semibold">คอลัมน์ที่ระบบไม่รู้จัก (จะถูกข้าม)</h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {p.unknownColumns.map((c) => (
              <Tag key={c} className="max-w-full whitespace-normal break-all">
                {c}
              </Tag>
            ))}
          </div>
        </div>
      )}
      {p.errors.length > 0 && <IssueTable title="ข้อผิดพลาดที่ต้องแก้" issues={p.errors} total={p.errorCount} labels={p.columnLabels} bad />}
      {p.warnings.length > 0 && <IssueTable title="คำเตือน (บันทึกได้ แต่ควรตรวจ)" issues={p.warnings} labels={p.columnLabels} />}
      {p.errorCount === 0 && p.warnings.length === 0 && (
        <p className="mt-4 flex items-center gap-2 text-[15.5px] font-semibold text-go">
          <CheckCircle2 className="size-5" aria-hidden />
          ทุกแถวผ่านการตรวจ
        </p>
      )}
    </Panel>
  );
}

function IssueTable({
  title,
  issues,
  total,
  bad,
  labels,
}: {
  title: string;
  issues: RowIssue[];
  total?: number;
  bad?: boolean;
  labels?: Record<string, string>;
}) {
  const col = (field: string) => labels?.[field] ?? field;
  return (
    <div className="mt-5">
      <h3 className={cx('text-[15.5px] font-semibold', bad && 'text-brand-ink')}>
        {title}
        {total !== undefined && total > issues.length && (
          <span className="font-normal text-ink-3"> (แสดง {issues.length} จาก {total})</span>
        )}
      </h3>
      {/* Phone: stacked rows. Wider: a compact table. */}
      <ul className="mt-2 flex flex-col sm:hidden">
        {issues.map((x, i) => (
          <li key={i} className="list-row py-2.5 last:border-b-0">
            <p className="text-[14px] text-ink-3">
              แถว <span className="num font-semibold text-ink">{x.row}</span> · <span title={x.field}>{col(x.field)}</span>
            </p>
            <p className="text-[15px]">{x.message}</p>
          </li>
        ))}
      </ul>
      <div className="mt-2 hidden max-h-[420px] overflow-auto rounded-[14px] shadow-[inset_0_0_0_1.5px_var(--color-rule-soft)] sm:block">
        <table className="w-full text-left text-[15px]">
          <thead className="sticky top-0 bg-paper">
            <tr className="text-[14px] text-ink-3">
              <th scope="col" className="w-20 border-b border-rule px-4 py-2 font-semibold">
                แถว
              </th>
              <th scope="col" className="w-48 border-b border-rule px-4 py-2 font-semibold">
                คอลัมน์
              </th>
              <th scope="col" className="border-b border-rule px-4 py-2 font-semibold">
                ปัญหา
              </th>
            </tr>
          </thead>
          <tbody>
            {issues.map((x, i) => (
              <tr key={i}>
                <td className="num border-b border-rule-soft px-4 py-2 align-top">{x.row}</td>
                <td className="border-b border-rule-soft px-4 py-2 align-top break-all" title={x.field}>
                  {col(x.field)}
                </td>
                <td className="border-b border-rule-soft px-4 py-2 align-top">{x.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
