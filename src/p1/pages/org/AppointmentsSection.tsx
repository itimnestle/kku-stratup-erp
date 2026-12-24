import { Settings2, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from '../../../lib/router';
import { APPOINTMENT_STATUSES, LABEL, type AppointmentStatus } from '../../../shared/p1';
import { Button, SelectField, TabRow, Tag, TextField } from '../../../ui/primitives';
import { useQueryState, useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { AppointmentStatusTag, Loadable, TermStatusTag, thaiRange } from '../../ui';
import { AppointmentDialogs, type ApptDialog } from './AppointmentDialogs';
import { apptName, LIVE } from './appointmentUtils';
import { fmt, memberHref, TermSelect, useTerms } from './orgShared';
import type { Appointment, AppointmentsResponse, PositionsResponse, TransferResult } from './orgTypes';

export function AppointmentsSection() {
  const { can } = useP1();
  const terms = useTerms();
  const [termParam, setTermParam] = useQueryState('term', '');
  const [status, setStatus] = useQueryState('status', '');
  const [dept, setDept] = useQueryState('dept', '');
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<ApptDialog>(null);
  const [transfer, setTransfer] = useState<TransferResult | null>(null);

  const termList = terms.data?.terms ?? [];
  const term = termList.find((t) => t.id === termParam) ?? termList.find((t) => t.status === 'CURRENT') ?? termList[0] ?? null;
  // Wait for the term list so the first request already targets the right term.
  const path = terms.loading && !terms.data ? null : term ? `/appointments?termId=${term.id}` : '/appointments';
  const res = useV1<AppointmentsResponse>(path);
  const canManage = Boolean(res.data?.canManage);
  const positions = useV1<PositionsResponse>(canManage && can('organization.read') ? '/organization/positions' : null);
  const all = useMemo(() => res.data?.appointments ?? [], [res.data]);
  const byId = useMemo(() => new Map(all.map((a) => [a.id, a])), [all]);

  const departments = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of all) if (a.departmentCode && a.departmentTh) m.set(a.departmentCode, a.departmentTh);
    return [...m.entries()].map(([code, nameTh]) => ({ code, nameTh }));
  }, [all]);

  const needle = q.trim().toLowerCase();
  const inDept = all.filter((a) => !dept || (dept === '-' ? !a.departmentCode : a.departmentCode === dept));
  const rows = inDept.filter(
    (a) =>
      (!status || a.status === status) &&
      (!needle || [apptName(a), a.memberCode ?? '', a.positionTh].some((s) => s.toLowerCase().includes(needle)))
  );
  const count = (s: AppointmentStatus) => inDept.filter((a) => a.status === s).length;
  const reload = () => void res.reload();
  const subordinates = transfer ? all.filter((a) => a.reportsToAppointmentId === transfer.oldId && LIVE.has(a.status)) : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="card grid gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
        {terms.data ? (
          <TermSelect
            terms={termList}
            value={term?.id ?? ''}
            onChange={(id) => {
              setTermParam(id);
              setTransfer(null);
            }}
          />
        ) : (
          <p className="text-[15px] text-ink-3">{terms.error ?? 'กำลังโหลดรายการวาระ'}</p>
        )}
        <SelectField
          label="ฝ่าย"
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          placeholder="ทุกฝ่าย"
          options={[...departments.map((d) => ({ value: d.code, label: d.nameTh })), { value: '-', label: 'ที่ปรึกษาและคณะกรรมการบริหาร' }]}
        />
        <TextField label="ค้นหาในรายการ" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ชื่อ รหัส หรือตำแหน่ง" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabRow
          className="min-w-0 max-w-full"
          value={(status || 'ALL') as AppointmentStatus | 'ALL'}
          onChange={(v) => setStatus(v === 'ALL' ? '' : v)}
          tabs={[
            { value: 'ALL' as const, label: 'ทั้งหมด', count: inDept.length },
            ...APPOINTMENT_STATUSES.map((s) => ({ value: s, label: LABEL.appointmentStatus[s], count: count(s) })),
          ]}
        />
        {canManage && term && term.status !== 'CLOSED' && (
          <Button variant="primary" icon={<UserPlus />} onClick={() => setDialog({ kind: 'create' })}>
            แต่งตั้ง
          </Button>
        )}
      </div>

      {term && (
        <p className="flex flex-wrap items-center gap-2 px-1 text-[15px] text-ink-3">
          <TermStatusTag s={term.status} />
          <span className="num">{thaiRange(term.startsOn, term.endsOn)}</span>
          {term.status === 'CLOSED' && <span>· วาระนี้ปิดแล้ว ดูประวัติได้อย่างเดียว</span>}
          {term.status === 'DRAFT' && <span>· วาระร่าง: แต่งตั้งล่วงหน้าได้ แต่จะอนุมัติได้เมื่อเปิดใช้วาระแล้ว</span>}
          {!canManage && res.data && <span>· คุณดูได้เฉพาะรายการในขอบเขตสิทธิ์ของคุณ</span>}
        </p>
      )}

      {transfer && (
        <section role="status" className="rounded-[18px] bg-ink px-5 py-4 text-white">
          <p className="text-[17px] font-bold">ย้าย/เลื่อนตำแหน่งเรียบร้อย</p>
          <p className="mt-1 text-[15px] text-white/80">
            ตำแหน่งเดิมสิ้นสุดแล้วและเก็บไว้ในประวัติ · เพิกถอนสิทธิ์ที่ผูกกับตำแหน่งเดิม <span className="num">{fmt(transfer.grantsRevoked)}</span> รายการ
          </p>
          {transfer.subordinatesToReview > 0 ? (
            <div className="mt-3">
              <p className="text-[15px]">
                มี <span className="num font-bold text-brand-on-ink">{fmt(transfer.subordinatesToReview)}</span> คนที่ยังรายงานต่อตำแหน่งเดิม ควรเปลี่ยนสายรายงาน:
              </p>
              <ul className="mt-2 flex flex-col gap-2">
                {subordinates.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-white/10 px-3 py-2">
                    <span className="text-[15px]">
                      {apptName(a)} · {a.positionTh}
                    </span>
                    <Button size="sm" onClick={() => setDialog({ kind: 'reports-to', appt: a })}>
                      เปลี่ยนสายรายงาน
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-1 text-[15px] text-white/80">ไม่มีผู้ใต้สายรายงานที่ต้องตรวจสอบ</p>
          )}
          <Button size="sm" variant="ghost" className="mt-3 text-white hover:bg-white/10 hover:text-white" onClick={() => setTransfer(null)}>
            ปิดข้อความนี้
          </Button>
        </section>
      )}

      <Loadable
        loading={(res.loading && !res.data) || (terms.loading && !terms.data)}
        error={res.error}
        status={res.status}
        onRetry={reload}
        empty={{
          when: Boolean(res.data && rows.length === 0),
          title: all.length ? 'ไม่มีรายการที่ตรงกับตัวกรอง' : 'ยังไม่มีการแต่งตั้งในวาระนี้',
          body: all.length ? 'ลองเปลี่ยนสถานะ ฝ่าย หรือคำค้นหา' : canManage ? 'กด “แต่งตั้ง” เพื่อเพิ่มคนเข้าตำแหน่ง' : undefined,
        }}
      >
        <AppointmentList rows={rows} byId={byId} canManage={canManage} onManage={(a) => setDialog({ kind: 'manage', appt: a })} />
      </Loadable>

      {term && terms.data && (
        <AppointmentDialogs
          dialog={dialog}
          setDialog={setDialog}
          term={term}
          today={terms.data.today}
          appointments={all}
          positions={positions.data?.positions ?? []}
          positionsError={positions.error}
          onChanged={reload}
          onTransferred={(r) => {
            setTransfer(r);
            reload();
          }}
        />
      )}
    </div>
  );
}

