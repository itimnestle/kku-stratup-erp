import { ChevronRight, Download, Search, SlidersHorizontal, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useRouter } from '../../../lib/router';
import { LABEL, MEMBER_STATUSES, MEMBER_TYPES } from '../../../shared/p1';
import { Button, cx, SelectField } from '../../../ui/primitives';
import { useDebounced, useQueryState, useV1Page } from '../../hooks';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import type { MemberListItem } from '../../types';
import { CompletionMeter, Forbidden, Loadable, MemberAvatar, MemberStatusTag, Pagination } from '../../ui';
import { positionLine, useAcademics, useDepartments, useSkillCatalog } from './common';
import { ExportSheet } from './ExportSheet';

const PAGE_SIZE = 20;
const FILTER_KEYS = ['status', 'type', 'department', 'facultyId', 'majorId', 'year', 'skillId'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

const SORTS = [
  { value: 'name', label: 'ชื่อ (ก–ฮ)' },
  { value: 'code', label: 'รหัสสมาชิก' },
  { value: 'newest', label: 'เพิ่มล่าสุด' },
  { value: 'year', label: 'ชั้นปี' },
];

export function CoreTeamPage() {
  const { can } = useP1();
  if (!can('members.read')) {
    return (
      <>
        <PageHeader title="คณะทำงาน" />
        <PageBody>
          <Forbidden message="ทะเบียนคณะทำงานเปิดให้ผู้ดูแลทะเบียน คณะกรรมการบริหาร และหัวหน้าฝ่าย ถ้าต้องการหาเพื่อนร่วมชมรม ใช้สมุดรายชื่อได้" />
        </PageBody>
      </>
    );
  }
  return <Registry />;
}

function useFilters() {
  const status = useQueryState('status');
  const type = useQueryState('type');
  const department = useQueryState('department');
  const facultyId = useQueryState('facultyId');
  const majorId = useQueryState('majorId');
  const year = useQueryState('year');
  const skillId = useQueryState('skillId');
  const map: Record<FilterKey, [string, (v: string) => void]> = { status, type, department, facultyId, majorId, year, skillId };
  return map;
}

function Registry() {
  const { can } = useP1();
  const { navigate } = useRouter();
  const [q, setQ] = useQueryState('q');
  const [sort, setSort] = useQueryState('sort', 'name');
  const [pageStr, setPageStr] = useQueryState('page', '1');
  const filters = useFilters();
  const [search, setSearch] = useState(q);
  const debounced = useDebounced(search.trim(), 350);
  const [showFilters, setShowFilters] = useState(() => FILTER_KEYS.some((k) => filters[k][0]));
  const [exporting, setExporting] = useState(false);
  const page = Math.max(1, Number(pageStr) || 1);

  // The debounced search writes to the URL and goes back to page 1.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setQ(debounced);
    setPageStr('1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const values = Object.fromEntries(FILTER_KEYS.map((k) => [k, filters[k][0]])) as Record<FilterKey, string>;
  const setFilter = (k: FilterKey, v: string) => {
    filters[k][1](v);
    if (k === 'facultyId') filters.majorId[1]('');
    setPageStr('1');
  };
  const activeCount = FILTER_KEYS.filter((k) => values[k]).length;
  const clearAll = () => {
    for (const k of FILTER_KEYS) filters[k][1]('');
    setSearch('');
    setQ('');
    setPageStr('1');
  };

  const apiFilters: Record<string, string> = {};
  if (q) apiFilters.q = q;
  for (const k of FILTER_KEYS) if (values[k]) apiFilters[k] = values[k];

  const qs = new URLSearchParams({ ...apiFilters, sort, page: String(page), pageSize: String(PAGE_SIZE) }).toString();
  const list = useV1Page<MemberListItem>(`/members?${qs}`);

  const canOrg = can('organization.read');
  const academics = useAcademics();
  const departments = useDepartments(canOrg);
  const skills = useSkillCatalog();

  const faculties = academics.data?.faculties ?? [];
  const majors = (academics.data?.majors ?? []).filter((m) => !values.facultyId || m.facultyId === values.facultyId);
  const skillOptions = useMemo(() => {
    const cats = new Map((skills.data?.categories ?? []).map((c) => [c.id, c]));
    return (skills.data?.skills ?? [])
      .slice()
      .sort((a, b) => (cats.get(a.categoryId)?.sortOrder ?? 0) - (cats.get(b.categoryId)?.sortOrder ?? 0) || a.nameTh.localeCompare(b.nameTh, 'th'))
      .map((s) => ({ value: s.id, label: s.nameTh, group: cats.get(s.categoryId)?.nameTh ?? 'อื่น ๆ' }));
  }, [skills.data]);

  const summary = (() => {
    const parts: string[] = [];
    if (q) parts.push(`ค้นหา “${q}”`);
    if (values.status) parts.push(LABEL.memberStatus[values.status as keyof typeof LABEL.memberStatus] ?? values.status);
    if (values.type) parts.push(LABEL.memberType[values.type as keyof typeof LABEL.memberType] ?? values.type);
    if (values.department) parts.push(departments.data?.departments.find((d) => d.code === values.department)?.nameTh ?? values.department);
    if (values.facultyId) parts.push(faculties.find((f) => f.id === values.facultyId)?.nameTh ?? 'คณะที่เลือก');
    if (values.majorId) parts.push(academics.data?.majors.find((m) => m.id === values.majorId)?.nameTh ?? 'สาขาที่เลือก');
    if (values.year) parts.push(`ปี ${values.year}`);
    if (values.skillId) parts.push(skills.data?.skills.find((s) => s.id === values.skillId)?.nameTh ?? 'ทักษะที่เลือก');
    return parts.length ? parts.join(' · ') : null;
  })();

  const total = list.pagination?.total ?? 0;

  return (
    <>
      <PageHeader
        title="คณะทำงาน"
        actions={
          <>
            {can('exports.basic') && (
              <Button icon={<Download />} onClick={() => setExporting(true)}>
                ส่งออก
              </Button>
            )}
            {can('members.create') && (
              <Button variant="primary" icon={<UserPlus />} onClick={() => navigate('/core-team/new')}>
                เพิ่มสมาชิก
              </Button>
            )}
          </>
        }
      />
      <PageBody>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="card flex min-h-[52px] flex-1 items-center gap-3 px-4">
            <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
            <span className="sr-only">ค้นหาสมาชิก</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ชื่อ ชื่อเล่น หรือรหัสสมาชิก"
              className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3"
            />
          </label>
          <Button
            icon={<SlidersHorizontal />}
            aria-expanded={showFilters}
            aria-controls="member-filters"
            onClick={() => setShowFilters((v) => !v)}
            className="h-[52px]"
          >
            ตัวกรอง{activeCount ? ` (${activeCount})` : ''}
          </Button>
        </div>

        {showFilters && (
          <section id="member-filters" aria-label="ตัวกรอง" className="card mt-3 px-5 py-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label="สถานะสมาชิก"
                value={values.status}
                onChange={(e) => setFilter('status', e.target.value)}
                placeholder="ทุกสถานะ"
                options={MEMBER_STATUSES.map((s) => ({ value: s, label: LABEL.memberStatus[s] }))}
              />
              <SelectField
                label="ประเภทสมาชิก"
                value={values.type}
                onChange={(e) => setFilter('type', e.target.value)}
                placeholder="ทุกประเภท"
                options={MEMBER_TYPES.map((t) => ({ value: t, label: LABEL.memberType[t] }))}
              />
              {canOrg && (
                <SelectField
                  label="ฝ่าย (วาระปัจจุบัน)"
                  value={values.department}
                  onChange={(e) => setFilter('department', e.target.value)}
                  placeholder="ทุกฝ่าย"
                  disabled={!departments.data}
                  options={(departments.data?.departments ?? []).map((d) => ({ value: d.code, label: d.nameTh }))}
                />
              )}
              <SelectField
                label="ชั้นปี"
                value={values.year}
                onChange={(e) => setFilter('year', e.target.value)}
                placeholder="ทุกชั้นปี"
                options={[1, 2, 3, 4, 5, 6, 7, 8].map((y) => ({ value: String(y), label: `ปี ${y}` }))}
              />
              <SelectField
                label="คณะ"
                value={values.facultyId}
                onChange={(e) => setFilter('facultyId', e.target.value)}
                placeholder="ทุกคณะ"
                disabled={!academics.data}
                options={faculties.map((f) => ({ value: f.id, label: f.nameTh }))}
              />
              <SelectField
                label="สาขา"
                value={values.majorId}
                onChange={(e) => setFilter('majorId', e.target.value)}
                placeholder={values.facultyId ? 'ทุกสาขาในคณะนี้' : 'ทุกสาขา'}
                disabled={!academics.data}
                options={majors.map((m) => ({ value: m.id, label: m.nameTh }))}
              />
              <SelectField
                label="ทักษะ"
                value={values.skillId}
                onChange={(e) => setFilter('skillId', e.target.value)}
                placeholder="ทุกทักษะ"
                disabled={!skills.data}
                options={skillOptions}
              />
              <SelectField
                label="เรียงตาม"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPageStr('1');
                }}
                options={SORTS}
              />
            </div>
            {(activeCount > 0 || q) && (
              <Button variant="ghost" size="sm" icon={<X />} className="mt-4" onClick={clearAll}>
                ล้างตัวกรองทั้งหมด
              </Button>
            )}
          </section>
        )}

        <div className="mt-5">
          <Loadable
            loading={list.loading && !list.pagination}
            error={list.error}
            status={list.status}
            onRetry={() => void list.reload()}
            empty={{
              when: list.rows.length === 0,
              title: summary ? 'ไม่พบสมาชิกที่ตรงกับเงื่อนไข' : 'ยังไม่มีสมาชิกในทะเบียน',
              body: summary ? 'ลองลดตัวกรองหรือค้นหาด้วยคำอื่น' : can('members.create') ? 'เริ่มจากเพิ่มสมาชิกคนแรก' : undefined,
              action: summary ? (
                <Button onClick={clearAll}>ล้างตัวกรอง</Button>
              ) : can('members.create') ? (
                <Button variant="primary" icon={<UserPlus />} onClick={() => navigate('/core-team/new')}>
                  เพิ่มสมาชิก
                </Button>
              ) : undefined,
            }}
          >
            <p className="mb-3 px-1 text-[15px] text-ink-3" aria-live="polite">
              <span className="num">{total.toLocaleString('th-TH')}</span> คน{summary ? ` · ${summary}` : ''}
              {list.loading && ' · กำลังโหลด…'}
            </p>
            <div className={cx('transition-opacity', list.loading && 'opacity-60')}>
              <MemberTable rows={list.rows} />
              <MemberCards rows={list.rows} />
            </div>
            {list.pagination && (
              <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(p) => {
                setPageStr(String(p));
                window.scrollTo({ top: 0 });
              }} />
            )}
          </Loadable>
        </div>
      </PageBody>
      {can('exports.basic') && (
        <ExportSheet open={exporting} onClose={() => setExporting(false)} filters={apiFilters} filterSummary={summary} />
      )}
    </>
  );
}

