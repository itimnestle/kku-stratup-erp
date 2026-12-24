import { Briefcase, CalendarRange, ChevronDown, Lightbulb, Users, UserRoundX } from 'lucide-react';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Link } from '../../../lib/router';
import { LABEL, lastDayOf, TIERS } from '../../../shared/p1';
import { Button, cx, Tag, TextField } from '../../../ui/primitives';
import { useQueryState, useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { AppointmentStatusTag, Loadable, MemberAvatar, thaiDate, thaiRange } from '../../ui';
import { displayName, fmt, memberHref, TermSelect, useTerms } from './orgShared';
import type { ChartNode, ChartVacancy, OrgChart } from './orgTypes';

const TIER_RANK = Object.fromEntries(TIERS.map((t, i) => [t, i])) as Record<string, number>;
const byTier = (a: { tier: string }, b: { tier: string }) => (TIER_RANK[a.tier] ?? 9) - (TIER_RANK[b.tier] ?? 9);
const shortName = (n: Pick<ChartNode, 'name' | 'nickname'>) => n.nickname ?? n.name.split(' ')[0];
/**
 * Public, read-only rendering of the chart (time-limited share link /o/<token>): names are not
 * links to profiles and photos come through the share token. Absent = the signed-in chart.
 */
const ChartPublic = createContext<{ photo: (appointmentId: string) => string } | null>(null);
export const ChartPublicProvider = ChartPublic.Provider;

function useSrcOf() {
  const pub = useContext(ChartPublic);
  return (n: { memberId?: string; appointmentId?: string; hasPhoto?: boolean | null }) =>
    pub ? (n.hasPhoto && n.appointmentId ? pub.photo(n.appointmentId) : null) : undefined;
}

/** A profile link in the app; a plain block on the public chart. */
function NodeLink({ to, className, children, ...rest }: { to?: string; className?: string; children: ReactNode; title?: string; 'aria-label'?: string }) {
  if (to) {
    return (
      <Link to={to} className={className} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <div className={className?.split(' ').filter((c) => !c.startsWith('hover:')).join(' ')} {...rest}>
      {children}
    </div>
  );
}

/** Members listed under the head before "show more": keeps cards in a row close in height. */
const MEMBERS_SHOWN = 3;

export function ChartSection() {
  const { can } = useP1();
  const [termId, setTermId] = useQueryState('term', '');
  const [asOf, setAsOf] = useQueryState('asOf', '');
  const [filtersOpen, setFiltersOpen] = useState(Boolean(termId || asOf));
  const terms = useTerms();
  const qs = new URLSearchParams();
  if (termId) qs.set('termId', termId);
  if (asOf) qs.set('asOf', asOf);
  const chart = useV1<OrgChart>(`/organization/chart${qs.toString() ? `?${qs}` : ''}`);
  const data = chart.data;
  const term = data?.term ?? null;
  const people = data ? new Set(data.nodes.map((n) => n.memberId)).size : 0;
  const openSeats = data ? data.vacancies.reduce((s, v) => s + v.openSeats, 0) : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="chart-filters"
            onClick={() => setFiltersOpen((o) => !o)}
            className="flex min-h-11 items-center gap-2 rounded-full bg-paper px-4 text-[15px] font-semibold text-ink shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]"
          >
            <CalendarRange className="size-[18px] text-ink-2" aria-hidden />
            <span className="num">{term ? thaiDate(data?.asOf ?? '') : 'เลือกวาระและวันที่'}</span>
            <ChevronDown className={cx('size-[18px] text-ink-3 transition-transform', filtersOpen && 'rotate-180')} aria-hidden />
          </button>
          {data && term && (
            <span className="num flex flex-wrap items-center gap-2 text-[14.5px] text-ink-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ground-2 px-3 py-1.5" title="จำนวนคน">
                <Users className="size-4" aria-hidden />
                <strong className="text-ink">{fmt(people)}</strong> คน
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ground-2 px-3 py-1.5" title="ตำแหน่งที่มีคน">
                <Briefcase className="size-4" aria-hidden />
                <strong className="text-ink">{fmt(data.nodes.length)}</strong> ตำแหน่ง
              </span>
              {openSeats > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 font-semibold text-brand-ink">
                  <UserRoundX className="size-4" aria-hidden />
                  ว่าง {fmt(openSeats)}
                </span>
              )}
              {term.status === 'CLOSED' && <Tag tone="dark">วาระที่ปิดแล้ว</Tag>}
            </span>
          )}
        </div>
        {filtersOpen && (
          <div id="chart-filters" className="card grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,220px)_auto] sm:items-end">
            {terms.data ? (
              <TermSelect
                terms={terms.data.terms}
                value={termId}
                allowEmpty="วาระปัจจุบัน"
                onChange={(id) => {
                  setTermId(id);
                  setAsOf('');
                }}
              />
            ) : (
              <div className="text-[15px] text-ink-3">{terms.error ?? 'กำลังโหลดรายการวาระ'}</div>
            )}
            <TextField
              label="ดู ณ วันที่"
              type="date"
              value={asOf || data?.asOf || ''}
              min={term?.startsOn}
              max={term ? lastDayOf(term.endsOn) : undefined}
              onChange={(e) => setAsOf(e.target.value)}
              hint={term ? `ภายในวาระ ${thaiRange(term.startsOn, term.endsOn)}` : undefined}
            />
            {(asOf || termId) && (
              <Button
                className="sm:mb-[26px]"
                onClick={() => {
                  setTermId('');
                  setAsOf('');
                }}
              >
                กลับไปวันนี้
              </Button>
            )}
          </div>
        )}
      </div>

      <Loadable
        loading={chart.loading && !data}
        error={chart.error}
        status={chart.status}
        onRetry={() => void chart.reload()}
        empty={{
          when: Boolean(data && !data.term),
          title: 'ยังไม่มีวาระปัจจุบัน',
          body: can('terms.manage')
            ? 'สร้างวาระและเปิดใช้เป็นวาระปัจจุบันก่อน แล้วจึงแต่งตั้งตำแหน่งเพื่อให้ผังองค์กรแสดงผล'
            : 'ผังองค์กรจะแสดงเมื่อผู้ดูแลเปิดวาระปัจจุบันและแต่งตั้งตำแหน่งแล้ว',
          action: can('terms.manage') ? (
            <Link to="/organization/terms">
              <Button variant="primary">ไปที่หน้าวาระ</Button>
            </Link>
          ) : undefined,
        }}
      >
        {data && term && <ChartBody data={data} />}
      </Loadable>
    </div>
  );
}