function AppointmentList({
  rows,
  byId,
  canManage,
  onManage,
}: {
  rows: Appointment[];
  byId: Map<string, Appointment>;
  canManage: boolean;
  onManage: (a: Appointment) => void;
}) {
  const { can } = useP1();
  const actionable = (a: Appointment) => canManage && LIVE.has(a.status) && a.termStatus !== 'CLOSED';
  const supLabel = (a: Appointment) => {
    if (!a.reportsToAppointmentId) return null;
    const s = byId.get(a.reportsToAppointmentId);
    return s ? `${s.positionTh} (${s.nickname ?? s.firstNameTh ?? '—'})` : 'มีหัวหน้าสายรายงาน (นอกขอบเขตที่คุณเห็น)';
  };
  const name = (a: Appointment) =>
    a.firstNameTh ? (
      <Link to={memberHref(can, a.memberId)} className="font-semibold break-words text-ink hover:underline">
        {apptName(a)}
      </Link>
    ) : (
      <span className="text-ink-3">{apptName(a)}</span>
    );
  const kind = (a: Appointment) => (a.isPrimary ? <Tag tone="dark">ตำแหน่งหลัก</Tag> : <Tag>ตำแหน่งรอง</Tag>);

  return (
    <>
      {/* Phones and tablets: cards. */}
      <ul className="flex flex-col gap-3 lg:hidden">
        {rows.map((a) => (
          <li key={a.id} className="card px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[16.5px]">{name(a)}</p>
                {a.memberCode && <p className="docno text-[13px]">{a.memberCode}</p>}
              </div>
              <AppointmentStatusTag s={a.status} />
            </div>
            <p className="mt-2 text-[15.5px] font-medium break-words">{a.positionTh}</p>
            <p className="text-[14.5px] text-ink-3">{a.departmentTh ?? LABEL.tier[a.tier]}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {kind(a)}
              <span className="num text-[14.5px] text-ink-2">{thaiRange(a.startsOn, a.endsOn)}</span>
            </div>
            {supLabel(a) && <p className="mt-1.5 text-[14px] text-ink-3">รายงานต่อ {supLabel(a)}</p>}
            {a.endedReason && <p className="mt-1.5 text-[14px] break-words text-ink-3">เหตุผล: {a.endedReason}</p>}
            {actionable(a) && (
              <Button size="sm" icon={<Settings2 />} className="mt-3 w-full" onClick={() => onManage(a)}>
                จัดการ
              </Button>
            )}
          </li>
        ))}
      </ul>

      {/* Desktop: table. */}
      <div className="card hidden overflow-x-auto lg:block">
        <table className="w-full text-left text-[15px]">
          <caption className="sr-only">รายการแต่งตั้งในวาระที่เลือก</caption>
          <thead>
            <tr className="border-b-[1.5px] border-rule-soft text-[14px] text-ink-3">
              <th scope="col" className="px-5 py-3 font-semibold">สมาชิก</th>
              <th scope="col" className="px-3 py-3 font-semibold">ตำแหน่ง</th>
              <th scope="col" className="px-3 py-3 font-semibold">ช่วงเวลา</th>
              <th scope="col" className="px-3 py-3 font-semibold">สถานะ</th>
              <th scope="col" className="px-3 py-3 font-semibold">รายงานต่อ</th>
              {canManage && (
                <th scope="col" className="px-5 py-3 font-semibold">
                  <span className="sr-only">การจัดการ</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="list-row align-top">
                <td className="px-5 py-3">
                  {name(a)}
                  {a.memberCode && <div className="docno text-[13px]">{a.memberCode}</div>}
                </td>
                <td className="px-3 py-3">
                  <div className="font-medium">{a.positionTh}</div>
                  <div className="text-[14px] text-ink-3">{a.departmentTh ?? LABEL.tier[a.tier]}</div>
                  <div className="mt-1">{kind(a)}</div>
                </td>
                <td className="num px-3 py-3 whitespace-nowrap">{thaiRange(a.startsOn, a.endsOn)}</td>
                <td className="px-3 py-3">
                  <AppointmentStatusTag s={a.status} />
                  {a.endedReason && <div className="mt-1 max-w-[220px] text-[13.5px] break-words text-ink-3">{a.endedReason}</div>}
                </td>
                <td className="px-3 py-3 text-[14.5px] text-ink-2">{supLabel(a) ?? <span className="text-ink-3">—</span>}</td>
                {canManage && (
                  <td className="px-5 py-3 text-right">
                    {actionable(a) && (
                      <Button size="sm" icon={<Settings2 />} onClick={() => onManage(a)} aria-label={`จัดการตำแหน่ง ${a.positionTh} ของ ${apptName(a)}`}>
                        จัดการ
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
