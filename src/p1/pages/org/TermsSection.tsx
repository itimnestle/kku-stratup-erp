import { CalendarPlus, Pencil, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { takeQueryParam } from '../../../lib/router';
import { addDays, inRange } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, TextField } from '../../../ui/primitives';
import { del, patch, post } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { Loadable, ReasonSheet, TermStatusTag, thaiDate, thaiDateTime, thaiRange } from '../../ui';
import { ConfirmSheet, dayCount, endFromLastDay, fmt, FormSheet, lastDay, RangeHint, useTerms } from './orgShared';
import type { AppointmentsResponse, CloseTermResult, TermsResponse } from './orgTypes';

type TermRow = TermsResponse['terms'][number];
type Dialog = { kind: 'create' } | { kind: 'edit' | 'activate' | 'close' | 'delete'; term: TermRow } | null;

export function TermsSection() {
  const res = useTerms();
  const [dialog, setDialog] = useState<Dialog>(() => (new URLSearchParams(window.location.search).get('new') ? { kind: 'create' } : null));
  useEffect(() => {
    takeQueryParam('new'); // one-shot ?new=1 from the dashboard
  }, []);
  const data = res.data;
  const current = data?.terms.find((t) => t.status === 'CURRENT') ?? null;
  const reload = () => void res.reload();
  const done = () => {
    setDialog(null);
    reload();
  };

  return (
    <Loadable
      loading={res.loading && !data}
      error={res.error}
      status={res.status}
      onRetry={reload}
      empty={{
        when: Boolean(data && !data.terms.length),
        title: 'ยังไม่มีวาระการบริหาร',
        body: data?.canManage ? 'สร้างวาระแรก แล้วเปิดใช้เป็นวาระปัจจุบันเมื่อถึงวันเริ่ม' : 'ผู้ดูแลระบบยังไม่ได้สร้างวาระ',
        action: data?.canManage ? (
          <Button variant="primary" icon={<CalendarPlus />} onClick={() => setDialog({ kind: 'create' })}>
            สร้างวาระ
          </Button>
        ) : undefined,
      }}
    >
      {data && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="max-w-[62ch] text-[15px] text-ink-3">
              วันนี้ <span className="num">{thaiDate(data.today)}</span> · มีวาระปัจจุบันได้ครั้งละหนึ่งวาระ และช่วงวันที่ของแต่ละวาระต้องไม่ทับกัน
            </p>
            {data.canManage && (
              <Button variant="primary" icon={<CalendarPlus />} onClick={() => setDialog({ kind: 'create' })}>
                สร้างวาระ
              </Button>
            )}
          </div>
          <ul className="flex flex-col gap-3">
            {data.terms.map((t) => (
              <li key={t.id}>
                <TermCard t={t} today={data.today} current={current} canManage={data.canManage} onAction={(kind) => setDialog({ kind, term: t })} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {data?.canManage && dialog?.kind === 'create' && <TermFormSheet terms={data.terms} onClose={() => setDialog(null)} onSaved={done} />}
      {data && dialog?.kind === 'edit' && <TermFormSheet term={dialog.term} terms={data.terms} onClose={() => setDialog(null)} onSaved={done} onReload={reload} />}
      {dialog?.kind === 'activate' && <ActivateSheet term={dialog.term} onClose={() => setDialog(null)} onDone={done} onReload={reload} />}
      {dialog?.kind === 'delete' && <DeleteSheet term={dialog.term} onClose={() => setDialog(null)} onDone={done} onReload={reload} />}
      {data && dialog?.kind === 'close' && <CloseSheet term={dialog.term} today={data.today} onClose={() => setDialog(null)} onDone={done} />}
    </Loadable>
  );
}

function TermCard({
  t,
  today,
  current,
  canManage,
  onAction,
}: {
  t: TermRow;
  today: string;
  current: TermRow | null;
  canManage: boolean;
  onAction: (kind: 'edit' | 'activate' | 'close' | 'delete') => void;
}) {
  const todayIn = inRange(today, t.startsOn, t.endsOn);
  const activateBlock =
    t.status !== 'DRAFT'
      ? null
      : current
        ? `เปิดใช้ไม่ได้ตอนนี้: มี${current.nameTh}เป็นวาระปัจจุบันอยู่ ต้องปิดวาระนั้นก่อน`
        : !todayIn
          ? today < t.startsOn
            ? `เปิดใช้ได้ตั้งแต่ ${thaiDate(t.startsOn)} (วันเริ่มวาระ)`
            : 'วาระนี้เลยช่วงวันที่ไปแล้ว จึงเปิดเป็นวาระปัจจุบันไม่ได้'
          : null;
  return (
    <article className="card px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[18px] font-bold break-words">{t.nameTh}</h2>
          <p className="text-[14.5px] break-words text-ink-3">
            {t.nameEn} · <span className="docno">{t.code}</span>
          </p>
        </div>
        <TermStatusTag s={t.status} />
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-[15px]">
        <div>
          <dt className="text-[14px] text-ink-3">ช่วงวาระ (รวมวันสุดท้าย)</dt>
          <dd className="num font-medium">{thaiRange(t.startsOn, t.endsOn)}</dd>
        </div>
        <div>
          <dt className="text-[14px] text-ink-3">ระยะเวลา</dt>
          <dd className="num font-medium">{fmt(dayCount(t.startsOn, t.endsOn))} วัน</dd>
        </div>
        {t.closedAt && (
          <div>
            <dt className="text-[14px] text-ink-3">ปิดวาระเมื่อ</dt>
            <dd className="num font-medium">{thaiDateTime(t.closedAt)}</dd>
          </div>
        )}
      </dl>
      {canManage && (
        <div className="mt-4 flex flex-col gap-2.5">
          <div className="flex flex-wrap gap-2.5">
            <Button size="sm" icon={<Pencil />} onClick={() => onAction('edit')}>
              {t.status === 'DRAFT' ? 'แก้ไข' : 'แก้ไขชื่อ'}
            </Button>
            {t.status === 'DRAFT' && (
              <>
                <Button size="sm" variant="dark" icon={<Play />} disabled={Boolean(activateBlock)} onClick={() => onAction('activate')}>
                  เปิดใช้เป็นวาระปัจจุบัน
                </Button>
                <Button size="sm" variant="danger" icon={<Trash2 />} onClick={() => onAction('delete')}>
                  ลบร่าง
                </Button>
              </>
            )}
            {t.status === 'CURRENT' && (
              <Button size="sm" variant="danger" icon={<Square />} onClick={() => onAction('close')}>
                ปิดวาระ
              </Button>
            )}
          </div>
          {activateBlock && <p className="text-[14px] text-ink-3">{activateBlock}</p>}
        </div>
      )}
    </article>
  );
}

function TermFormSheet({
  term,
  terms,
  onClose,
  onSaved,
  onReload,
}: {
  term?: TermRow;
  terms: TermRow[];
  onClose: () => void;
  onSaved: () => void;
  onReload?: () => void;
}) {
  const toast = useToast();
  const datesEditable = !term || term.status === 'DRAFT';
  const [code, setCode] = useState('');
  const [nameTh, setNameTh] = useState(term?.nameTh ?? '');
  const [nameEn, setNameEn] = useState(term?.nameEn ?? '');
  const [startsOn, setStartsOn] = useState(term?.startsOn ?? '');
  const [last, setLast] = useState(term ? lastDay(term.endsOn) : '');
  const others = terms.filter((t) => t.id !== term?.id);

  const submit = async () => {
    if (term) {
      const body: Record<string, unknown> = { version: term.version, nameTh, nameEn };
      if (datesEditable) {
        body.startsOn = startsOn;
        body.endsOn = endFromLastDay(last);
      }
      await patch(`/organization/terms/${term.id}`, body);
      toast('บันทึกวาระแล้ว');
    } else {
      await post('/organization/terms', { code: code.trim(), nameTh, nameEn, startsOn, endsOn: endFromLastDay(last) });
      toast('สร้างวาระ (ร่าง) แล้ว');
    }
    onSaved();
  };

  return (
    <FormSheet
      open
      onClose={onClose}
      title={term ? `แก้ไข${term.nameTh}` : 'สร้างวาระใหม่'}
      submitLabel={term ? 'บันทึก' : 'สร้างวาระ'}
      onSubmit={submit}
      onReload={onReload}
      fieldMap={{ endsOn: 'last' }}
    >
      {(fe) => (
        <>
          {term ? (
            <p className="text-[15px] text-ink-3">
              รหัสวาระ <span className="docno font-semibold text-ink">{term.code}</span>
              {!datesEditable && ' · วาระที่เปิดใช้หรือปิดแล้วแก้ได้เฉพาะชื่อ ช่วงวันที่ล็อกไว้เพื่อรักษาประวัติ'}
            </p>
          ) : (
            <TextField
              label="รหัสวาระ"
              required
              value={code}
              maxLength={30}
              onChange={(e) => setCode(e.target.value)}
              hint="A–Z, 0–9, _ หรือ - 2–30 ตัว เช่น TERM-2570 · เปลี่ยนภายหลังไม่ได้"
              error={fe.code}
            />
          )}
          <TextField label="ชื่อวาระ (ไทย)" required value={nameTh} maxLength={200} onChange={(e) => setNameTh(e.target.value)} error={fe.nameTh} />
          <TextField label="ชื่อวาระ (อังกฤษ)" required value={nameEn} maxLength={200} onChange={(e) => setNameEn(e.target.value)} error={fe.nameEn} />
          {datesEditable ? (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="วันเริ่มวาระ" type="date" required value={startsOn} onChange={(e) => setStartsOn(e.target.value)} error={fe.startsOn} />
                <TextField
                  label="วันสุดท้ายของวาระ"
                  type="date"
                  required
                  min={startsOn || undefined}
                  value={last}
                  onChange={(e) => setLast(e.target.value)}
                  hint="นับรวมวันนี้ด้วย"
                  error={fe.last}
                />
              </div>
              <RangeHint startsOn={startsOn} last={last} />
              {others.length > 0 && (
                <div className="rounded-[14px] bg-ground px-4 py-3">
                  <p className="text-[14px] font-semibold text-ink-2">ช่วงที่มีวาระอื่นอยู่แล้ว (ห้ามทับ)</p>
                  <ul className="mt-1 text-[14px] text-ink-2">
                    {others.map((t) => (
                      <li key={t.id} className="num">
                        {t.nameTh}: {thaiRange(t.startsOn, t.endsOn)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <p className="num text-[15px] text-ink-2">ช่วงวาระ: {thaiRange(term!.startsOn, term!.endsOn)}</p>
          )}
        </>
      )}
    </FormSheet>
  );
}

function ActivateSheet({ term, onClose, onDone, onReload }: { term: TermRow; onClose: () => void; onDone: () => void; onReload: () => void }) {
  const toast = useToast();
  return (
    <ConfirmSheet
      open
      onClose={onClose}
      title={`เปิดใช้${term.nameTh}`}
      confirmLabel="เปิดใช้เป็นวาระปัจจุบัน"
      onReload={onReload}
      onConfirm={async () => {
        await post(`/organization/terms/${term.id}/activate`, { version: term.version });
        toast(`${term.nameTh} เป็นวาระปัจจุบันแล้ว`);
        onDone();
      }}
    >
      <p>
        วาระนี้จะเป็น<strong className="text-ink">วาระปัจจุบัน</strong> (<span className="num">{thaiRange(term.startsOn, term.endsOn)}</span>)
      </p>
      <ul className="list-disc pl-5">
        <li>การแต่งตั้งที่บันทึกไว้แบบ “รออนุมัติ” ยังไม่มีผลจนกว่าจะอนุมัติทีละรายการ</li>
        <li>สิทธิ์ใช้งานจากวาระก่อนไม่ถูกคัดลอกมาอัตโนมัติ ต้องแต่งตั้งหรือมอบสิทธิ์ใหม่</li>
      </ul>
    </ConfirmSheet>
  );
}

function DeleteSheet({ term, onClose, onDone, onReload }: { term: TermRow; onClose: () => void; onDone: () => void; onReload: () => void }) {
  const toast = useToast();
  return (
    <ConfirmSheet
      open
      onClose={onClose}
      title={`ลบร่าง${term.nameTh}`}
      confirmLabel="ลบร่างวาระ"
      danger
      onReload={onReload}
      onConfirm={async () => {
        await del(`/organization/terms/${term.id}`);
        toast('ลบร่างวาระแล้ว');
        onDone();
      }}
    >
      <p>
        ลบวาระ <span className="docno font-semibold text-ink">{term.code}</span> (<span className="num">{thaiRange(term.startsOn, term.endsOn)}</span>) ออกจากระบบ
      </p>
      <p>ลบได้เฉพาะร่างที่ยังไม่มีการแต่งตั้งหรือสิทธิ์ใดผูกอยู่ ถ้ามีประวัติแล้วระบบจะไม่ยอมลบ</p>
    </ConfirmSheet>
  );
}

function CloseSheet({ term, today, onClose, onDone }: { term: TermRow; today: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { can } = useP1();
  const appts = useV1<AppointmentsResponse>(can('appointments.read') ? `/appointments?termId=${term.id}` : null);
  const planned = appts.data?.appointments.filter((a) => a.status === 'PLANNED').length;
  const active = appts.data?.appointments.filter((a) => a.status === 'ACTIVE').length;
  // close_term ends the term (and its active seats) after today, never before its first day.
  const capped = term.endsOn < addDays(today, 1) ? term.endsOn : addDays(today, 1);
  const endExcl = capped > term.startsOn ? capped : addDays(term.startsOn, 1);
  const n = (v: number | undefined) => (v === undefined ? '' : `${fmt(v)} `);

  return (
    <ReasonSheet
      open
      onClose={onClose}
      title={`ปิด${term.nameTh}`}
      confirmLabel="ปิดวาระ"
      danger
      description={
        <div className="flex flex-col gap-3">
          <p>เมื่อปิดวาระแล้วจะเปิดกลับไม่ได้ สิ่งที่จะเกิดขึ้นทันที:</p>
          <ul className="list-disc pl-5">
            <li>
              วาระสิ้นสุด โดยวันสุดท้ายคือ <strong className="num text-ink">{thaiDate(lastDay(endExcl))}</strong>
            </li>
            <li>
              ตำแหน่งที่มีผลอยู่ {n(active)}รายการ จะเปลี่ยนเป็น “สิ้นสุดแล้ว” ณ วันเดียวกัน
            </li>
            <li>
              การแต่งตั้งที่ยังรออนุมัติ {n(planned)}รายการ จะถูกยกเลิก
            </li>
            <li>สิทธิ์ใช้งานทั้งหมดที่ผูกกับวาระนี้จะถูกเพิกถอน</li>
            <li>สมาชิก ตำแหน่ง และประวัติการแต่งตั้งไม่ถูกลบ ยังดูย้อนหลังได้</li>
          </ul>
          {appts.error && <p className="text-[14px] text-ink-3">นับจำนวนรายการล่วงหน้าไม่ได้ ({appts.error}) แต่ยังปิดวาระได้ตามปกติ</p>}
        </div>
      }
      onConfirm={async (reason) => {
        const r = await post<CloseTermResult>(`/organization/terms/${term.id}/close`, { version: term.version, reason });
        toast(
          `ปิดวาระแล้ว · สิ้นสุดตำแหน่ง ${fmt(r.appointmentsClosed)} · ยกเลิก ${fmt(r.appointmentsCancelled)} · เพิกถอนสิทธิ์ ${fmt(r.grantsRevoked)} รายการ`
        );
        onDone();
      }}
    />
  );
}