const nameOf = (m: MemberListItem) => `${m.honorific ? m.honorific + ' ' : ''}${m.firstNameTh} ${m.lastNameTh}`;
const studyLine = (m: MemberListItem) => [m.facultyTh, m.yearOfStudy ? `ปี ${m.yearOfStudy}` : null].filter(Boolean).join(' · ');

function MemberTable({ rows }: { rows: MemberListItem[] }) {
  const { navigate } = useRouter();
  return (
    <div className="card hidden overflow-hidden lg:block">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b-[1.5px] border-rule-soft text-[14px] text-ink-3">
            <th scope="col" className="py-3 pr-3 pl-5 font-semibold">ชื่อ</th>
            <th scope="col" className="py-3 pr-3 font-semibold">รหัส</th>
            <th scope="col" className="py-3 pr-3 font-semibold">ตำแหน่ง / ฝ่าย</th>
            <th scope="col" className="py-3 pr-3 font-semibold">คณะ · ชั้นปี</th>
            <th scope="col" className="py-3 pr-3 font-semibold">สถานะ</th>
            <th scope="col" className="hidden py-3 pr-5 font-semibold xl:table-cell">โปรไฟล์</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr
              key={m.id}
              onClick={() => navigate(`/core-team/${m.id}`)}
              className="cursor-pointer border-b-[1.5px] border-rule-soft align-middle transition-colors last:border-0 hover:bg-ground/60"
            >
              <td className="py-3 pr-3 pl-5">
                <div className="flex items-center gap-3">
                  <MemberAvatar id={m.id} name={m.firstNameTh} hasPhoto={m.hasPhoto} />
                  <div className="min-w-0">
                    <Link
                      to={`/core-team/${m.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="block text-[16px] font-semibold break-words hover:underline"
                    >
                      {nameOf(m)}
                    </Link>
                    {m.nickname && <div className="text-[14px] text-ink-3">{m.nickname}</div>}
                  </div>
                </div>
              </td>
              <td className="docno py-3 pr-3 text-[14px] whitespace-nowrap">{m.memberCode}</td>
              <td className="py-3 pr-3 text-[15px]">
                {m.positionTh ? (
                  <>
                    <div>{m.positionTh}</div>
                    <div className="text-[14px] text-ink-3">
                      {m.departmentTh ?? (m.tier ? LABEL.tier[m.tier] : '')}
                      {m.appointmentStatus === 'PLANNED' ? ' · รออนุมัติ' : ''}
                    </div>
                  </>
                ) : (
                  <span className="text-ink-3">—</span>
                )}
              </td>
              <td className="py-3 pr-3 text-[15px]">{studyLine(m) || <span className="text-ink-3">—</span>}</td>
              <td className="py-3 pr-3">
                <MemberStatusTag s={m.status} />
              </td>
              <td className="hidden py-3 pr-5 xl:table-cell">
                <CompletionMeter percent={m.completion} size="sm" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MemberCards({ rows }: { rows: MemberListItem[] }) {
  return (
    <ul className="flex flex-col gap-2.5 lg:hidden">
      {rows.map((m) => (
        <li key={m.id}>
          <Link
            to={`/core-team/${m.id}`}
            className="card flex items-center gap-3.5 px-4 py-4 transition-shadow hover:shadow-[var(--shadow-lift)]"
          >
            <MemberAvatar id={m.id} name={m.firstNameTh} hasPhoto={m.hasPhoto} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="text-[17px] leading-snug font-semibold break-words">
                {nameOf(m)}
                {m.nickname && <span className="font-normal text-ink-3"> ({m.nickname})</span>}
              </div>
              <div className="mt-0.5 text-[14.5px] break-words text-ink-2">{positionLine(m) ?? 'ยังไม่มีตำแหน่งในวาระนี้'}</div>
              {studyLine(m) && <div className="text-[14.5px] break-words text-ink-3">{studyLine(m)}</div>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <MemberStatusTag s={m.status} />
                <span className="docno text-[13px]">{m.memberCode}</span>
                <span className="ml-auto">
                  <CompletionMeter percent={m.completion} size="sm" />
                </span>
              </div>
            </div>
            <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
