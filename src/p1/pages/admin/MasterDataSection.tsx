import { Building2, CalendarRange, ChevronRight, Info, Pencil, Plus, Sparkles, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from '../../../lib/router';
import { DEGREE_LEVELS, LABEL, type DegreeLevel, type Permission } from '../../../shared/p1';
import { Button, Checkbox, IconButton, Picto, SelectField, Tag, TextField } from '../../../ui/primitives';
import { SheetForm, useToast } from '../../../ui/Sheet';
import { fieldErrorsOf, patch, post } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { Loadable } from '../../ui';
import type { Academics, Faculty, Major } from '../directory/types';
import { StableSheet } from './common';

const CATALOGS: { to: string; label: string; body: string; perm: Permission; icon: ReactNode }[] = [
  { to: '/organization/departments', label: 'ฝ่าย', body: 'ชื่อและคำอธิบายของฝ่ายทั้งหมด', perm: 'departments.manage', icon: <Building2 /> },
  { to: '/organization/positions', label: 'ตำแหน่ง', body: 'ตำแหน่งในคณะทำงาน ระดับ และจำนวนที่รับได้', perm: 'positions.manage', icon: <Users /> },
  { to: '/organization/terms', label: 'วาระ', body: 'วาระการดำรงตำแหน่ง เปิดและปิดวาระ', perm: 'terms.manage', icon: <CalendarRange /> },
  { to: '/skills', label: 'ทักษะ', body: 'หมวดและรายการทักษะที่สมาชิกเลือกได้', perm: 'skills.catalog.manage', icon: <Sparkles /> },
];

type Editing = { kind: 'faculty'; item: Faculty | null } | { kind: 'major'; item: Major | null; facultyId: string } | null;

export function MasterDataSection() {
  const { can } = useP1();
  const toast = useToast();
  const res = useV1<Academics>('/academics?all=1');
  const [editing, setEditing] = useState<Editing>(null);
  const [showInactive, setShowInactive] = useState(false);
  const manage = Boolean(res.data?.canManage);
  const catalogs = CATALOGS.filter((c) => can(c.perm));

  const faculties = (res.data?.faculties ?? []).filter((f) => showInactive || f.isActive);
  const majorsOf = (id: string) => (res.data?.majors ?? []).filter((m) => m.facultyId === id && (showInactive || m.isActive));
  const hasInactive = Boolean(res.data && (res.data.faculties.some((f) => !f.isActive) || res.data.majors.some((m) => !m.isActive)));
  const done = (msg: string) => {
    setEditing(null);
    toast(msg);
    void res.reload();
  };

  return (
    <div className="flex flex-col gap-6">
      {catalogs.length > 0 && (
        <section aria-labelledby="catalogs-title">
          <h2 id="catalogs-title" className="mb-3 px-1 text-[19px] font-bold">
            ข้อมูลหลักอื่น
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {catalogs.map((c) => (
              <li key={c.to}>
                <Link to={c.to} className="card flex h-full items-center gap-3.5 px-4 py-4 hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]">
                  <Picto>{c.icon}</Picto>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16.5px] font-semibold">{c.label}</span>
                    <span className="block text-[14px] text-ink-3">{c.body}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="academics-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <h2 id="academics-title" className="text-[19px] font-bold">
              คณะและสาขา
            </h2>
            <p className="text-[15px] text-ink-3">ใช้ในโปรไฟล์ การค้นหา และไฟล์นำเข้า (อ้างอิงด้วยรหัส)</p>
          </div>
          {manage && (
            <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ kind: 'faculty', item: null })} className="w-full sm:w-auto">
              เพิ่มคณะ
            </Button>
          )}
        </div>
        <p className="flex items-start gap-2 rounded-[14px] bg-paper px-4 py-3 text-[14.5px] text-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-rule)]">
          <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span>
            รายชื่อคณะและสาขาต้องมาจากแหล่งที่ชมรมหรือมหาวิทยาลัยอนุมัติแล้วเท่านั้น อย่าพิมพ์ขึ้นเองจากความจำ รายการที่มีคำว่า “ตัวอย่าง”
            เป็นข้อมูลทดสอบ รหัสเปลี่ยนไม่ได้หลังสร้าง และควรปิดใช้งานแทนการลบ เพื่อไม่ให้ประวัติของสมาชิกเสียไป
          </span>
        </p>

        <Loadable
          loading={res.loading && !res.data}
          error={res.error}
          status={res.status}
          onRetry={() => void res.reload()}
          empty={{
            when: Boolean(res.data) && faculties.length === 0,
            title: 'ยังไม่มีคณะ',
            body: manage ? 'เพิ่มคณะจากรายการที่ได้รับอนุมัติ แล้วจึงเพิ่มสาขาในแต่ละคณะ' : undefined,
          }}
        >
          {manage && hasInactive && (
            <div className="px-1">
              <Checkbox label="แสดงรายการที่ปิดใช้งานแล้ว" checked={showInactive} onChange={setShowInactive} />
            </div>
          )}
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {faculties.map((f) => {
              const majors = majorsOf(f.id);
              return (
                <li key={f.id} className="card px-4 py-4 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[17px] font-bold break-words">{f.nameTh}</h3>
                      <p className="text-[14px] text-ink-3">
                        {f.nameEn} · <span className="num">{f.code}</span>
                      </p>
                      {!f.isActive && <Tag className="mt-1">ปิดใช้งาน</Tag>}
                    </div>
                    {manage && (
                      <div className="flex shrink-0 gap-1">
                        <IconButton label={`เพิ่มสาขาใน ${f.nameTh}`} onClick={() => setEditing({ kind: 'major', item: null, facultyId: f.id })}>
                          <Plus />
                        </IconButton>
                        <IconButton label={`แก้ไข ${f.nameTh}`} onClick={() => setEditing({ kind: 'faculty', item: f })}>
                          <Pencil />
                        </IconButton>
                      </div>
                    )}
                  </div>
                  {majors.length === 0 ? (
                    <p className="mt-2 text-[15px] text-ink-3">ยังไม่มีสาขา</p>
                  ) : (
                    <ul className="mt-2 flex flex-col">
                      {majors.map((m) => (
                        <li key={m.id} className="list-row flex min-h-[52px] items-center gap-2 last:border-b-0">
                          <span className="min-w-0 flex-1 py-2">
                            <span className="block font-semibold break-words">{m.nameTh}</span>
                            <span className="block text-[14px] text-ink-3">
                              {m.nameEn} · <span className="num">{m.code}</span>
                              {m.degreeLevel && ` · ${LABEL.degree[m.degreeLevel]}`}
                              {!m.isActive && ' · ปิดใช้งาน'}
                            </span>
                          </span>
                          {manage && (
                            <IconButton label={`แก้ไข ${m.nameTh}`} onClick={() => setEditing({ kind: 'major', item: m, facultyId: f.id })}>
                              <Pencil />
                            </IconButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </Loadable>
      </section>

      <StableSheet
        open={editing?.kind === 'faculty'}
        onClose={() => setEditing(null)}
        title={editing?.kind === 'faculty' && editing.item ? 'แก้ไขคณะ' : 'เพิ่มคณะ'}
      >
        {editing?.kind === 'faculty' && (
          <FacultyForm item={editing.item} onCancel={() => setEditing(null)} onDone={() => done(editing.item ? 'บันทึกคณะแล้ว' : 'เพิ่มคณะแล้ว')} />
        )}
      </StableSheet>
      <StableSheet
        open={editing?.kind === 'major'}
        onClose={() => setEditing(null)}
        title={editing?.kind === 'major' && editing.item ? 'แก้ไขสาขา' : 'เพิ่มสาขา'}
      >
        {editing?.kind === 'major' && res.data && (
          <MajorForm
            item={editing.item}
            facultyId={editing.facultyId}
            faculties={res.data.faculties}
            onCancel={() => setEditing(null)}
            onDone={() => done(editing.item ? 'บันทึกสาขาแล้ว' : 'เพิ่มสาขาแล้ว')}
          />
        )}
      </StableSheet>
    </div>
  );
}

function CodeField({
  existing,
  value,
  onChange,
  error,
  label,
  max,
  example,
}: {
  existing?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  label: string;
  max: number;
  example: string;
}) {
  if (existing) {
    return (
      <p className="text-[15px] text-ink-3">
        {label} <span className="num font-semibold text-ink">{existing}</span> — เปลี่ยนไม่ได้หลังสร้าง
      </p>
    );
  }
  return (
    <TextField
      label={label}
      required
      value={value}
      maxLength={max}
      autoCapitalize="characters"
      onChange={(e) => onChange(e.target.value.toUpperCase())}
      hint={`A–Z, 0–9 และ _ เช่น ${example} — ใช้ในไฟล์นำเข้า และเปลี่ยนไม่ได้หลังสร้าง`}
      error={error}
    />
  );
}

function FacultyForm({ item, onCancel, onDone }: { item: Faculty | null; onCancel: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    code: item?.code ?? '',
    nameTh: item?.nameTh ?? '',
    nameEn: item?.nameEn ?? '',
    sortOrder: String(item?.sortOrder ?? 0),
    isActive: item?.isActive ?? true,
  });
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));
  return (
    <SheetForm
      onCancel={onCancel}
      submitLabel={item ? 'บันทึก' : 'เพิ่มคณะ'}
      onSubmit={async () => {
        setFe({});
        const body = { nameTh: f.nameTh, nameEn: f.nameEn, sortOrder: Number(f.sortOrder) || 0, isActive: f.isActive };
        try {
          if (item) await patch(`/faculties/${item.id}`, body);
          else await post('/faculties', { ...body, code: f.code.trim() });
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
        onDone();
      }}
    >
      <CodeField existing={item?.code} label="รหัสคณะ" max={20} example="ENG" value={f.code} onChange={(code) => set({ code })} error={fe.code} />
      <TextField label="ชื่อภาษาไทย" required maxLength={200} value={f.nameTh} onChange={(e) => set({ nameTh: e.target.value })} error={fe.nameTh} />
      <TextField label="ชื่อภาษาอังกฤษ" required maxLength={200} value={f.nameEn} onChange={(e) => set({ nameEn: e.target.value })} error={fe.nameEn} />
      <TextField
        label="ลำดับการแสดง"
        type="number"
        inputMode="numeric"
        min={0}
        max={10000}
        value={f.sortOrder}
        onChange={(e) => set({ sortOrder: e.target.value })}
        error={fe.sortOrder}
      />
      {item && (
        <div>
          <Checkbox label="เปิดใช้งาน" checked={f.isActive} onChange={(v) => set({ isActive: v })} />
          <p className="text-[14px] text-ink-3">ปิดใช้งานแทนการลบ สมาชิกที่เลือกคณะนี้ไว้แล้วยังแสดงได้ แต่เลือกใหม่หรือนำเข้าไม่ได้</p>
        </div>
      )}
    </SheetForm>
  );
}

function MajorForm({
  item,
  facultyId,
  faculties,
  onCancel,
  onDone,
}: {
  item: Major | null;
  facultyId: string;
  faculties: Faculty[];
  onCancel: () => void;
  onDone: () => void;
}) {
  const [f, setF] = useState({
    code: item?.code ?? '',
    facultyId: item?.facultyId ?? facultyId,
    nameTh: item?.nameTh ?? '',
    nameEn: item?.nameEn ?? '',
    degreeLevel: (item?.degreeLevel ?? '') as DegreeLevel | '',
    sortOrder: String(item?.sortOrder ?? 0),
    isActive: item?.isActive ?? true,
  });
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));
  const faculty = faculties.find((x) => x.id === f.facultyId);
  return (
    <SheetForm
      onCancel={onCancel}
      submitLabel={item ? 'บันทึก' : 'เพิ่มสาขา'}
      onSubmit={async () => {
        setFe({});
        const body = {
          nameTh: f.nameTh,
          nameEn: f.nameEn,
          degreeLevel: f.degreeLevel || null,
          sortOrder: Number(f.sortOrder) || 0,
          isActive: f.isActive,
        };
        try {
          if (item) await patch(`/majors/${item.id}`, body);
          else await post('/majors', { ...body, code: f.code.trim(), facultyId: f.facultyId });
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
        onDone();
      }}
    >
      {item ? (
        <p className="text-[15px] text-ink-3">
          คณะ <span className="font-semibold text-ink">{faculty?.nameTh ?? '—'}</span> — ย้ายคณะไม่ได้หลังสร้าง
        </p>
      ) : (
        <SelectField
          label="คณะ"
          required
          value={f.facultyId}
          onChange={(e) => set({ facultyId: e.target.value })}
          options={faculties.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.nameTh }))}
          error={fe.facultyId}
        />
      )}
      <CodeField existing={item?.code} label="รหัสสาขา" max={30} example="CPE" value={f.code} onChange={(code) => set({ code })} error={fe.code} />
      <TextField label="ชื่อภาษาไทย" required maxLength={200} value={f.nameTh} onChange={(e) => set({ nameTh: e.target.value })} error={fe.nameTh} />
      <TextField label="ชื่อภาษาอังกฤษ" required maxLength={200} value={f.nameEn} onChange={(e) => set({ nameEn: e.target.value })} error={fe.nameEn} />
      <SelectField
        label="ระดับการศึกษา"
        value={f.degreeLevel}
        onChange={(e) => set({ degreeLevel: e.target.value as DegreeLevel | '' })}
        placeholder="ไม่ระบุ"
        options={DEGREE_LEVELS.map((d) => ({ value: d, label: LABEL.degree[d] }))}
        error={fe.degreeLevel}
      />
      <TextField
        label="ลำดับการแสดง"
        type="number"
        inputMode="numeric"
        min={0}
        max={10000}
        value={f.sortOrder}
        onChange={(e) => set({ sortOrder: e.target.value })}
        error={fe.sortOrder}
      />
      {item && (
        <div>
          <Checkbox label="เปิดใช้งาน" checked={f.isActive} onChange={(v) => set({ isActive: v })} />
          <p className="text-[14px] text-ink-3">ปิดใช้งานแทนการลบ สมาชิกที่เลือกสาขานี้ไว้แล้วยังแสดงได้ แต่เลือกใหม่หรือนำเข้าไม่ได้</p>
        </div>
      )}
    </SheetForm>
  );
}
