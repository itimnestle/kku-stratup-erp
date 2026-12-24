import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  GraduationCap,
  History,
  IdCard,
  ListTodo,
  Network,
  Plus,
  Sparkles,
  UserPlus,
  UserRoundPen,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from '../../../lib/router';
import { AUDIT_ENTITY_LABEL, LABEL, type Permission } from '../../../shared/p1';
import { Button, cx } from '../../../ui/primitives';
import { useQueryState, useV1 } from '../../hooks';
import { PageBody, PageHeader } from '../../Shell';
import { useP1 } from '../../session';
import type { MemberDetail } from '../../types';
import { DeviceNudge } from '../../notify/DeviceSetup';
import { Loadable, SectionIcon, thaiDate, thaiDateTime } from '../../ui';
import { fmt, useTerms } from './orgShared';
import type { DashboardData, DashboardFull } from './orgTypes';

const ACTION_LABEL: Record<string, string> = {
  'member.create': 'เพิ่มสมาชิก',
  'member.update': 'แก้ไขข้อมูลสมาชิก',
  'member.archive': 'เก็บประวัติสมาชิก',
  'member.status': 'เปลี่ยนสถานะสมาชิก',
  'member.status.change': 'เปลี่ยนสถานะสมาชิก',
  'member.contacts.update': 'แก้ไขช่องทางติดต่อ',
  'member.skills.update': 'แก้ไขทักษะ',
  'member.skill.update': 'แก้ไขทักษะ',
  'member.skill.remove': 'ลบทักษะ',
  'member.skill.verify': 'ยืนยันทักษะ',
  'member.skill.unverify': 'ยกเลิกการยืนยันทักษะ',
  'member.photo.update': 'เปลี่ยนรูปโปรไฟล์',
  'member.photo.remove': 'ลบรูปโปรไฟล์',
  'member.private.view': 'เปิดดูข้อมูลส่วนตัวสมาชิก',
  'profile.update': 'แก้ไขโปรไฟล์',
  'appointment.create': 'แต่งตั้งตำแหน่ง',
  'appointment.activate': 'อนุมัติตำแหน่ง',
  'appointment.end': 'สิ้นสุดตำแหน่ง',
  'appointment.cancel': 'ยกเลิกการแต่งตั้ง',
  'appointment.transfer': 'ย้าย/เลื่อนตำแหน่ง',
  'appointment.reports_to': 'เปลี่ยนสายรายงาน',
  'term.create': 'สร้างวาระ',
  'term.update': 'แก้ไขวาระ',
  'term.activate': 'เปิดใช้วาระ',
  'term.close': 'ปิดวาระ',
  'term.delete_draft': 'ลบร่างวาระ',
  'masterdata.save': 'แก้ไขข้อมูลหลัก',
  'import.preview': 'ตรวจไฟล์นำเข้า',
  'import.commit': 'นำเข้าข้อมูล',
  'export.basic': 'ส่งออกข้อมูล',
  'export.sensitive': 'ส่งออกข้อมูลสำคัญ',
  'audit.export': 'ส่งออกบันทึกการใช้งาน',
  'access.denied': 'ถูกปฏิเสธการเข้าถึง',
  'account.create_pending': 'สร้างบัญชีรอเปิดใช้',
  'account.pending': 'บัญชีรอเปิดใช้',
  'account.active': 'เปิดใช้บัญชี',
  'account.status': 'เปลี่ยนสถานะบัญชี',
  'account.link': 'เชื่อมบัญชีกับทะเบียน',
  'account.unlink': 'ยกเลิกการเชื่อมบัญชี',
  'role.grant': 'มอบสิทธิ์',
  'role.grant.baseline': 'มอบสิทธิ์พื้นฐาน',
  'role.revoke': 'เพิกถอนสิทธิ์',
  'invitation.create': 'ส่งคำเชิญ',
  'invitation.revoke': 'ยกเลิกคำเชิญ',
  'invitation.accept': 'ตอบรับคำเชิญ',
  'department.member_joined': 'มีสมาชิกใหม่ในฝ่าย',
  'notification.broadcast': 'ส่งประกาศแจ้งเตือน',
  'push.subscribe': 'เปิดการแจ้งเตือนบนอุปกรณ์',
  'push.unsubscribe': 'ปิดการแจ้งเตือนบนอุปกรณ์',
};

