import { AUDIT_ENTITY_TYPES } from '../../../shared/p1';
import { Filter, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, SelectField, Tag, TextField, type Tone } from '../../../ui/primitives';
import { useDebounced, useQueryState, useV1Page } from '../../hooks';
import { Loadable, Pagination, thaiDateTime } from '../../ui';
import type { AuditRow } from './types';

const PAGE_SIZE = 50;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const OUTCOME: Record<AuditRow['outcome'], { label: string; tone: Tone }> = {
  SUCCESS: { label: 'สำเร็จ', tone: 'go' },
  DENIED: { label: 'ถูกปฏิเสธ', tone: 'brand' },
  FAILED: { label: 'ล้มเหลว', tone: 'dark' },
};

const ACTION_PREFIXES: { value: string; label: string }[] = [
  { value: 'account.', label: 'บัญชีผู้ใช้ (account.)' },
  { value: 'invitation.', label: 'คำเชิญ (invitation.)' },
  { value: 'role.', label: 'บทบาท (role.)' },
  { value: 'member.', label: 'ทะเบียนสมาชิก (member.)' },
  { value: 'profile.', label: 'โปรไฟล์ (profile.)' },
  { value: 'appointment.', label: 'การแต่งตั้ง (appointment.)' },
  { value: 'term.', label: 'วาระ (term.)' },
  { value: 'masterdata.', label: 'ข้อมูลหลัก (masterdata.)' },
  { value: 'import.', label: 'นำเข้า (import.)' },
  { value: 'export.', label: 'ส่งออก (export.)' },
  { value: 'access.', label: 'การเข้าถึงที่ถูกปฏิเสธ (access.)' },
];

const ENTITY_LABEL = new Map(AUDIT_ENTITY_TYPES.map((e) => [e.value, e.label]));

