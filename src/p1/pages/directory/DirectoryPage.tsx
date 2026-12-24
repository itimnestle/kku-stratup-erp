import { Info, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LABEL } from '../../../shared/p1';
import { Button, SelectField, TabRow } from '../../../ui/primitives';
import { useDebounced, useQueryState, useV1, useV1Page } from '../../hooks';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import { Forbidden, Loadable, Pagination } from '../../ui';
import { MiniBadge } from './Badge';
import type { Academics, Department, DirectoryCard, SkillCatalog } from './types';

const PAGE_SIZE = 24;
const FILTER_KEYS = ['department', 'facultyId', 'majorId', 'year', 'category', 'skillId', 'minProficiency'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

export function DirectoryPage() {
  const { can } = useP1();
  if (!can('directory.read')) {
    return (
      <>
        <PageHeader title="สมุดรายชื่อ" />
        <PageBody>
          <Forbidden />
        </PageBody>
      </>
    );
  }
  return <Directory />;
}

function Directory() {
  const { can } = useP1();
  const [q, setQ] = useQueryState('q');
  const [group, setGroup] = useQueryState('group');
  const [page, setPage] = useQueryState('page', '1');
  const [department, setDepartment] = useQueryState('department');
  const [facultyId, setFacultyId] = useQueryState('facultyId');
  const [majorId, setMajorId] = useQueryState('majorId');
  const [year, setYear] = useQueryState('year');
  const [category, setCategory] = useQueryState('category');
  const [skillId, setSkillId] = useQueryState('skillId');
  const [minProficiency, setMinProficiency] = useQueryState('minProficiency');

  const values: Record<FilterKey, string> = { department, facultyId, majorId, year, category, skillId, minProficiency };
  const setters: Record<FilterKey, (v: string) => void> = {
    department: setDepartment,
    facultyId: setFacultyId,
    majorId: setMajorId,
    year: setYear,
    category: setCategory,
    skillId: setSkillId,
    minProficiency: setMinProficiency,
  };
  const activeCount = FILTER_KEYS.filter((k) => values[k]).length;
  const [open, setOpen] = useState(activeCount > 0);

  // Search box: local text, debounced into the URL.
  const [text, setText] = useState(q);
  const debounced = useDebounced(text.trim(), 350);
  useEffect(() => {
    if (debounced !== q) {
      setQ(debounced);
      setPage('1');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const academics = useV1<Academics>('/academics');
  const catalog = useV1<SkillCatalog>('/skills');
  const departments = useV1<{ departments: Department[] }>(can('organization.read') ? '/organization/departments' : null);

  const update = (key: FilterKey, v: string) => {
    setters[key](v);
    if (key === 'facultyId') setMajorId('');
    if (key === 'category' && v && skillId) {
      const s = catalog.data?.skills.find((x) => x.id === skillId);
      const cat = catalog.data?.categories.find((c) => c.id === s?.categoryId);
      if (cat && cat.code !== v) setSkillId('');
    }
    if ((key === 'skillId' || key === 'category') && !v && !(key === 'skillId' ? category : skillId)) setMinProficiency('');
    setPage('1');
  };
  const clearAll = () => {
    FILTER_KEYS.forEach((k) => setters[k](''));
    setText('');
    setQ('');
    setGroup('');
    setPage('1');
  };

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (group) p.set('group', group);
    FILTER_KEYS.forEach((k) => values[k] && p.set(k, values[k]));
    p.set('page', page || '1');
    p.set('pageSize', String(PAGE_SIZE));
    return `/directory?${p.toString()}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, group, page, department, facultyId, majorId, year, category, skillId, minProficiency]);
  const list = useV1Page<DirectoryCard>(path);

  const facultyOptions = (academics.data?.faculties ?? []).map((f) => ({ value: f.id, label: f.nameTh }));
  const majorOptions = (academics.data?.majors ?? [])
    .filter((m) => !facultyId || m.facultyId === facultyId)
    .map((m) => ({ value: m.id, label: m.nameTh }));
  const categoryOptions = (catalog.data?.categories ?? []).map((c) => ({ value: c.code, label: c.nameTh }));
  const selectedCategoryId = catalog.data?.categories.find((c) => c.code === category)?.id;
  const skillOptions = (catalog.data?.skills ?? [])
    .filter((s) => !selectedCategoryId || s.categoryId === selectedCategoryId)
    .map((s) => ({
      value: s.id,
      label: s.nameEn && s.nameEn !== s.nameTh ? `${s.nameTh} · ${s.nameEn}` : s.nameTh,
      group: catalog.data?.categories.find((c) => c.id === s.categoryId)?.nameTh ?? 'อื่น ๆ',
    }))
    .sort((a, b) => a.group.localeCompare(b.group, 'th'));
  const departmentOptions = (departments.data?.departments ?? []).filter((d) => d.isActive).map((d) => ({ value: d.code, label: d.nameTh }));
  const skillFilterOn = Boolean(skillId || category);

  const pageNo = Math.max(1, Number(page) || 1);
  const filtered = Boolean(q || group || activeCount);

  return (
    <>
      <PageHeader
        title="สมุดรายชื่อ"
      >
        <div className="flex flex-col gap-3">
          <div className="flex gap-2.5">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">ค้นหาสมาชิก</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
              <input
                type="search"
                className="input pl-11"
                placeholder="ชื่อ ชื่อเล่น หรือรหัสสมาชิก"
                value={text}
                maxLength={100}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <Button
              icon={<SlidersHorizontal />}
              aria-expanded={open}
              aria-controls="directory-filters"
              onClick={() => setOpen((v) => !v)}
              className="shrink-0"
            >
              <span className="hidden sm:inline">ตัวกรอง</span>
              {activeCount > 0 && <span className="num rounded-full bg-ink px-2 text-[13px] leading-6 text-white">{activeCount}</span>}
              <span className="sr-only sm:hidden">ตัวกรอง</span>
            </Button>
          </div>
          <TabRow
            value={group}
            onChange={(v) => {
              setGroup(v);
              setPage('1');
            }}
            tabs={[
              { value: '', label: 'ทั้งหมด' },
              { value: 'CORE', label: 'คณะทำงาน' },
              { value: 'ADVISOR', label: 'ที่ปรึกษา' },
              { value: 'ALUMNI', label: 'ศิษย์เก่า' },
            ]}
          />
          {open && (
            <section id="directory-filters" aria-label="ตัวกรอง" className="card px-4 py-4 sm:px-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {departments.data && (
                  <SelectField
                    label="ฝ่าย (วาระปัจจุบัน)"
                    value={department}
                    onChange={(e) => update('department', e.target.value)}
                    placeholder="ทุกฝ่าย"
                    options={departmentOptions}
                  />
                )}
                <SelectField
                  label="คณะ"
                  value={facultyId}
                  onChange={(e) => update('facultyId', e.target.value)}
                  placeholder="ทุกคณะ"
                  options={facultyOptions}
                />
                <SelectField
                  label="สาขา"
                  value={majorId}
                  onChange={(e) => update('majorId', e.target.value)}
                  placeholder={facultyId ? 'ทุกสาขาในคณะนี้' : 'ทุกสาขา'}
                  options={majorOptions}
                />
                <SelectField
                  label="ชั้นปี"
                  value={year}
                  onChange={(e) => update('year', e.target.value)}
                  placeholder="ทุกชั้นปี"
                  options={[1, 2, 3, 4, 5, 6, 7, 8].map((y) => ({ value: String(y), label: `ปี ${y}` }))}
                />
                <SelectField
                  label="หมวดทักษะ"
                  value={category}
                  onChange={(e) => update('category', e.target.value)}
                  placeholder="ทุกหมวด"
                  options={categoryOptions}
                />
                <SelectField
                  label="ทักษะ"
                  value={skillId}
                  onChange={(e) => update('skillId', e.target.value)}
                  placeholder="ทุกทักษะ"
                  options={skillOptions}
                />
                <SelectField
                  label="ระดับความถนัดขั้นต่ำ"
                  value={minProficiency}
                  disabled={!skillFilterOn}
                  hint={skillFilterOn ? undefined : 'เลือกหมวดหรือทักษะก่อน'}
                  onChange={(e) => update('minProficiency', e.target.value)}
                  placeholder="ทุกระดับ"
                  options={[2, 3, 4, 5].map((l) => ({ value: String(l), label: `${LABEL.proficiency[l]} ขึ้นไป (${l}/5)` }))}
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-start gap-2 text-[14px] text-ink-3">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  กรองคณะ ชั้นปี และทักษะได้เฉพาะคนที่เปิดข้อมูลส่วนนั้นไว้
                </p>
                {filtered && (
                  <Button size="sm" variant="ghost" icon={<X />} onClick={clearAll}>
                    ล้างตัวกรอง
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>
      </PageHeader>
      <PageBody>
        <Loadable
          loading={list.loading && !list.pagination}
          error={list.error}
          status={list.status}
          onRetry={() => void list.reload()}
          empty={{
            when: list.rows.length === 0,
            title: filtered ? 'ไม่พบสมาชิกที่ตรงกับการค้นหา' : 'ยังไม่มีสมาชิกในสมุดรายชื่อ',
            body: filtered
              ? 'การค้นหาและตัวกรองดูได้เฉพาะข้อมูลที่สมาชิกแต่ละคนเลือกเปิดให้เห็น คนที่ซ่อนคณะ ชั้นปี หรือทักษะไว้จะไม่ปรากฏเมื่อกรองด้วยข้อมูลนั้น ลองลดตัวกรองหรือใช้คำค้นอื่น'
              : 'สมุดรายชื่อแสดงสมาชิกที่ยังปฏิบัติงานอยู่ เมื่อมีการเพิ่มสมาชิกในทะเบียนแล้ว รายชื่อจะปรากฏที่นี่',
            action: filtered ? (
              <Button icon={<X />} onClick={clearAll}>
                ล้างการค้นหาและตัวกรอง
              </Button>
            ) : undefined,
          }}
        >
          <p className="mb-3 px-1 text-[15px] text-ink-3" aria-live="polite">
            พบ <span className="num font-semibold text-ink">{(list.pagination?.total ?? 0).toLocaleString('th-TH')}</span> คน
            {list.loading && ' · กำลังอัปเดต…'}
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.rows.map((c) => (
              <li key={c.id}>
                <MiniBadge card={c} />
              </li>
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
      </PageBody>
    </>
  );
}