function scopeLine(d: DashboardFull): string | null {
  if (d.scope === 'DEPARTMENT') return d.byDepartment.map((x) => x.nameTh).join(' · ') || 'ฝ่ายของคุณ';
  if (d.scope === 'AGGREGATE') return 'ตัวเลขรวม';
  return null;
}

/** Compact term switcher: a pill that is really a native select, so phones get their own picker. */
function TermPill({ value, current, options, onChange }: { value: string; current: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <label className="relative inline-flex min-h-10 max-w-full items-center gap-2 rounded-full bg-paper pr-3 pl-3.5 text-[14.5px] font-semibold text-ink shadow-[inset_0_0_0_1.5px_var(--color-rule)] focus-within:shadow-[inset_0_0_0_2px_var(--color-ink)]">
      <CalendarDays className="size-[17px] shrink-0 text-ink-2" aria-hidden />
      <span className="truncate">{current}</span>
      <ChevronDown className="size-4 shrink-0 text-ink-3" aria-hidden />
      <select aria-label="เลือกวาระ" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
        <option value="">วาระปัจจุบัน</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DashboardPage() {
  const { can, data: session } = useP1();
  const canTerms = can('organization.read');
  const terms = useTerms(canTerms);
  const [termId, setTermId] = useQueryState('term', '');
  const dash = useV1<DashboardData>(`/dashboard${termId ? `?termId=${termId}` : ''}`);
  const me = useV1<MemberDetail>(can('profile.self.read') && session?.member ? '/me/profile' : null);
  const d = dash.data && dash.data.term ? dash.data : null;
  const scope = d ? scopeLine(d) : null;
  const switchable = canTerms && terms.data && terms.data.terms.length > 1;

  return (
    <>
      <PageHeader
        title="แดชบอร์ด"
        description={
          d ? (
            <span className="mt-1 flex flex-wrap items-center gap-2">
              {switchable ? (
                <TermPill
                  value={termId}
                  current={d.term.nameTh}
                  onChange={setTermId}
                  options={terms.data!.terms.map((t) => ({ value: t.id, label: `${t.nameTh} · ${LABEL.termStatus[t.status]}` }))}
                />
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-ink-2">
                  <CalendarDays className="size-[17px]" aria-hidden />
                  {d.term.nameTh}
                </span>
              )}
              {scope && <span className="rounded-full bg-ground-2 px-3 py-1.5 text-[13.5px] font-semibold text-ink-2">{scope}</span>}
            </span>
          ) : undefined
        }
      />
      <PageBody className="flex flex-col gap-4">
        <DeviceNudge />
        <Loadable
          loading={dash.loading && !dash.data}
          error={dash.error}
          status={dash.status}
          onRetry={() => void dash.reload()}
          empty={{
            when: Boolean(dash.data && !dash.data.term),
            title: 'ยังไม่มีวาระปัจจุบัน',
            body: can('terms.manage') ? 'สร้างวาระ แล้วแต่งตั้งตำแหน่ง ตัวเลขจะขึ้นทันที' : 'ตัวเลขจะขึ้นเมื่อเปิดวาระและแต่งตั้งตำแหน่งแล้ว',
            action: can('terms.manage') ? (
              <Link to="/organization/terms?new=1">
                <Button variant="primary" icon={<CalendarDays />}>
                  สร้างวาระ
                </Button>
              </Link>
            ) : undefined,
          }}
        >
          {d && <DashboardBody d={d} completion={me.data?.completion ?? null} />}
        </Loadable>
        <QuickLinks />
      </PageBody>
    </>
  );
}

function NextPlate({ percent, chips }: { percent: number; chips: string[] }) {
  return (
    <section aria-label="สิ่งที่ควรทำถัดไป" className="animate-rise rounded-[24px] bg-ink px-5 py-4.5 text-white md:px-6">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-white/70">
            <Sparkles className="size-4" aria-hidden />
            โปรไฟล์ของคุณ
          </p>
          <p className="num mt-0.5 text-[30px] leading-none font-bold">
            {percent}
            <span className="text-[18px] text-white/70">%</span>
          </p>
          <span aria-hidden className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/15">
            <span className="block h-full rounded-full bg-brand-on-ink" style={{ width: `${percent}%` }} />
          </span>
        </div>
        <Link
          to="/my-profile"
          aria-label="เติมโปรไฟล์ของฉัน"
          className="grid size-[54px] shrink-0 place-items-center rounded-full bg-brand transition-[background-color,transform] hover:bg-brand-hover active:scale-95"
        >
          <ArrowRight className="size-6 stroke-[2.5]" aria-hidden />
        </Link>
      </div>
      {chips.length > 0 && (
        <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="ส่วนที่ยังไม่ได้กรอก">
          {chips.map((c) => (
            <li key={c} className="flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13.5px] font-semibold">
              <Plus className="size-3.5" aria-hidden />
              {c}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One figure in the summary strip: icon, number, two-word label. */
function Figure({ icon: Icon, label, value, of, unit, alert, sub }: { icon: LucideIcon; label: string; value: number; of?: number; unit: string; alert?: boolean; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 bg-paper px-4 py-4 sm:px-5">
      <span aria-hidden className={cx('grid size-9 place-items-center rounded-[11px] [&_svg]:size-[19px] [&_svg]:stroke-[2.1]', alert ? 'bg-brand-soft text-brand' : 'bg-ground text-ink')}>
        <Icon />
      </span>
      <div>
        <p>
          <span className={cx('num text-[30px] leading-none font-bold tracking-[-0.02em]', alert ? 'text-brand' : 'text-ink')}>{fmt(value)}</span>
          {of !== undefined && <span className="num text-[17px] font-semibold text-ink-3">/{fmt(of)}</span>}
          {unit && <span className="ml-1 text-[13px] font-medium text-ink-3">{unit}</span>}
        </p>
        <p className="mt-1 text-[14px] font-medium text-ink-2">
          {label}
          {sub && <span className="font-normal text-ink-3"> · {sub}</span>}
        </p>
      </div>
    </div>
  );
}

/** A row of person marks: one mark per person reads faster than a bar against an unknown maximum. */
function People({ n, max = 12 }: { n: number; max?: number }) {
  const shown = Math.min(n, max);
  return (
    <span aria-hidden className="flex flex-wrap items-center gap-[5px]">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="size-[10px] rounded-full bg-ink" />
      ))}
      {n > max && <span className="num ml-0.5 text-[12.5px] font-semibold text-ink-3">+{fmt(n - max)}</span>}
      {n === 0 && <span className="size-[10px] rounded-full shadow-[inset_0_0_0_1.5px_var(--color-rule)]" />}
    </span>
  );
}

function SeeAll({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} aria-label={label} className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-ground hover:text-ink">
      <ChevronRight className="size-5" aria-hidden />
    </Link>
  );
}

function DashboardBody({ d, completion }: { d: DashboardFull; completion: MemberDetail['completion'] }) {
  const { can } = useP1();
  const manage = can('appointments.manage') && !d.isHistorical;
  const incomplete = d.profileCompletion ? d.profileCompletion.members - d.profileCompletion.complete : 0;
  const todo: { key: string; icon: LucideIcon; title: string; detail?: string; to?: string }[] = [];
  if (d.vacancies.length) {
    todo.push({
      key: 'vacant',
      icon: UserPlus,
      title: `ตำแหน่งว่าง ${fmt(d.vacancies.length)}`,
      detail: d.vacancies.map((v) => v.positionTh).join(' · '),
      to: manage ? '/organization/appointments' : can('organization.read') ? '/organization/chart' : undefined,
    });
  }
  if (d.profileCompletion && incomplete > 0) {
    todo.push({
      key: 'profiles',
      icon: UserRoundPen,
      title: `โปรไฟล์ยังไม่ครบ ${fmt(incomplete)} คน`,
      to: can('members.read') ? '/core-team' : undefined,
    });
  }
  const years = d.byYear.filter((x) => x.members > 0);

  return (
    <>
      {completion && completion.percent < 100 && (
        <NextPlate percent={completion.percent} chips={completion.missing.map((m) => LABEL.missing[m] ?? m).slice(0, 5)} />
      )}

      {d.isHistorical && (
        <p role="status" className="flex items-center gap-2.5 rounded-[18px] bg-ground-2 px-4 py-3 text-[14.5px] text-ink-2">
          <History className="size-5 shrink-0" aria-hidden />
          ข้อมูลย้อนหลัง ณ {thaiDate(d.asOf)}
        </p>
      )}

      <section aria-label="ตัวเลขหลัก" className="card overflow-hidden">
        <div className="grid grid-cols-2 gap-px bg-rule-soft sm:grid-cols-4">
          <Figure icon={Users} label="คณะทำงาน" value={d.coreTeamActive} unit="คน" sub={d.advisorsActive ? `ที่ปรึกษา ${fmt(d.advisorsActive)}` : undefined} />
          <Figure icon={Building2} label="ฝ่ายที่มีคน" value={d.departmentsActive} of={d.scope === 'DEPARTMENT' ? undefined : d.departmentsTotal} unit="" />
          <Figure icon={UserPlus} label="ตำแหน่งว่าง" value={d.vacancies.length} unit="" alert={d.vacancies.length > 0} />
          {d.profileCompletion ? (
            <Figure icon={BadgeCheck} label="โปรไฟล์เฉลี่ย" value={d.profileCompletion.average} unit="%" />
          ) : (
            <Figure icon={Network} label="ตำแหน่งที่มีคน" value={d.positionsFilled} unit="ตำแหน่ง" />
          )}
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section aria-labelledby="dash-depts" className="card px-5 py-4 sm:px-6">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 id="dash-depts" className="flex items-center gap-2.5 text-[17px] font-bold">
              <SectionIcon>
                <Building2 />
              </SectionIcon>
              คนในแต่ละฝ่าย
            </h2>
            {can('organization.read') && <SeeAll to="/organization/chart" label="ดูผังองค์กร" />}
          </div>
          {d.byDepartment.length ? (
            <ul>
              {d.byDepartment.map((x) => (
                <li key={x.code} className="list-row flex items-center gap-4 py-3 last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-semibold break-words">{x.nameTh}</span>
                    <span className="mt-1.5 block">
                      <People n={x.members} />
                    </span>
                  </span>
                  <span className="num shrink-0 text-[22px] leading-none font-bold">{fmt(x.members)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-2 text-[15px] text-ink-3">ยังไม่มีการแต่งตั้ง</p>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <section aria-labelledby="dash-todo" className="card px-5 py-4 sm:px-6">
            <h2 id="dash-todo" className="mb-1 flex items-center gap-2.5 text-[17px] font-bold">
              <SectionIcon>
                <ListTodo />
              </SectionIcon>
              ต้องดูแล
            </h2>
            {todo.length ? (
              <ul>
                {todo.map(({ key, icon: Icon, title, detail, to }) => {
                  const inner = (
                    <>
                      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink [&_svg]:size-5">
                        <Icon />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15.5px] font-semibold">{title}</span>
                        {detail && <span className="block truncate text-[13.5px] text-ink-3">{detail}</span>}
                      </span>
                      {to && <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />}
                    </>
                  );
                  return (
                    <li key={key} className="list-row last:border-b-0">
                      {to ? (
                        <Link to={to} className="-mx-2 flex min-h-[58px] items-center gap-3 rounded-[14px] px-2 py-2 hover:bg-ground">
                          {inner}
                        </Link>
                      ) : (
                        <div className="flex min-h-[58px] items-center gap-3 py-2">{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="flex items-center gap-2.5 py-2 text-[15px] font-medium text-ink-2">
                <CircleCheck className="size-6 shrink-0 text-go" aria-hidden />
                เรียบร้อยดี
              </p>
            )}
          </section>

          {(years.length > 0 || d.byFaculty.length > 0) && (
            <section aria-labelledby="dash-people" className="card px-5 py-4 sm:px-6">
              <h2 id="dash-people" className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">
                <SectionIcon>
                  <GraduationCap />
                </SectionIcon>
                ชั้นปีและคณะ
              </h2>
              {years.length > 0 && (
                <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(years.length, 5)}, minmax(0, 1fr))` }} aria-label="ชั้นปี">
                  {years.map((x) => (
                    <li key={x.year} className="rounded-[14px] bg-ground px-2 py-2.5 text-center">
                      <span className="num block text-[21px] leading-none font-bold">{fmt(x.members)}</span>
                      <span className="mt-1 block text-[12.5px] text-ink-2">{/^\d+$/.test(x.year) ? `ปี ${x.year}` : x.year}</span>
                    </li>
                  ))}
                </ul>
              )}
              {d.byFaculty.length > 0 && (
                <ul className="mt-2" aria-label="คณะ">
                  {d.byFaculty.map((x) => (
                    <li key={x.facultyTh} className="list-row flex items-center justify-between gap-3 py-2.5 last:border-b-0">
                      <span className="min-w-0 text-[14.5px] break-words text-ink-2">{x.facultyTh}</span>
                      <span className="num shrink-0 text-[15px] font-bold">{fmt(x.members)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>

      {d.recentActivity && d.recentActivity.length > 0 && (
        <section aria-labelledby="dash-activity" className="card px-5 py-4 sm:px-6">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 id="dash-activity" className="flex items-center gap-2.5 text-[17px] font-bold">
              <SectionIcon>
                <History />
              </SectionIcon>
              ล่าสุด
            </h2>
            {can('audit.read') && <SeeAll to="/admin/audit" label="ดูบันทึกการใช้งานทั้งหมด" />}
          </div>
          <ul>
            {d.recentActivity.slice(0, 5).map((a, i) => {
              const ok = a.outcome === 'SUCCESS';
              return (
                <li key={`${a.eventAt}-${i}`} className="list-row flex items-center gap-3 py-2.5 last:border-b-0">
                  <span aria-hidden className={cx('size-2 shrink-0 rounded-full', ok ? 'bg-go' : 'bg-brand')} />
                  <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">
                    {ACTION_LABEL[a.action] ?? AUDIT_ENTITY_LABEL[a.entityType] ?? 'รายการในระบบ'}
                    {!ok && <span className="sr-only"> ({a.outcome === 'DENIED' ? 'ถูกปฏิเสธ' : 'ไม่สำเร็จ'})</span>}
                  </span>
                  <span className="num shrink-0 text-[13px] text-ink-3">{thaiDateTime(a.eventAt)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

/** App-launcher shortcuts: icon first, one or two words under it. */
function QuickLinks() {
  const { can } = useP1();
  const items: { to: string; label: string; icon: LucideIcon; perm: Permission }[] = [
    { to: '/organization/appointments', label: 'แต่งตั้ง', icon: UserPlus, perm: 'appointments.manage' },
    { to: '/core-team', label: 'คณะทำงาน', icon: Users, perm: 'members.read' },
    { to: '/organization/chart', label: 'ผังองค์กร', icon: Network, perm: 'organization.read' },
    { to: '/directory', label: 'รายชื่อ', icon: IdCard, perm: 'directory.read' },
    { to: '/my-profile', label: 'โปรไฟล์', icon: BadgeCheck, perm: 'profile.self.read' },
    { to: '/notifications', label: 'แจ้งเตือน', icon: Bell, perm: 'dashboard.read' },
  ];
  const visible = items.filter((i) => can(i.perm));
  if (!visible.length) return null;
  return (
    <nav aria-label="ทางลัด" className="card px-3 py-4 sm:px-5">
      <ul className="grid grid-cols-3 gap-y-3 min-[420px]:grid-cols-4 sm:grid-cols-6">
        {visible.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="group flex flex-col items-center gap-2 rounded-[16px] px-1 py-1.5 text-center">
              <span
                aria-hidden
                className="grid size-[52px] place-items-center rounded-[16px] bg-ink text-white transition-transform group-hover:-translate-y-0.5 group-active:scale-95 [&_svg]:size-6 [&_svg]:stroke-[2]"
              >
                <Icon />
              </span>
              <span className="text-[13.5px] leading-tight font-semibold text-ink-2 group-hover:text-ink">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