export function AuditSection() {
  const [action, setAction] = useQueryState('action');
  const [entityType, setEntityType] = useQueryState('entityType');
  const [outcome, setOutcome] = useQueryState('outcome');
  const [actorId, setActorId] = useQueryState('actorId');
  const [from, setFrom] = useQueryState('from');
  const [to, setTo] = useQueryState('to');
  const [page, setPage] = useQueryState('page', '1');

  // Free-text filters are typed locally and applied after a short pause.
  const [actionText, setActionText] = useState(action);
  const [actorText, setActorText] = useState(actorId);
  const dAction = useDebounced(actionText.trim(), 400);
  const dActor = useDebounced(actorText.trim(), 400);
  const actorInvalid = Boolean(dActor) && !UUID_RE.test(dActor);
  useEffect(() => {
    if (dAction !== action) {
      setAction(dAction);
      setPage('1');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dAction]);
  useEffect(() => {
    const next = UUID_RE.test(dActor) ? dActor : '';
    if (next !== actorId) {
      setActorId(next);
      setPage('1');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dActor]);

  const pick = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage('1');
  };
  const clear = () => {
    [setAction, setEntityType, setOutcome, setActorId, setFrom, setTo].forEach((s) => s(''));
    setActionText('');
    setActorText('');
    setPage('1');
  };
  const filtered = Boolean(action || entityType || outcome || actorId || from || to);
  const rangeBad = Boolean(from && to && from > to);

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (action) p.set('action', action);
    if (entityType) p.set('entityType', entityType);
    if (outcome) p.set('outcome', outcome);
    if (actorId) p.set('actorId', actorId);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    p.set('page', page || '1');
    p.set('pageSize', String(PAGE_SIZE));
    return `/admin/audit-logs?${p.toString()}`;
  }, [action, entityType, outcome, actorId, from, to, page]);
  const list = useV1Page<AuditRow>(rangeBad ? null : path);
  const pageNo = Math.max(1, Number(page) || 1);

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="ตัวกรองบันทึก" className="card px-4 py-4 sm:px-5">
        <h2 className="mb-3 flex items-center gap-2 text-[16px] font-bold">
          <Filter className="size-[18px]" aria-hidden />
          ตัวกรอง
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <TextField
              label="การกระทำ (ขึ้นต้นด้วย)"
              value={actionText}
              maxLength={60}
              list="audit-action-prefixes"
              placeholder="เช่น role. หรือ account.status"
              onChange={(e) => setActionText(e.target.value)}
              hint="เลือกจากรายการ หรือพิมพ์ชื่อการกระทำ"
            />
            <datalist id="audit-action-prefixes">
              {ACTION_PREFIXES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </datalist>
          </div>
          <SelectField
            label="ประเภทรายการ"
            value={entityType}
            onChange={(e) => pick(setEntityType)(e.target.value)}
            placeholder="ทุกประเภท"
            options={AUDIT_ENTITY_TYPES.map((e) => ({ value: e.value, label: `${e.label} (${e.value})` }))}
          />
          <SelectField
            label="ผลลัพธ์"
            value={outcome}
            onChange={(e) => pick(setOutcome)(e.target.value)}
            placeholder="ทุกผลลัพธ์"
            options={(Object.keys(OUTCOME) as AuditRow['outcome'][]).map((o) => ({ value: o, label: OUTCOME[o].label }))}
          />
          <TextField
            label="รหัสผู้กระทำ (user id)"
            value={actorText}
            maxLength={36}
            spellCheck={false}
            autoComplete="off"
            className="num"
            placeholder="xxxxxxxx-xxxx-…"
            onChange={(e) => setActorText(e.target.value)}
            error={actorInvalid ? 'รหัสผู้ใช้ไม่ถูกต้อง (UUID)' : null}
            hint="หรือกด “ดูเฉพาะผู้นี้” ที่รายการด้านล่าง"
          />
          <TextField label="ตั้งแต่วันที่" type="date" value={from} max={to || undefined} onChange={(e) => pick(setFrom)(e.target.value)} />
          <TextField
            label="ถึงวันที่"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => pick(setTo)(e.target.value)}
            error={rangeBad ? 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม' : null}
            hint="นับตามเวลาไทย"
          />
        </div>
        {filtered && (
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="ghost" icon={<X />} onClick={clear}>
              ล้างตัวกรอง
            </Button>
          </div>
        )}
      </section>

      <Loadable
        loading={list.loading && !list.pagination}
        error={rangeBad ? null : list.error}
        status={list.status}
        onRetry={() => void list.reload()}
        empty={{
          when: rangeBad || list.rows.length === 0,
          title: filtered ? 'ไม่พบบันทึกตามตัวกรองนี้' : 'ยังไม่มีบันทึก',
          body: filtered ? 'ลองขยายช่วงวันที่หรือลดตัวกรอง' : undefined,
        }}
      >
        <p className="mb-2 px-1 text-[15px] text-ink-3" aria-live="polite">
          <span className="num font-semibold text-ink">{(list.pagination?.total ?? 0).toLocaleString('th-TH')}</span> รายการ
          {list.loading && ' · กำลังอัปเดต…'}
        </p>
        <ul className="card flex flex-col px-4 sm:px-5">
          {list.rows.map((r) => (
            <AuditItem
              key={r.id}
              row={r}
              onActor={(id) => {
                setActorText(id);
                setActorId(id);
                setPage('1');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ))}
        </ul>
        {list.pagination && (
          <Pagination
            page={pageNo}
            pageSize={list.pagination.pageSize}
            total={list.pagination.total}
            onPage={(p) => {
              setPage(String(p));
              window.scrollTo({ top: 0 });
            }}
          />
        )}
      </Loadable>
    </div>
  );
}

function AuditItem({ row: r, onActor }: { row: AuditRow; onActor: (id: string) => void }) {
  const hasMeta = r.metadata !== null && r.metadata !== undefined && !(typeof r.metadata === 'object' && Object.keys(r.metadata).length === 0);
  return (
    <li className="list-row py-3.5 last:border-b-0">
      {/* Phone: stacked. md+: time | actor | action/entity | outcome. */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-1 md:grid-cols-[150px_minmax(0,1.2fr)_minmax(0,1.4fr)_auto] md:items-start">
        <p className="num text-[14px] text-ink-3 md:pt-0.5">{thaiDateTime(r.eventAt)}</p>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold break-all">{r.actorEmail ?? (r.actorUserId ? 'บัญชีที่ไม่พบอีเมล' : 'ระบบ')}</p>
          {r.actorUserId && (
            <button
              type="button"
              onClick={() => onActor(r.actorUserId!)}
              className="-mx-1 rounded-[8px] px-1 py-1 text-[13.5px] font-semibold text-ink-2 underline decoration-rule underline-offset-4 hover:text-ink"
            >
              ดูเฉพาะผู้นี้
            </button>
          )}
        </div>
        <div className="min-w-0">
          <p className="num text-[15px] font-semibold break-all">{r.action}</p>
          <p className="text-[14px] break-all text-ink-3">
            {ENTITY_LABEL.get(r.entityType) ?? r.entityType}
            {r.entityId && <span className="num"> · {r.entityId}</span>}
          </p>
        </div>
        <div className="md:text-right">
          <Tag tone={OUTCOME[r.outcome]?.tone ?? 'neutral'}>{OUTCOME[r.outcome]?.label ?? r.outcome}</Tag>
        </div>
      </div>
      {r.reason && (
        <p className="mt-1.5 text-[15px] break-words text-ink-2">
          <span className="text-ink-3">เหตุผล: </span>
          {r.reason}
        </p>
      )}
      {(hasMeta || r.requestId) && (
        <details className="mt-1.5 group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] text-[14px] font-semibold text-ink-2 hover:text-ink">
            รายละเอียด
          </summary>
          {r.requestId && (
            <p className="text-[13.5px] text-ink-3">
              request id: <span className="num break-all">{r.requestId}</span>
            </p>
          )}
          {hasMeta && (
            <pre className="mt-1.5 max-h-[320px] overflow-auto rounded-[12px] bg-ground px-3.5 py-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all text-ink">
              {JSON.stringify(r.metadata, null, 2)}
            </pre>
          )}
        </details>
      )}
    </li>
  );
}