export function ChartBody({ data }: { data: OrgChart }) {
  const { can } = useP1();
  const pub = useContext(ChartPublic);
  const href = (id: string) => (pub ? undefined : memberHref(can, id));
  const srcOf = useSrcOf();
  const advisors = data.nodes.filter((n) => n.tier === 'ADVISOR');
  const advisorGaps = vacanciesFor(data.vacancies, null, 'ADVISOR');
  const executives = data.nodes.filter((n) => n.tier === 'EXECUTIVE');
  const execGaps = vacanciesFor(data.vacancies, null, 'EXECUTIVE');
  const ids = new Set(executives.map((n) => n.appointmentId));
  const leader =
    executives.find((n) => n.positionCode === 'EXE_PRESIDENT' && n.isPrimary) ??
    executives.find((n) => !n.reportsTo || !ids.has(n.reportsTo)) ??
    null;
  const committee = executives.filter((n) => n !== leader);

  return (
    <div className="flex flex-col gap-7">
      {(advisors.length > 0 || advisorGaps.length > 0) && (
        <section aria-labelledby="chart-advisors">
          <h2 id="chart-advisors" className="flex items-center gap-1.5 px-1 text-[14.5px] font-semibold text-ink-2">
            <Lightbulb className="size-4" aria-hidden />
            คณะที่ปรึกษา
          </h2>
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {advisors.map((n) => (
              <li key={n.appointmentId}>
                <NodeLink
                  to={href(n.memberId)}
                  title={displayName(n.name, n.nickname)}
                  className="flex h-14 w-full items-center gap-2.5 rounded-full bg-paper py-1.5 pr-4 pl-1.5 shadow-[inset_0_0_0_1.5px_var(--color-rule-soft)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]"
                >
                  <MemberAvatar id={n.memberId} name={n.name} hasPhoto={n.hasPhoto} src={srcOf(n)} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] leading-tight font-semibold">{displayName(n.name, n.nickname)}</span>
                    <span className="block truncate text-[13px] text-ink-3">{n.positionTh}</span>
                  </span>
                </NodeLink>
              </li>
            ))}
            {advisorGaps.map((v) => (
              <li key={v.positionCode} className="flex h-14 items-center gap-2 rounded-full px-4 text-[14.5px] font-semibold text-brand-ink shadow-[inset_0_0_0_1.5px_var(--color-brand-soft)]">
                <UserRoundX className="size-4" aria-hidden />
                {v.positionTh} · ว่าง
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="chart-exec" className="flex flex-col items-center">
        <h2 id="chart-exec" className="mb-3 text-center text-[15px] font-semibold text-ink-2">
          คณะกรรมการบริหาร <span className="font-normal text-ink-3">· Executive Board</span>
        </h2>
        {leader ? (
          <NodeLink
            to={href(leader.memberId)}
            className="card flex w-full max-w-[280px] flex-col items-center px-5 pt-6 pb-5 text-center transition-shadow hover:shadow-[var(--shadow-lift)]"
          >
            <MemberAvatar id={leader.memberId} name={leader.name} hasPhoto={leader.hasPhoto} src={srcOf(leader)} size="xl" />
            {leader.positionEn && <span className="mt-3 text-[11.5px] font-bold tracking-[0.12em] text-brand-ink uppercase">{leader.positionEn}</span>}
            <span className={cx('text-[14px] font-semibold text-ink-2', !leader.positionEn && 'mt-3')}>{leader.positionTh}</span>
            <span className="mt-0.5 max-w-full truncate text-[20px] leading-tight font-bold">{leader.name}</span>
            {leader.nickname && <span className="text-[15px] text-ink-3">ชื่อเล่น {leader.nickname}</span>}
          </NodeLink>
        ) : (
          !execGaps.length && <p className="text-[15px] text-ink-3">ยังไม่มีการแต่งตั้งคณะกรรมการบริหาร ณ วันที่นี้</p>
        )}

        {(committee.length > 0 || execGaps.length > 0) && (
          <Branch count={committee.length + execGaps.length} connect={Boolean(leader)}>
            {committee.sort(byTier).map((n) => (
              <li key={n.appointmentId} className="relative pt-6">
                <NodeLink
                  to={href(n.memberId)}
                  className="card flex h-full flex-col items-center px-2 pt-4 pb-3.5 text-center transition-shadow hover:shadow-[var(--shadow-lift)] sm:px-4"
                  aria-label={`${displayName(n.name, n.nickname)} · ${n.positionTh}`}
                >
                  <MemberAvatar id={n.memberId} name={n.name} hasPhoto={n.hasPhoto} src={srcOf(n)} size="lg" />
                  <span className="mt-2 text-[16px] leading-tight font-bold break-words">{shortName(n)}</span>
                  <span className="mt-0.5 text-[13px] leading-snug break-words text-ink-2">{n.positionTh}</span>
                  {n.positionEn && <span className="mt-0.5 text-[11px] leading-tight font-semibold tracking-[0.08em] text-ink-3 uppercase">{n.positionEn}</span>}
                  {!n.isPrimary && <Tag className="mt-1.5">ตำแหน่งรอง</Tag>}
                </NodeLink>
              </li>
            ))}
            {execGaps.map((v) => (
              <li key={v.positionCode} className="relative pt-6">
                <div className="flex h-full flex-col items-center rounded-[var(--radius-panel)] border-2 border-dashed border-brand/40 px-2 pt-4 pb-3.5 text-center">
                  <span aria-hidden className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand-ink">
                    <UserRoundX className="size-6" />
                  </span>
                  <span className="mt-2 text-[16px] font-bold text-brand-ink">ว่าง</span>
                  <span className="mt-0.5 text-[13px] leading-snug text-ink-2">{v.positionTh}</span>
                </div>
              </li>
            ))}
          </Branch>
        )}
      </section>

      <section aria-labelledby="chart-depts">
        <h2 id="chart-depts" className="mb-3 px-1 text-[19px] font-bold">
          ฝ่ายทั้ง {fmt(data.departments.length)} ฝ่าย
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.departments.map((d) => (
            <DepartmentCard
              key={d.code}
              title={d.nameTh}
              code={d.code}
              nodes={data.nodes.filter((n) => n.departmentCode === d.code)}
              vacancies={data.vacancies.filter((v) => v.departmentCode === d.code)}
              href={href}
            />
          ))}
        </div>
      </section>

      {data.unassigned && data.unassigned.length > 0 && (
        <section aria-labelledby="chart-unassigned" className="card px-5 py-5">
          <h2 id="chart-unassigned" className="text-[17px] font-bold">
            ยังไม่มีตำแหน่ง <span className="num font-semibold text-ink-3">({fmt(data.unassigned.length)})</span>
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {data.unassigned.map((m) => (
              <li key={m.memberId}>
                <NodeLink
                  to={href(m.memberId)}
                  className="flex min-h-11 items-center gap-2 rounded-full bg-ground py-1 pr-4 pl-1 text-[15px] font-medium text-ink hover:bg-ground-2"
                >
                  <MemberAvatar id={m.memberId} name={m.name} src={srcOf(m)} size="sm" />
                  {displayName(m.name, m.nickname)}
                </NodeLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Children under one parent: a stem down from the parent, a rail across, a drop to each child. */
function Branch({ count, connect, children }: { count: number; connect: boolean; children: ReactNode }) {
  const cols = Math.min(count, 4);
  const inset = `${50 / cols}%`;
  return (
    <>
      {connect && <span aria-hidden className="h-6 w-0.5 bg-rule" />}
      <ul
        className="relative grid w-full max-w-[760px] gap-2.5 sm:gap-4 [&>li]:before:absolute [&>li]:before:top-0 [&>li]:before:left-1/2 [&>li]:before:h-6 [&>li]:before:w-0.5 [&>li]:before:-translate-x-1/2 [&>li]:before:bg-rule"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {cols > 1 && <span aria-hidden className="absolute top-0 h-0.5 bg-rule" style={{ left: inset, right: inset }} />}
        {children}
      </ul>
    </>
  );
}

function vacanciesFor(list: ChartVacancy[], dept: string | null, tier: ChartVacancy['tier']) {
  return list.filter((v) => v.departmentCode === dept && v.tier === tier);
}

function DepartmentCard({
  title,
  code,
  nodes,
  vacancies,
  href,
}: {
  title: string;
  code: string;
  nodes: ChartNode[];
  vacancies: ChartVacancy[];
  href: (memberId: string) => string | undefined;
}) {
  const srcOf = useSrcOf();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => [...nodes].sort(byTier), [nodes]);
  const unique = useMemo(() => [...new Map(sorted.map((n) => [n.memberId, n])).values()], [sorted]);
  const head = sorted.find((n) => n.tier === 'HEAD');
  const headGap = vacancies.find((v) => v.tier === 'HEAD');
  const rest = sorted.filter((n) => n !== head);
  const otherGaps = vacancies.filter((v) => v !== headGap);
  const shown = all ? rest : rest.slice(0, MEMBERS_SHOWN);
  const hidden = rest.length - shown.length;
  const bodyId = `dept-${code}`;
  const heading = (
    <span className="min-w-0 flex-1">
      <span className="block text-[17px] leading-snug font-bold">
        {title} <span className="docno text-[12.5px] font-medium">{code}</span>
      </span>
      <span className="num mt-0.5 block text-[14px] text-ink-3">
        {fmt(unique.length)} คน
        {head ? ` · หัวหน้า ${shortName(head)}` : headGap ? ' · ยังไม่มีหัวหน้า' : ''}
      </span>
    </span>
  );

  return (
    <section className="card flex flex-col overflow-hidden" aria-label={title}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[76px] w-full items-center gap-3 px-5 py-3.5 text-left md:hidden"
      >
        {heading}
        <span aria-hidden className="flex shrink-0 -space-x-1">
          {unique.slice(0, 3).map((n) => (
            <MemberAvatar key={n.memberId} id={n.memberId} name={n.name} hasPhoto={n.hasPhoto} src={srcOf(n)} size="sm" className="ring-2 ring-paper" />
          ))}
        </span>
        {vacancies.length > 0 && <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-brand" />}
        <ChevronDown className={cx('size-5 shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden />
        {vacancies.length > 0 && <span className="sr-only">มีตำแหน่งว่าง</span>}
      </button>
      <div className="hidden px-5 pt-4 pb-3 md:flex">{heading}</div>

      <div id={bodyId} className={cx('flex-1 flex-col px-5 pb-4 md:flex', open ? 'flex' : 'hidden')}>
        {head ? (
          <NodeLink to={href(head.memberId)} title={displayName(head.name, head.nickname)} className="flex h-[80px] items-center gap-3 rounded-[16px] bg-ground px-3 hover:bg-ground-2">
            <MemberAvatar id={head.memberId} name={head.name} hasPhoto={head.hasPhoto} src={srcOf(head)} size="lg" />
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-bold tracking-[0.04em] text-brand-ink">หัวหน้าฝ่าย</span>
              <span className="block truncate text-[16px] leading-snug font-bold">{displayName(head.name, head.nickname)}</span>
            </span>
          </NodeLink>
        ) : headGap ? (
          <div className="flex h-[80px] items-center gap-3 rounded-[16px] border-2 border-dashed border-brand/40 px-3">
            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
              <UserRoundX className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-[16px] font-bold text-brand-ink">หัวหน้าฝ่าย · ว่าง</span>
              <span className="block truncate text-[13.5px] text-ink-3">{headGap.positionTh}</span>
            </span>
          </div>
        ) : null}

        {rest.length > 0 && (
          <ul className="mt-2">
            {shown.map((n) => (
              <li key={n.appointmentId} className="list-row last:border-b-0">
                <NodeLink
                  to={href(n.memberId)}
                  title={`${displayName(n.name, n.nickname)} · ${n.positionTh}`}
                  className="-mx-2 flex h-[60px] items-center gap-3 rounded-[12px] px-2 hover:bg-ground"
                >
                  <MemberAvatar id={n.memberId} name={n.name} hasPhoto={n.hasPhoto} src={srcOf(n)} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] leading-snug font-semibold">{displayName(n.name, n.nickname)}</span>
                    <span className="block truncate text-[13px] text-ink-2">
                      {n.positionTh}
                      {!n.isPrimary && <span className="font-semibold text-ink-3"> · ตำแหน่งรอง</span>}
                    </span>
                  </span>
                  {n.status !== 'ACTIVE' && <AppointmentStatusTag s={n.status} />}
                </NodeLink>
              </li>
            ))}
          </ul>
        )}
        {hidden > 0 || all ? (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            className="mt-1 flex h-11 items-center justify-center gap-1.5 rounded-[12px] text-[14.5px] font-semibold text-ink-2 hover:bg-ground hover:text-ink"
          >
            {all ? 'ย่อรายชื่อ' : `ดูอีก ${fmt(hidden)} คน`}
            <ChevronDown className={cx('size-4 transition-transform', all && 'rotate-180')} aria-hidden />
          </button>
        ) : null}
        {otherGaps.map((v) => (
          <p key={v.positionCode} className="mt-2 flex items-center gap-2 text-[14.5px] font-semibold text-brand-ink">
            <UserRoundX className="size-4" aria-hidden />
            {v.positionTh} · ว่าง{v.openSeats > 1 ? ` ${fmt(v.openSeats)} ที่` : ''}
            <span className="font-normal text-ink-3">({LABEL.tier[v.tier]})</span>
          </p>
        ))}
        {!nodes.length && !vacancies.length && <p className="py-2 text-[15px] text-ink-3">ยังไม่มีผู้ดำรงตำแหน่ง ณ วันที่นี้</p>}
      </div>
    </section>
  );
}
