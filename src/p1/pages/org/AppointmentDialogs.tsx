import { ArrowRightLeft, CircleStop, GitBranch, Play, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { LABEL } from '../../../shared/p1';
import { Sheet, useToast } from '../../../ui/Sheet';
import { Button, Checkbox, SelectField, TextArea, TextField } from '../../../ui/primitives';
import { post, V1Error } from '../../api';
import { useP1 } from '../../session';
import type { MemberListItem } from '../../types';
import { AppointmentStatusTag, ReasonSheet, thaiDate, thaiRange } from '../../ui';
import {
  addDays,
  apptName,
  clampDate,
  defaultStart,
  lastDayOf,
  positionOptions,
  seatsTaken,
  suggestSupervisor,
  supervisorOptions,
} from './appointmentUtils';
import { MemberPicker } from './MemberPicker';
import { ConfirmSheet, endFromLastDay, fmt, FormSheet, RangeHint } from './orgShared';
import type { Appointment, Position, TermsResponse, TransferResult } from './orgTypes';

export type ApptDialog =
  | { kind: 'create' }
  | { kind: 'manage' | 'activate' | 'end' | 'cancel' | 'transfer' | 'reports-to'; appt: Appointment }
  | null;

type TermRow = TermsResponse['terms'][number];

interface Props {
  dialog: ApptDialog;
  setDialog: (d: ApptDialog) => void;
  term: TermRow;
  today: string;
  appointments: Appointment[];
  positions: Position[];
  positionsError: string | null;
  onChanged: () => void;
  onTransferred: (r: TransferResult) => void;
}

/**
 * Reason sheets only show the `reason` field error; fold the other field messages into the
 * banner, and on a conflict reload the list so the next attempt carries the fresh version.
 */
function explain(e: unknown, reload: () => void): never {
  if (e instanceof V1Error) {
    const { reason, ...rest } = e.fieldErrors;
    const extra = Object.values(rest);
    let msg = extra.length ? `${e.message}: ${extra.join(' · ')}` : e.message;
    if (e.status === 409) {
      reload();
      msg += ' — โหลดข้อมูลล่าสุดให้แล้ว ตรวจสอบอีกครั้งแล้วกดยืนยัน';
    }
    throw new V1Error(e.status, e.code, msg, reason ? { reason } : {}, e.requestId);
  }
  throw e;
}

export function AppointmentDialogs(props: Props) {
  const { dialog, setDialog, appointments } = props;
  if (!dialog) return null;
  const close = () => setDialog(null);
  if (dialog.kind === 'create') return <CreateSheet {...props} onClose={close} />;
  // Always act on the freshest copy (version) of the row.
  const appt = appointments.find((a) => a.id === dialog.appt.id) ?? dialog.appt;
  switch (dialog.kind) {
    case 'manage':
      return <ManageSheet appt={appt} term={props.term} onClose={close} onPick={(kind) => setDialog({ kind, appt })} />;
    case 'activate':
      return <ActivateSheet appt={appt} {...props} onClose={close} />;
    case 'end':
      return <EndSheet appt={appt} {...props} onClose={close} />;
    case 'cancel':
      return <CancelSheet appt={appt} {...props} onClose={close} />;
    case 'transfer':
      return <TransferSheet appt={appt} {...props} onClose={close} />;
    case 'reports-to':
      return <ReportsToSheet appt={appt} {...props} onClose={close} />;
  }
}

function Summary({ appt }: { appt: Appointment }) {
  return (
    <div className="rounded-[18px] bg-ground px-4 py-3">
      <p className="text-[16.5px] font-semibold break-words">{apptName(appt)}</p>
      <p className="text-[15px] break-words text-ink-2">
        {appt.positionTh} · {appt.departmentTh ?? LABEL.tier[appt.tier]}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <AppointmentStatusTag s={appt.status} />
        <span className="num text-[14.5px] text-ink-2">{thaiRange(appt.startsOn, appt.endsOn)}</span>
        <span className="text-[14px] text-ink-3">{appt.isPrimary ? 'ตำแหน่งหลัก' : 'ตำแหน่งรอง'}</span>
      </div>
    </div>
  );
}

function ManageSheet({
  appt,
  term,
  onClose,
  onPick,
}: {
  appt: Appointment;
  term: TermRow;
  onClose: () => void;
  onPick: (k: 'activate' | 'end' | 'cancel' | 'transfer' | 'reports-to') => void;
}) {
  const action = (kind: 'activate' | 'end' | 'cancel' | 'transfer' | 'reports-to', icon: ReactNode, label: string, help: string, disabled?: string) => (
    <li>
      <button
        type="button"
        disabled={Boolean(disabled)}
        onClick={() => onPick(kind)}
        className="flex min-h-[64px] w-full items-start gap-3 rounded-[16px] px-3 py-3 text-left transition-colors hover:bg-ground disabled:opacity-50 [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0"
      >
        {icon}
        <span>
          <span className="block text-[16px] font-semibold">{label}</span>
          <span className="block text-[14px] text-ink-3">{disabled ?? help}</span>
        </span>
      </button>
    </li>
  );
  return (
    <Sheet open onClose={onClose} title="จัดการตำแหน่ง">
      <div className="flex flex-col gap-4">
        <Summary appt={appt} />
        <ul className="flex flex-col gap-1">
          {appt.status === 'PLANNED' &&
            action(
              'activate',
              <Play />,
              'อนุมัติให้มีผล',
              'ตำแหน่งจะมีผลตามช่วงวันที่ และสร้างสิทธิ์พื้นฐานให้',
              term.status !== 'CURRENT' ? 'อนุมัติได้เมื่อวาระนี้เป็นวาระปัจจุบันแล้ว' : undefined
            )}
          {appt.status === 'ACTIVE' && action('transfer', <ArrowRightLeft />, 'ย้ายฝ่าย / เลื่อนตำแหน่ง', 'ปิดตำแหน่งเดิม ณ วันที่มีผล แล้วเปิดตำแหน่งใหม่ในขั้นตอนเดียว')}
          {appt.status === 'ACTIVE' && action('end', <CircleStop />, 'สิ้นสุดตำแหน่ง', 'เช่น ลาออกหรือหมดหน้าที่ก่อนจบวาระ ประวัติยังอยู่')}
          {action('reports-to', <GitBranch />, 'เปลี่ยนสายรายงาน', 'กำหนดว่าตำแหน่งนี้รายงานต่อใคร')}
          {action('cancel', <XCircle />, 'ยกเลิกการแต่งตั้ง', 'ใช้เมื่อบันทึกผิดหรือไม่ได้ดำรงตำแหน่งจริง ต่างจากการสิ้นสุด')}
        </ul>
      </div>
    </Sheet>
  );
}

function CreateSheet({ term, today, appointments, positions, positionsError, onChanged, onClose }: Props & { onClose: () => void }) {
  const toast = useToast();
  const { can } = useP1();
  const termLast = lastDayOf(term.endsOn);
  const [member, setMember] = useState<MemberListItem | null>(null);
  const [positionId, setPositionId] = useState('');
  const [startsOn, setStartsOn] = useState(defaultStart(today, term.startsOn, term.endsOn));
  const [last, setLast] = useState(termLast);
  const [isPrimary, setIsPrimary] = useState(true);
  const [activate, setActivate] = useState(false);
  const [reportsTo, setReportsTo] = useState('');
  const [reportsTouched, setReportsTouched] = useState(false);
  const [note, setNote] = useState('');

  const position = positions.find((p) => p.id === positionId);
  const endsOn = endFromLastDay(last);
  const memberAppts = member ? appointments.filter((a) => a.memberId === member.id && a.status !== 'CANCELLED') : [];
  const overlapping = memberAppts.filter((a) => startsOn && endsOn && a.startsOn < endsOn && startsOn < a.endsOn);
  const primaryClash = overlapping.find((a) => a.isPrimary);
  const samePosition = overlapping.find((a) => a.positionId === positionId);
  const taken = position?.maxConcurrentHolders && startsOn && endsOn ? seatsTaken(appointments, position.id, startsOn, endsOn) : 0;
  const full = Boolean(position?.maxConcurrentHolders && taken >= position.maxConcurrentHolders);

  const pickMember = (m: MemberListItem | null) => {
    setMember(m);
    if (m) {
      const clash = appointments.some((a) => a.memberId === m.id && a.status !== 'CANCELLED' && a.isPrimary && a.startsOn < endsOn && startsOn < a.endsOn);
      setIsPrimary(!clash);
      if (!reportsTouched) setReportsTo(suggestSupervisor(position, appointments, m.id));
    }
  };
  const pickPosition = (id: string) => {
    setPositionId(id);
    if (!reportsTouched) setReportsTo(suggestSupervisor(positions.find((p) => p.id === id), appointments, member?.id));
  };

  const submit = async () => {
    if (!member) throw new V1Error(400, 'VALIDATION', 'กรุณาตรวจสอบข้อมูลที่กรอก', { memberId: 'กรุณาเลือกสมาชิก' });
    await post('/appointments', {
      memberId: member.id,
      termId: term.id,
      positionId: positionId || null,
      startsOn,
      endsOn,
      isPrimary,
      activate: term.status === 'CURRENT' ? activate : false,
      reportsToAppointmentId: position?.tier === 'ADVISOR' ? null : reportsTo || null,
      appointmentNote: note.trim() || null,
    });
    toast(activate && term.status === 'CURRENT' ? 'แต่งตั้งและอนุมัติให้มีผลแล้ว' : 'บันทึกการแต่งตั้ง (รออนุมัติ) แล้ว');
    onChanged();
    onClose();
  };

  return (
    <FormSheet open onClose={onClose} title="แต่งตั้งตำแหน่ง" submitLabel="บันทึกการแต่งตั้ง" wide onSubmit={submit} onReload={onChanged} closeOnReload={false} fieldMap={{ endsOn: 'last' }}>
      {(fe) => (
        <>
          <p className="text-[15px] text-ink-3">
            วาระ <strong className="text-ink">{term.nameTh}</strong> · <span className="num">{thaiRange(term.startsOn, term.endsOn)}</span>
          </p>
          {can('members.read') ? (
            <MemberPicker value={member} onChange={pickMember} error={fe.memberId} />
          ) : (
            <p className="rounded-[14px] bg-brand-soft px-4 py-3 text-[15px] text-brand-ink">ต้องมีสิทธิ์ดูทะเบียนสมาชิกจึงจะค้นหาสมาชิกเพื่อแต่งตั้งได้</p>
          )}
          {memberAppts.length > 0 && (
            <div className="-mt-2 rounded-[14px] bg-ground px-4 py-3 text-[14.5px] text-ink-2">
              <p className="font-semibold">ตำแหน่งของคนนี้ในวาระนี้</p>
              <ul className="mt-1">
                {memberAppts.map((a) => (
                  <li key={a.id} className="num">
                    {a.positionTh} · {thaiRange(a.startsOn, a.endsOn)} · {LABEL.appointmentStatus[a.status]} · {a.isPrimary ? 'หลัก' : 'รอง'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <SelectField
            label="ตำแหน่ง"
            required
            value={positionId}
            onChange={(e) => pickPosition(e.target.value)}
            placeholder={positions.length ? 'เลือกตำแหน่ง' : positionsError ? 'โหลดรายการตำแหน่งไม่ได้' : 'กำลังโหลดรายการตำแหน่ง'}
            options={positionOptions(positions)}
            error={fe.positionId ?? positionsError ?? undefined}
          />
          {position?.maxConcurrentHolders ? (
            <p className={full ? '-mt-2 text-[14.5px] font-medium text-brand-ink' : '-mt-2 text-[14.5px] text-ink-3'}>
              ตำแหน่งนี้รับได้ <span className="num">{fmt(position.maxConcurrentHolders)}</span> คนพร้อมกัน · ช่วงวันที่นี้มีแล้ว{' '}
              <span className="num">{fmt(taken)}</span> คน
              {full && ' — เต็มแล้ว ระบบจะไม่ยอมบันทึก ให้สิ้นสุดหรือย้ายคนเดิมก่อน หรือเลือกช่วงวันที่ที่ไม่ทับกัน'}
            </p>
          ) : null}
          {samePosition && (
            <p className="-mt-2 text-[14.5px] font-medium text-brand-ink">คนนี้มีตำแหน่งนี้อยู่แล้วในช่วงวันที่ที่ทับกัน ระบบจะไม่ยอมบันทึกซ้ำ</p>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="วันเริ่มดำรงตำแหน่ง"
              type="date"
              required
              min={term.startsOn}
              max={termLast}
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              error={fe.startsOn}
            />
            <TextField
              label="วันสุดท้ายของตำแหน่ง"
              type="date"
              required
              min={startsOn || term.startsOn}
              max={termLast}
              value={last}
              onChange={(e) => setLast(e.target.value)}
              hint="นับรวมวันนี้ด้วย ต้องอยู่ภายในวาระ"
              error={fe.last}
            />
          </div>
          <RangeHint startsOn={startsOn} last={last} />
          <div>
            <Checkbox label="เป็นตำแหน่งหลักของคนนี้" checked={isPrimary} onChange={setIsPrimary} />
            <p className={primaryClash && isPrimary ? 'text-[14px] font-medium text-brand-ink' : 'text-[14px] text-ink-3'}>
              {primaryClash
                ? `มีตำแหน่งหลักในช่วงนี้แล้ว (${primaryClash.positionTh}) ${isPrimary ? '— ระบบจะไม่ยอมบันทึก ให้ตั้งเป็นตำแหน่งรอง' : '— บันทึกเป็นตำแหน่งรอง'}`
                : 'แต่ละคนมีตำแหน่งหลักได้หนึ่งตำแหน่งต่อช่วงเวลา ตำแหน่งรองไม่ให้สิทธิ์ใช้งานเพิ่มโดยอัตโนมัติ'}
            </p>
          </div>
          {position?.tier !== 'ADVISOR' && (
            <SelectField
              label="รายงานต่อ"
              value={reportsTo}
              onChange={(e) => {
                setReportsTo(e.target.value);
                setReportsTouched(true);
              }}
              placeholder="ไม่ระบุสายรายงาน"
              options={supervisorOptions(appointments, { memberId: member?.id })}
              hint={reportsTouched ? 'ที่ปรึกษาไม่อยู่ในสายรายงาน' : 'ระบบเลือกหัวหน้าฝ่าย/ประธานให้ตามตำแหน่ง เปลี่ยนได้'}
              error={fe.reportsToAppointmentId}
            />
          )}
          {term.status === 'CURRENT' ? (
            <div>
              <Checkbox label="อนุมัติให้มีผลทันที" checked={activate} onChange={setActivate} />
              <p className="text-[14px] text-ink-3">ถ้าไม่เลือก จะบันทึกเป็น “รออนุมัติ” ยังไม่ให้สิทธิ์ใด ๆ จนกว่าจะอนุมัติ</p>
            </div>
          ) : (
            <p className="text-[14px] text-ink-3">วาระนี้ยังไม่ใช่วาระปัจจุบัน จะบันทึกเป็น “รออนุมัติ” และอนุมัติได้เมื่อเปิดใช้วาระแล้ว</p>
          )}
          <TextArea label="บันทึกเพิ่มเติม" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} error={fe.appointmentNote} />
        </>
      )}
    </FormSheet>
  );
}

function ActivateSheet({ appt, onChanged, onClose }: Props & { appt: Appointment; onClose: () => void }) {
  const toast = useToast();
  return (
    <ConfirmSheet
      open
      onClose={onClose}
      title="อนุมัติให้มีผล"
      confirmLabel="อนุมัติ"
      onReload={onChanged}
      onConfirm={async () => {
        await post(`/appointments/${appt.id}/activate`, { version: appt.version });
        toast('อนุมัติให้ตำแหน่งมีผลแล้ว');
        onChanged();
      }}
    >
      <Summary appt={appt} />
      <p>ตำแหน่งจะมีผลตามช่วงวันที่ และระบบจะสร้างสิทธิ์พื้นฐานของสมาชิกคณะทำงานในวาระนี้ให้ (ตำแหน่งรองไม่ได้สิทธิ์เพิ่มเติม)</p>
    </ConfirmSheet>
  );
}

function EndSheet({ appt, today, onChanged, onClose }: Props & { appt: Appointment; onClose: () => void }) {
  const toast = useToast();
  const maxLast = lastDayOf(appt.endsOn);
  const [last, setLast] = useState(clampDate(today, appt.startsOn, maxLast));
  return (
    <ReasonSheet
      open
      onClose={onClose}
      title="สิ้นสุดตำแหน่ง"
      confirmLabel="สิ้นสุดตำแหน่ง"
      danger
      description={
        <div className="flex flex-col gap-3">
          <Summary appt={appt} />
          <p>ตำแหน่งจะเปลี่ยนเป็น “สิ้นสุดแล้ว” หลังวันสุดท้ายที่เลือก สิทธิ์ที่ผูกกับตำแหน่งนี้จะถูกเพิกถอน ประวัติยังอยู่ครบ</p>
        </div>
      }
      onConfirm={async (reason) => {
        try {
          const r = await post<{ grantsRevoked: number }>(`/appointments/${appt.id}/end`, { version: appt.version, endsOn: addDays(last, 1), reason });
          toast(`สิ้นสุดตำแหน่งแล้ว · เพิกถอนสิทธิ์ ${fmt(r.grantsRevoked)} รายการ`);
          onChanged();
        } catch (e) {
          explain(e, onChanged);
        }
      }}
    >
      <TextField
        label="วันสุดท้ายที่ดำรงตำแหน่ง"
        type="date"
        required
        min={appt.startsOn}
        max={maxLast}
        value={last}
        onChange={(e) => setLast(e.target.value)}
        hint={`ระหว่าง ${thaiDate(appt.startsOn, { short: true })} ถึง ${thaiDate(maxLast, { short: true })}`}
      />
    </ReasonSheet>
  );
}

function CancelSheet({ appt, onChanged, onClose }: Props & { appt: Appointment; onClose: () => void }) {
  const toast = useToast();
  return (
    <ReasonSheet
      open
      onClose={onClose}
      title="ยกเลิกการแต่งตั้ง"
      confirmLabel="ยกเลิกการแต่งตั้ง"
      danger
      description={
        <div className="flex flex-col gap-3">
          <Summary appt={appt} />
          <p>
            ใช้เมื่อบันทึกผิดหรือไม่ได้ดำรงตำแหน่งจริง รายการจะถูกเก็บไว้เป็น “ยกเลิก” (ไม่ลบ) สิทธิ์ที่ผูกอยู่จะถูกเพิกถอน และคนที่รายงานต่อตำแหน่งนี้จะถูกปลดสายรายงาน
            {appt.status === 'ACTIVE' && ' · ถ้าเคยดำรงตำแหน่งจริงแล้ว ให้ใช้ “สิ้นสุดตำแหน่ง” แทน'}
          </p>
        </div>
      }
      onConfirm={async (reason) => {
        try {
          const r = await post<{ grantsRevoked: number; reportsDetached: number }>(`/appointments/${appt.id}/cancel`, { version: appt.version, reason });
          toast(`ยกเลิกแล้ว · เพิกถอนสิทธิ์ ${fmt(r.grantsRevoked)} · ปลดสายรายงาน ${fmt(r.reportsDetached)} รายการ`);
          onChanged();
        } catch (e) {
          explain(e, onChanged);
        }
      }}
    />
  );
}

function TransferSheet({ appt, today, appointments, positions, positionsError, onChanged, onTransferred, onClose }: Props & { appt: Appointment; onClose: () => void }) {
  const toast = useToast();
  const minEff = addDays(appt.startsOn, 1);
  const maxEff = lastDayOf(appt.endsOn);
  const [positionId, setPositionId] = useState('');
  const [eff, setEff] = useState(minEff <= maxEff ? clampDate(today, minEff, maxEff) : '');
  const [reportsTo, setReportsTo] = useState('');
  const [touched, setTouched] = useState(false);
  const target = positions.find((p) => p.id === positionId);
  const taken = target?.maxConcurrentHolders && eff ? seatsTaken(appointments, target.id, eff, appt.endsOn) : 0;
  const full = Boolean(target?.maxConcurrentHolders && taken >= target.maxConcurrentHolders);
  const others = appointments.filter((a) => a.id !== appt.id);

  return (
    <ReasonSheet
      open
      onClose={onClose}
      title="ย้ายฝ่าย / เลื่อนตำแหน่ง"
      confirmLabel="ย้าย/เลื่อนตำแหน่ง"
      description={
        <div className="flex flex-col gap-3">
          <Summary appt={appt} />
          <p>ระบบจะปิดตำแหน่งเดิม ณ วันก่อนวันที่มีผล แล้วเปิดตำแหน่งใหม่ (มีผลทันที) ถึงวันสิ้นสุดเดิม ในขั้นตอนเดียว ประวัติตำแหน่งเดิมยังอยู่</p>
        </div>
      }
      onConfirm={async (reason) => {
        if (!positionId) throw new V1Error(400, 'VALIDATION', 'กรุณาเลือกตำแหน่งใหม่');
        try {
          const r = await post<TransferResult>(`/appointments/${appt.id}/transfer`, {
            version: appt.version,
            positionId,
            effectiveOn: eff,
            reason,
            reportsToAppointmentId: target?.tier === 'ADVISOR' ? null : reportsTo || null,
          });
          toast('ย้าย/เลื่อนตำแหน่งแล้ว');
          onTransferred(r);
        } catch (e) {
          explain(e, onChanged);
        }
      }}
    >
      {minEff > maxEff ? (
        <p className="rounded-[14px] bg-brand-soft px-4 py-3 text-[15px] text-brand-ink">ตำแหน่งนี้สั้นเกินกว่าจะย้ายกลางทางได้ ให้สิ้นสุดตำแหน่งแล้วแต่งตั้งใหม่แทน</p>
      ) : (
        <>
          <SelectField
            label="ตำแหน่งใหม่"
            required
            value={positionId}
            onChange={(e) => {
              setPositionId(e.target.value);
              if (!touched) setReportsTo(suggestSupervisor(positions.find((p) => p.id === e.target.value), others, appt.memberId));
            }}
            placeholder={positions.length ? 'เลือกตำแหน่งใหม่' : positionsError ? 'โหลดรายการตำแหน่งไม่ได้' : 'กำลังโหลดรายการตำแหน่ง'}
            options={positionOptions(positions, appt.positionId)}
            error={positionsError ?? undefined}
          />
          {full && (
            <p className="-mt-2 text-[14.5px] font-medium text-brand-ink">
              ตำแหน่งนี้มีผู้ดำรงตำแหน่งครบ <span className="num">{fmt(target?.maxConcurrentHolders)}</span> คนแล้วในช่วงนี้ ระบบจะไม่ยอมบันทึก
            </p>
          )}
          <TextField
            label="วันที่ตำแหน่งใหม่มีผล"
            type="date"
            required
            min={minEff}
            max={maxEff}
            value={eff}
            onChange={(e) => setEff(e.target.value)}
            hint={eff ? `วันสุดท้ายของตำแหน่งเดิมคือ ${thaiDate(addDays(eff, -1), { short: true })}` : undefined}
          />
          {target?.tier !== 'ADVISOR' && (
            <SelectField
              label="รายงานต่อ (ตำแหน่งใหม่)"
              value={reportsTo}
              onChange={(e) => {
                setReportsTo(e.target.value);
                setTouched(true);
              }}
              placeholder="ไม่ระบุสายรายงาน"
              options={supervisorOptions(others, { memberId: appt.memberId })}
            />
          )}
        </>
      )}
    </ReasonSheet>
  );
}

function ReportsToSheet({ appt, appointments, onChanged, onClose }: Props & { appt: Appointment; onClose: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(appt.reportsToAppointmentId ?? '');
  const advisor = appt.tier === 'ADVISOR';
  return (
    <FormSheet
      open
      onClose={onClose}
      title="เปลี่ยนสายรายงาน"
      onReload={onChanged}
      closeOnReload={false}
      onSubmit={async () => {
        await post(`/appointments/${appt.id}/reports-to`, { version: appt.version, reportsToAppointmentId: value || null });
        toast('บันทึกสายรายงานแล้ว');
        onChanged();
        onClose();
      }}
    >
      {(fe) => (
        <>
          <Summary appt={appt} />
          <SelectField
            label="รายงานต่อ"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="ไม่ระบุสายรายงาน"
            options={supervisorOptions(appointments, { memberId: appt.memberId, self: appt })}
            error={fe.reportsToAppointmentId}
            hint="แสดงเฉพาะตำแหน่งที่ยังมีผลหรือรออนุมัติ ไม่รวมที่ปรึกษา ตัวเอง และคนที่รายงานต่อตำแหน่งนี้อยู่แล้ว (กันสายรายงานวนกลับ)"
          />
          {advisor && <p className="text-[14.5px] text-ink-3">ที่ปรึกษาเป็นกลุ่มให้คำแนะนำ โดยทั่วไปไม่ต้องกำหนดสายรายงาน</p>}
        </>
      )}
    </FormSheet>
  );
}
