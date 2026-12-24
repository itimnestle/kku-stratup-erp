import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from '../../../lib/router';
import { useToast } from '../../../ui/Sheet';
import { Button, Checkbox, Tag, TextArea, TextField } from '../../../ui/primitives';
import { patch, post } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { Loadable, MemberAvatar, thaiDate } from '../../ui';
import { displayName, fmt, FormSheet, memberHref } from './orgShared';
import type { ChartNode, Department, DepartmentsResponse } from './orgTypes';

export function DepartmentsSection() {
  const res = useV1<DepartmentsResponse>('/organization/departments');
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  const data = res.data;

  return (
    <Loadable
      loading={res.loading && !data}
      error={res.error}
      status={res.status}
      onRetry={() => void res.reload()}
      empty={{ when: Boolean(data && !data.departments.length), title: 'ยังไม่มีฝ่ายในระบบ' }}
    >
      {data && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="text-[15px] text-ink-3">
              {data.chart.term
                ? `จำนวนคนนับจากการแต่งตั้งใน${data.chart.term.nameTh} ณ ${thaiDate(data.chart.asOf)} (คนที่มีหลายตำแหน่งในฝ่ายเดียวกันนับครั้งเดียว)`
                : 'ยังไม่มีวาระปัจจุบัน จึงยังไม่มีจำนวนคนในแต่ละฝ่าย'}
            </p>
            {data.canManage && (
              <Button icon={<Plus />} onClick={() => setEditing('new')}>
                เพิ่มฝ่าย
              </Button>
            )}
          </div>
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.departments.map((d) => (
              <li key={d.id}>
                <DepartmentCard
                  d={d}
                  nodes={data.chart.nodes.filter((n) => n.departmentCode === d.code)}
                  vacantHead={data.chart.vacancies.some((v) => v.departmentCode === d.code && v.tier === 'HEAD')}
                  onEdit={data.canManage ? () => setEditing(d) : undefined}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {editing && (
        <DepartmentSheet
          department={editing === 'new' ? null : editing}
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

function DepartmentCard({ d, nodes, vacantHead, onEdit }: { d: Department; nodes: ChartNode[]; vacantHead: boolean; onEdit?: () => void }) {
  const { can } = useP1();
  const people = new Set(nodes.map((n) => n.memberId)).size;
  const primary = new Set(nodes.filter((n) => n.isPrimary).map((n) => n.memberId)).size;
  const heads = nodes.filter((n) => n.tier === 'HEAD');
  const deputies = nodes.filter((n) => n.tier === 'DEPUTY_HEAD');
  return (
    <article className="card flex h-full flex-col gap-4 px-5 py-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[18px] font-bold break-words">
            {d.nameTh} <span className="docno text-[13px] font-medium">{d.code}</span>
          </h2>
          <p className="text-[14.5px] break-words text-ink-3">{d.nameEn}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!d.isActive && <Tag>ปิดใช้งาน</Tag>}
          {onEdit && (
            <Button size="sm" variant="ghost" icon={<Pencil />} onClick={onEdit} aria-label={`แก้ไข${d.nameTh}`}>
              แก้ไข
            </Button>
          )}
        </div>
      </header>
      {d.descriptionTh ? (
        <p className="text-[15.5px] break-words whitespace-pre-line text-ink-2">{d.descriptionTh}</p>
      ) : (
        <p className="text-[15px] text-ink-3">ยังไม่มีคำอธิบายหน้าที่ของฝ่าย</p>
      )}
      <dl className="grid grid-cols-2 gap-3 rounded-[18px] bg-ground px-4 py-3">
        <div>
          <dt className="text-[14px] text-ink-3">คนในฝ่าย</dt>
          <dd className="num text-[20px] font-bold">
            {fmt(people)} <span className="text-[13px] font-medium text-ink-3">คน</span>
          </dd>
        </div>
        <div>
          <dt className="text-[14px] text-ink-3">ตำแหน่งหลักในฝ่ายนี้</dt>
          <dd className="num text-[20px] font-bold">
            {fmt(primary)} <span className="text-[13px] font-medium text-ink-3">คน</span>
          </dd>
        </div>
      </dl>
      <div className="flex flex-col gap-2">
        <p className="text-[14px] font-semibold text-ink-2">หัวหน้าฝ่าย</p>
        {heads.length ? (
          heads.map((h) => <Person key={h.appointmentId} n={h} href={memberHref(can, h.memberId)} />)
        ) : (
          <p className="text-[15px] text-ink-3">{vacantHead ? <Tag tone="brand">ว่าง</Tag> : '—'}</p>
        )}
        {deputies.length > 0 && (
          <>
            <p className="mt-1 text-[14px] font-semibold text-ink-2">รองหัวหน้าฝ่าย</p>
            {deputies.map((h) => (
              <Person key={h.appointmentId} n={h} href={memberHref(can, h.memberId)} />
            ))}
          </>
        )}
      </div>
      <div className="mt-auto">
        <Link to="/organization/chart" className="inline-flex min-h-11 items-center text-[15.5px] font-semibold text-brand-ink hover:underline">
          ดูทั้งฝ่ายในผังองค์กร
        </Link>
      </div>
    </article>
  );
}

function Person({ n, href }: { n: ChartNode; href: string }) {
  return (
    <div className="flex items-center gap-3">
      <MemberAvatar id={n.memberId} name={n.name} hasPhoto={n.hasPhoto} size="sm" />
      <div className="min-w-0">
        <Link to={href} className="text-[15.5px] font-semibold break-words hover:underline">
          {displayName(n.name, n.nickname)}
        </Link>
        {!n.isPrimary && <span className="ml-2 text-[13.5px] text-ink-3">(ตำแหน่งรอง)</span>}
      </div>
    </div>
  );
}

function DepartmentSheet({ department, onClose, onSaved }: { department: Department | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [nameTh, setNameTh] = useState(department?.nameTh ?? '');
  const [nameEn, setNameEn] = useState(department?.nameEn ?? '');
  const [descriptionTh, setDescriptionTh] = useState(department?.descriptionTh ?? '');
  const [descriptionEn, setDescriptionEn] = useState(department?.descriptionEn ?? '');
  const [sortOrder, setSortOrder] = useState(String(department?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(department?.isActive ?? true);

  const submit = async () => {
    const body = {
      nameTh,
      nameEn,
      descriptionTh: descriptionTh || null,
      descriptionEn: descriptionEn || null,
      sortOrder: sortOrder === '' ? null : Number(sortOrder),
      isActive,
    };
    if (department) await patch(`/organization/departments/${department.id}`, body);
    else await post('/organization/departments', { ...body, code: code.trim().toUpperCase() });
    toast(department ? 'บันทึกข้อมูลฝ่ายแล้ว' : 'เพิ่มฝ่ายแล้ว');
    onSaved();
  };

  return (
    <FormSheet open onClose={onClose} title={department ? `แก้ไข${department.nameTh}` : 'เพิ่มฝ่าย'} onSubmit={submit}>
      {(fe) => (
        <>
          {department ? (
            <p className="text-[15px] text-ink-3">
              รหัสฝ่าย <span className="docno font-semibold text-ink">{department.code}</span> เปลี่ยนไม่ได้ เพราะใช้อ้างอิงในตำแหน่งและประวัติ
            </p>
          ) : (
            <TextField
              label="รหัสฝ่าย"
              required
              value={code}
              maxLength={10}
              autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              hint="ตัวอักษรภาษาอังกฤษพิมพ์ใหญ่ 2–10 ตัว เช่น MKT · เปลี่ยนภายหลังไม่ได้"
              error={fe.code}
            />
          )}
          <TextField label="ชื่อฝ่าย (ไทย)" required value={nameTh} maxLength={200} onChange={(e) => setNameTh(e.target.value)} error={fe.nameTh} />
          <TextField label="ชื่อฝ่าย (อังกฤษ)" required value={nameEn} maxLength={200} onChange={(e) => setNameEn(e.target.value)} error={fe.nameEn} />
          <TextArea
            label="คำอธิบายหน้าที่ (ไทย)"
            rows={3}
            maxLength={2000}
            value={descriptionTh}
            onChange={(e) => setDescriptionTh(e.target.value)}
            error={fe.descriptionTh}
          />
          <TextArea
            label="คำอธิบายหน้าที่ (อังกฤษ)"
            rows={3}
            maxLength={2000}
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            error={fe.descriptionEn}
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
          <div>
            <Checkbox label="เปิดใช้งานฝ่ายนี้" checked={isActive} onChange={setIsActive} />
            <p className="text-[14px] text-ink-3">ฝ่ายที่ปิดใช้งานจะไม่แสดงในผังองค์กร แต่ตำแหน่งและประวัติการแต่งตั้งเดิมยังอยู่ครบ</p>
          </div>
        </>
      )}
    </FormSheet>
  );
}
