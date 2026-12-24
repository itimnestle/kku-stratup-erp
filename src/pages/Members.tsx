import { ChevronRight, Search, UserPlus } from 'lucide-react';
import { CoreTeam } from './CoreTeam';
import { useMemo, useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { errorMessage, patch, post } from '../lib/api';
import { dateTH } from '../lib/format';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { DEPARTMENT, DIVISIONS, LABELS, POSITIONS, ROLES, TIERS, departmentLabel, positionOf, type Division, type Profile } from '../shared/erp';
import { Avatar, EmptyState, ErrorNote, Field, SelectField, Spinner, TabRow, Tag } from '../ui/primitives';
import { Sheet, SheetForm, useToast } from '../ui/Sheet';
import { ActionButton, Card, Status } from '../ui/Card';

function ApplicantCard({ p, onDone }: { p: Profile; onDone: (next: Profile) => void }) {
  const toast = useToast();
  const { profile } = useSession();
  const [decided, setDecided] = useState<'active' | 'rejected' | null>(null);
  const decide = async (decision: 'approve' | 'reject') => {
    try {
      const next = await post<Profile>(`/members/${p.userId}/decision`, { decision });
      setDecided(decision === 'approve' ? 'active' : 'rejected');
      window.setTimeout(() => onDone(next), 1200);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  return (
    <Card
      className="animate-rise"
      icon={<UserPlus />}
      title={p.displayName}
      meta={`สมัครเมื่อ ${dateTH(p.createdAt)}`}
      status={decided ? <Status kind={decided} by={profile?.displayName} at={new Date().toISOString()} fresh /> : undefined}
      footer={
        !decided && (
          <div className="grid w-full grid-cols-2 gap-2.5">
            <ActionButton kind="active" label="รับเข้าชมรม" onPress={() => decide('approve')} />
            <ActionButton kind="rejected" label="ไม่ผ่าน" onPress={() => decide('reject')} />
          </div>
        )
      }
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Field label="รหัสนักศึกษา">{p.studentId}</Field>
        <Field label="คณะ">{p.faculty}</Field>
        <Field label="ชั้นปี">{p.yearLevel ? `ปี ${p.yearLevel}` : null}</Field>
        <Field label="ฝ่ายที่สนใจ">{departmentLabel(p.division)}</Field>
      </div>
      {p.motivation ? (
        <div className="mt-4 rounded-[14px] bg-ground px-4 py-3">
          <div className="text-[14px] text-ink-3">ทำไมอยากเข้าชมรม</div>
          <p className="mt-0.5 line-clamp-4 text-[15.5px] whitespace-pre-line">{p.motivation}</p>
        </div>
      ) : (
        <p className="mt-3 text-[14.5px] text-ink-3">ผู้สมัครยังไม่ได้กรอกเหตุผล</p>
      )}
    </Card>
  );
}

function MemberCard({ p, onSaved, onCancel }: { p: Profile; onSaved: (next: Profile) => void; onCancel: () => void }) {
  const { isCommittee, isAdmin, profile } = useSession();
  const [f, setF] = useState({
    status: p.status,
    division: (p.division ?? '') as Division | '',
    position: p.position ?? '',
    role: p.role,
  });
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));
  const positionDepartment = positionOf(f.position)?.department ?? null;

  const card = (
    <div className="rounded-[20px] bg-ground">
      <div className="flex items-center gap-3.5 px-5 pt-5">
        <Avatar name={p.displayName} size="lg" />
        <div className="min-w-0">
          <div className="truncate text-[20px] font-bold">{p.displayName}</div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Tag tone="dark">{LABELS.role[p.role]}</Tag>
            <Tag tone={p.status === 'active' ? 'go' : 'neutral'}>{LABELS.status[p.status]}</Tag>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-4 px-5 pt-5 pb-5">
        <Field label="รหัสนักศึกษา">{p.studentId}</Field>
        <Field label="คณะ / ชั้นปี">{[p.faculty, p.yearLevel ? `ปี ${p.yearLevel}` : null].filter(Boolean).join(' · ')}</Field>
        <Field label="ฝ่าย">{departmentLabel(p.division)}</Field>
        <Field label="ตำแหน่ง">
          {positionOf(p.position) && (
            <>
              {positionOf(p.position)!.th}
              <span className="block text-[13.5px] font-normal text-ink-3">{positionOf(p.position)!.en}</span>
            </>
          )}
        </Field>
        {isCommittee && (
          <>
            <Field label="อีเมล">{p.email}</Field>
            <Field label="เบอร์โทร">{p.phone}</Field>
            <Field label="LINE ID">{p.lineId}</Field>
            <Field label="รับเข้าโดย">{p.approvedByName ? `${p.approvedByName} · ${dateTH(p.approvedAt)}` : null}</Field>
          </>
        )}
      </div>
    </div>
  );

  if (!isCommittee || p.status === 'pending') return card;

  return (
    <SheetForm
      onCancel={onCancel}
      onSubmit={async () => {
        const body: Record<string, unknown> = { division: f.division || null, position: f.position || null };
        if (f.status !== p.status && ['active', 'alumni', 'inactive'].includes(f.status)) body.status = f.status;
        if (isAdmin && f.role !== p.role) body.role = f.role;
        onSaved(await patch<Profile>(`/members/${p.userId}`, body));
      }}
    >
      {card}
      <div className="grid grid-cols-2 gap-5">
        <SelectField
          label="ตำแหน่งในคณะทำงาน"
          className="col-span-2"
          value={f.position}
          onChange={(e) => {
            const department = positionOf(e.target.value)?.department;
            set({ position: e.target.value, ...(department ? { division: department } : {}) });
          }}
          placeholder="ไม่มีตำแหน่ง"
          options={POSITIONS.map((pos) => {
            const tier = TIERS.find((t) => t.key === pos.tier)!;
            return { value: pos.key, label: `${pos.th} · ${pos.en}`, group: `${tier.th} · ${tier.en}` };
          })}
        />
        <SelectField
          label="ฝ่าย"
          hint={positionDepartment ? 'กำหนดตามตำแหน่ง' : undefined}
          disabled={Boolean(positionDepartment)}
          value={f.division}
          onChange={(e) => set({ division: e.target.value as Division | '' })}
          placeholder="ไม่ระบุ"
          options={DIVISIONS.map((d) => ({ value: d, label: DEPARTMENT[d].th }))}
        />
        <SelectField
          label="สถานะสมาชิกภาพ"
          value={f.status}
          disabled={p.userId === profile?.userId || p.status === 'rejected'}
          onChange={(e) => set({ status: e.target.value as Profile['status'] })}
          options={(['active', 'alumni', 'inactive'] as const).map((s) => ({ value: s, label: LABELS.status[s] }))}
        />
        {isAdmin && (
          <SelectField label="บทบาทในระบบ" value={f.role} onChange={(e) => set({ role: e.target.value as Profile['role'] })} options={ROLES.map((r) => ({ value: r, label: LABELS.role[r] }))} />
        )}
      </div>
    </SheetForm>
  );
}

type Tab = 'pending' | 'core' | 'active' | 'former' | 'rejected';

export function MembersPage() {
  const { isCommittee } = useSession();
  const { data, error, loading, reload, setData } = useResource<Profile[]>('/members');
  const [tab, setTab] = useState<Tab>(isCommittee ? 'pending' : 'core');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Profile | null>(null);

  const all = data ?? [];
  const groups = useMemo(
    () => ({
      pending: all.filter((p) => p.status === 'pending'),
      core: all.filter((p) => p.status === 'active' && p.position),
      active: all.filter((p) => p.status === 'active'),
      former: all.filter((p) => p.status === 'alumni' || p.status === 'inactive'),
      rejected: all.filter((p) => p.status === 'rejected'),
    }),
    [all]
  );
  const effectiveTab: Tab = isCommittee
    ? tab === 'pending' && groups.pending.length === 0 && data
      ? 'core'
      : tab
    : tab === 'core'
      ? 'core'
      : 'active';
  const needle = q.trim().toLowerCase();
  const rows = groups[effectiveTab].filter(
    (p) => !needle || p.displayName.toLowerCase().includes(needle) || (p.studentId ?? '').includes(needle) || (p.faculty ?? '').toLowerCase().includes(needle)
  );
  const replace = (next: Profile) => setData(all.map((p) => (p.userId === next.userId ? next : p)));

  return (
    <>
      <PageHeader
        title="สมาชิก"
        description={isCommittee ? 'ใบสมัครที่รอพิจารณา คณะทำงาน และรายชื่อสมาชิกทั้งหมด' : 'คณะทำงานหลักและรายชื่อสมาชิกชมรมปัจจุบัน'}
      />
      <PageBody>
        <TabRow
          className="mb-5"
          value={effectiveTab}
          onChange={setTab}
          tabs={
            isCommittee
              ? [
                  { value: 'pending', label: 'ใบสมัคร', count: groups.pending.length },
                  { value: 'core', label: 'คณะทำงาน', count: groups.core.length },
                  { value: 'active', label: 'สมาชิกปัจจุบัน', count: groups.active.length },
                  { value: 'former', label: 'ศิษย์เก่า / พัก', count: groups.former.length },
                  { value: 'rejected', label: 'ไม่ผ่าน', count: groups.rejected.length },
                ]
              : [
                  { value: 'core', label: 'คณะทำงาน', count: groups.core.length },
                  { value: 'active', label: 'สมาชิกทั้งหมด', count: groups.active.length },
                ]
          }
        />
        {loading && !data ? (
          <Spinner />
        ) : error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : effectiveTab === 'core' ? (
          <CoreTeam members={groups.active} onOpen={setOpen} />
        ) : effectiveTab === 'pending' ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {groups.pending.map((p) => (
              <ApplicantCard key={p.userId} p={p} onDone={replace} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <label className="card flex items-center gap-3 px-4">
              <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
              <span className="sr-only">ค้นหาสมาชิก</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ค้นหาชื่อ รหัสนักศึกษา หรือคณะ"
                className="h-13 w-full bg-transparent text-[16.5px] text-ink outline-none placeholder:text-ink-3"
              />
            </label>
            {rows.length === 0 ? (
              <EmptyState title={needle ? 'ไม่พบสมาชิกที่ค้นหา' : 'ยังไม่มีรายชื่อในหมวดนี้'} />
            ) : (
              <div className="card overflow-hidden">
                <div className="hidden grid-cols-[minmax(0,1.6fr)_120px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b-[1.5px] border-rule-soft px-5 py-3 text-[14px] font-semibold text-ink-3 lg:grid">
                  <span>ชื่อ-นามสกุล</span>
                  <span>รหัส</span>
                  <span>คณะ / ปี</span>
                  <span>ฝ่าย</span>
                  <span>ตำแหน่ง</span>
                </div>
                <ul>
                  {rows.map((p) => (
                    <li key={p.userId} className="list-row">
                      <button
                        type="button"
                        onClick={() => setOpen(p)}
                        className="grid min-h-[68px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3 text-left transition-colors hover:bg-ground/60 lg:grid-cols-[minmax(0,1.6fr)_120px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar name={p.displayName} />
                          <span className="min-w-0">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[16px] font-semibold">{p.displayName}</span>
                              {p.role !== 'member' && <Tag tone="dark">{LABELS.role[p.role]}</Tag>}
                            </span>
                            <span className="block truncate text-[14px] text-ink-3 lg:hidden">
                              {[positionOf(p.position)?.th ?? departmentLabel(p.division), p.faculty].filter(Boolean).join(' · ') || '—'}
                            </span>
                          </span>
                        </span>
                        <span className="num hidden text-[15px] text-ink-2 lg:block">{p.studentId ?? '—'}</span>
                        <span className="hidden truncate text-[15px] text-ink-2 lg:block">{[p.faculty, p.yearLevel ? `ปี ${p.yearLevel}` : null].filter(Boolean).join(' · ') || '—'}</span>
                        <span className="hidden truncate text-[15px] text-ink-2 lg:block">{departmentLabel(p.division) ?? '—'}</span>
                        <span className="hidden truncate text-[15px] text-ink-2 lg:block">{positionOf(p.position)?.th ?? '—'}</span>
                        <ChevronRight className="size-5 text-ink-3 lg:hidden" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {isCommittee && effectiveTab === 'pending' && groups.pending.length === 0 && (
          <EmptyState icon={<UserPlus />} title="ไม่มีใบสมัครรอพิจารณา" />
        )}
      </PageBody>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title="ข้อมูลสมาชิก">
        {open && (
          <MemberCard
            p={open}
            onCancel={() => setOpen(null)}
            onSaved={(next) => {
              replace(next);
              setOpen(null);
            }}
          />
        )}
      </Sheet>
    </>
  );
}
