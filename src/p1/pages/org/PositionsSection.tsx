import { Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LABEL, TIERS, type Tier } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, Checkbox, SelectField, Tag, TextArea, TextField } from '../../../ui/primitives';
import { patch, post } from '../../api';
import { useQueryState, useV1 } from '../../hooks';
import { Loadable } from '../../ui';
import { fmt, FormSheet } from './orgShared';
import type { DepartmentsResponse, Position, PositionsResponse } from './orgTypes';

const NO_DEPT_TIERS: Tier[] = ['ADVISOR', 'EXECUTIVE'];

export function PositionsSection() {
  const res = useV1<PositionsResponse>('/organization/positions');
  const [tier, setTier] = useQueryState('tier', '');
  const [dept, setDept] = useQueryState('dept', '');
  const [editing, setEditing] = useState<Position | 'new' | null>(null);
  const data = res.data;

  const departments = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of data?.positions ?? []) if (p.departmentCode && p.departmentTh) m.set(p.departmentCode, p.departmentTh);
    return [...m.entries()].map(([code, nameTh]) => ({ code, nameTh }));
  }, [data]);

  const filtered = (data?.positions ?? []).filter((p) => (!tier || p.tier === tier) && (!dept || p.departmentCode === dept));
  const groups = TIERS.map((t) => {
    const rows = filtered.filter((p) => p.tier === t);
    const byDept: { key: string; label: string | null; rows: Position[] }[] = [];
    for (const p of rows) {
      const key = p.departmentCode ?? '';
      const g = byDept.find((x) => x.key === key);
      if (g) g.rows.push(p);
      else byDept.push({ key, label: p.departmentTh, rows: [p] });
    }
    return { tier: t, count: rows.length, byDept };
  }).filter((g) => g.count > 0);

  return (
    <Loadable loading={res.loading && !data} error={res.error} status={res.status} onRetry={() => void res.reload()}>
      {data && (
        <div className="flex flex-col gap-5">
          <div className="card grid gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
            <SelectField
              label="ระดับ"
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              placeholder="ทุกระดับ"
              options={TIERS.map((t) => ({ value: t, label: LABEL.tier[t] }))}
            />
            <SelectField
              label="ฝ่าย"
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              placeholder="ทุกฝ่าย"
              options={departments.map((d) => ({ value: d.code, label: d.nameTh }))}
            />
            {data.canManage && (
              <Button icon={<Plus />} onClick={() => setEditing('new')} className="lg:mb-[26px]">
                เพิ่มตำแหน่ง
              </Button>
            )}
          </div>

          <p className="px-1 text-[15px] text-ink-3" aria-live="polite">
            แสดง <span className="num font-semibold text-ink">{fmt(filtered.length)}</span> จาก{' '}
            <span className="num">{fmt(data.positions.length)}</span> ตำแหน่ง · ตำแหน่งในชมรมไม่ใช่สิทธิ์ในระบบ
          </p>

          {groups.length === 0 ? (
            <div className="card px-5 py-8 text-center">
              <p className="text-[17px] font-semibold">ไม่มีตำแหน่งที่ตรงกับตัวกรอง</p>
              <Button
                className="mt-4"
                onClick={() => {
                  setTier('');
                  setDept('');
                }}
              >
                ล้างตัวกรอง
              </Button>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.tier} aria-labelledby={`tier-${g.tier}`} className="card px-5 py-5">
                <h2 id={`tier-${g.tier}`} className="mb-1 text-[18px] font-bold">
                  {LABEL.tier[g.tier]} <span className="num text-[15px] font-medium text-ink-3">({fmt(g.count)})</span>
                </h2>
                {NO_DEPT_TIERS.includes(g.tier) && <p className="mb-2 text-[14px] text-ink-3">กลุ่มตำแหน่งที่ไม่สังกัดฝ่าย</p>}
                {g.byDept.map((d) => (
                  <div key={d.key} className="mt-3">
                    {d.label && <h3 className="mb-1 text-[15px] font-semibold text-ink-2">{d.label}</h3>}
                    <ul>
                      {d.rows.map((p) => (
                        <li key={p.id} className="list-row flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                          <div className="min-w-0 flex-1 basis-[220px]">
                            <p className="text-[16px] font-semibold break-words">{p.nameTh}</p>
                            <p className="text-[14px] break-words text-ink-3">
                              {p.nameEn} · <span className="docno">{p.code}</span>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14.5px] text-ink-2">
                              {p.maxConcurrentHolders === null ? 'ไม่จำกัดจำนวน' : `สูงสุด ${fmt(p.maxConcurrentHolders)} คนพร้อมกัน`}
                            </span>
                            {!p.isActive && <Tag>ปิดใช้งาน</Tag>}
                            {data.canManage && (
                              <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => setEditing(p)} aria-label={`แก้ไข${p.nameTh}`}>
                                แก้ไข
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))
          )}
        </div>
      )}
      {editing && (
        <PositionSheet
          position={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void res.reload();
          }}
        />
      )}
    </Loadable>
  );
}

function PositionSheet({ position, onClose, onSaved }: { position: Position | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const depts = useV1<DepartmentsResponse>('/organization/departments');
  const [code, setCode] = useState('');
  const [tier, setTier] = useState<Tier | ''>(position?.tier ?? '');
  const [departmentId, setDepartmentId] = useState(position?.departmentId ?? '');
  const [nameTh, setNameTh] = useState(position?.nameTh ?? '');
  const [nameEn, setNameEn] = useState(position?.nameEn ?? '');
  const [descriptionTh, setDescriptionTh] = useState(position?.descriptionTh ?? '');
  const [descriptionEn, setDescriptionEn] = useState(position?.descriptionEn ?? '');
  const [max, setMax] = useState(position?.maxConcurrentHolders ? String(position.maxConcurrentHolders) : '');
  const [sortOrder, setSortOrder] = useState(String(position?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(position?.isActive ?? true);
  const noDept = tier !== '' && NO_DEPT_TIERS.includes(tier);

  const submit = async () => {
    const body: Record<string, unknown> = {
      nameTh,
      nameEn,
      descriptionTh: descriptionTh || null,
      descriptionEn: descriptionEn || null,
      maxConcurrentHolders: max === '' ? null : Number(max),
      sortOrder: sortOrder === '' ? null : Number(sortOrder),
      isActive,
    };
    const dep = noDept ? null : departmentId || null;
    if (position) {
      // Only send tier/department when they change: positions with history keep both.
      if (tier && tier !== position.tier) body.tier = tier;
      if (dep !== position.departmentId) body.departmentId = dep;
      await patch(`/organization/positions/${position.id}`, body);
    } else {
      await post('/organization/positions', { ...body, code: code.trim().toUpperCase(), tier: tier || undefined, departmentId: dep });
    }
    toast(position ? 'บันทึกตำแหน่งแล้ว' : 'เพิ่มตำแหน่งแล้ว');
    onSaved();
  };

  return (
    <FormSheet open onClose={onClose} title={position ? `แก้ไขตำแหน่ง` : 'เพิ่มตำแหน่ง'} onSubmit={submit} wide>
      {(fe) => (
        <>
          {position ? (
            <p className="text-[15px] text-ink-3">
              รหัสตำแหน่ง <span className="docno font-semibold text-ink">{position.code}</span> เปลี่ยนไม่ได้หลังสร้าง
            </p>
          ) : (
            <TextField
              label="รหัสตำแหน่ง"
              required
              value={code}
              maxLength={30}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              hint="A–Z และ _ 3–30 ตัว เช่น TEC_SENIOR · เปลี่ยนภายหลังไม่ได้"
              error={fe.code}
            />
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label="ระดับ"
              required
              value={tier}
              onChange={(e) => {
                const t = e.target.value as Tier | '';
                setTier(t);
                if (t && NO_DEPT_TIERS.includes(t)) setDepartmentId('');
              }}
              placeholder="เลือกระดับ"
              options={TIERS.map((t) => ({ value: t, label: LABEL.tier[t] }))}
              error={fe.tier}
            />
            <SelectField
              label="ฝ่าย"
              required={!noDept}
              disabled={noDept}
              value={noDept ? '' : departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              placeholder={noDept ? 'ไม่สังกัดฝ่าย' : depts.loading ? 'กำลังโหลดรายชื่อฝ่าย' : 'เลือกฝ่าย'}
              options={(depts.data?.departments ?? []).map((d) => ({ value: d.id, label: d.isActive ? d.nameTh : `${d.nameTh} (ปิดใช้งาน)` }))}
              error={fe.departmentId ?? (depts.error ? depts.error : undefined)}
            />
          </div>
          <p className="-mt-2 rounded-[14px] bg-ground px-4 py-3 text-[14.5px] text-ink-2">
            ที่ปรึกษาและคณะกรรมการบริหารเป็นกลุ่มตำแหน่ง ไม่สังกัดฝ่าย ส่วนหัวหน้า รองหัวหน้า สมาชิกอาวุโส และสมาชิก ต้องเลือกฝ่าย
            {position && ' · ตำแหน่งที่เคยมีการแต่งตั้งแล้วจะเปลี่ยนระดับหรือฝ่ายไม่ได้ ให้สร้างตำแหน่งใหม่แทนเพื่อเก็บประวัติ'}
          </p>
          <TextField label="ชื่อตำแหน่ง (ไทย)" required value={nameTh} maxLength={200} onChange={(e) => setNameTh(e.target.value)} error={fe.nameTh} />
          <TextField label="ชื่อตำแหน่ง (อังกฤษ)" required value={nameEn} maxLength={200} onChange={(e) => setNameEn(e.target.value)} error={fe.nameEn} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="จำนวนผู้ดำรงตำแหน่งพร้อมกันสูงสุด"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={max}
              onChange={(e) => setMax(e.target.value)}
              hint="เว้นว่าง = ไม่จำกัด · ประธานและหัวหน้าฝ่ายใช้ 1"
              error={fe.maxConcurrentHolders}
            />
            <TextField
              label="ลำดับการแสดงผล"
              type="number"
              inputMode="numeric"
              min={0}
              max={10000}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              hint="เลขน้อยแสดงก่อน"
              error={fe.sortOrder}
            />
          </div>
          <TextArea label="คำอธิบาย (ไทย)" rows={3} maxLength={2000} value={descriptionTh} onChange={(e) => setDescriptionTh(e.target.value)} error={fe.descriptionTh} />
          <TextArea label="คำอธิบาย (อังกฤษ)" rows={3} maxLength={2000} value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} error={fe.descriptionEn} />
          <div>
            <Checkbox label="เปิดใช้งานตำแหน่งนี้" checked={isActive} onChange={setIsActive} />
            <p className="text-[14px] text-ink-3">ตำแหน่งที่ปิดใช้งานแต่งตั้งเพิ่มไม่ได้ แต่การแต่งตั้งเดิมและประวัติยังอยู่</p>
          </div>
        </>
      )}
    </FormSheet>
  );
}
