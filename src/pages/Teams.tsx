import { ExternalLink, Plus, Rocket, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, post, put } from '../lib/api';
import { dateTH } from '../lib/format';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { FIELD, LABELS, TEAM_CATEGORIES, TEAM_STAGES, type MemberRef, type Team, type TeamStage } from '../shared/erp';
import { Avatar, Button, cx, EmptyState, ErrorNote, IconButton, SectionHead, SelectField, Spinner, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm } from '../ui/Sheet';

function TeamForm({ team, members, onDone, onCancel }: { team: Team | null; members: MemberRef[]; onDone: () => void; onCancel: () => void }) {
  const { isCommittee } = useSession();
  const confirm = useConfirm();
  const [f, setF] = useState({
    name: team?.name ?? '',
    tagline: team?.tagline ?? '',
    description: team?.description ?? '',
    category: team?.category ?? '',
    stage: team?.stage ?? 'idea',
    demoUrl: team?.demoUrl ?? '',
    milestone: team?.milestone ?? '',
  });
  const [crew, setCrew] = useState(team?.members.map((m) => ({ userId: m.userId, role: m.role ?? '' })) ?? []);
  const [pick, setPick] = useState('');
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? team?.members.find((m) => m.userId === id)?.displayName ?? '—';

  return (
    <SheetForm
      submitLabel={team ? 'บันทึก' : 'เพิ่มทีม'}
      onCancel={onCancel}
      onSubmit={async () => {
        const body = { ...f, members: crew };
        if (team) await put(`/teams/${team.id}`, body);
        else await post('/teams', body);
        onDone();
      }}
      danger={
        team &&
        isCommittee && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบทีม "${team.name}"?`)) return;
              await del(`/teams/${team.id}`);
              onDone();
            }}
          >
            ลบ
          </Button>
        )
      }
    >
      <TextField label="ชื่อทีม / สตาร์ทอัพ" required maxLength={FIELD.NAME} value={f.name} onChange={(e) => set({ name: e.target.value })} />
      <TextField label="แก้ปัญหาอะไร (หนึ่งประโยค)" maxLength={220} value={f.tagline} onChange={(e) => set({ tagline: e.target.value })} />
      <div className="grid grid-cols-2 gap-5">
        <SelectField label="หมวด" required value={f.category} onChange={(e) => set({ category: e.target.value as Team['category'] })} placeholder="เลือก" options={TEAM_CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <SelectField label="ขั้น" value={f.stage} onChange={(e) => set({ stage: e.target.value as TeamStage })} options={TEAM_STAGES.map((s) => ({ value: s, label: LABELS.stage[s] }))} />
      </div>
      <TextField label="ก้าวต่อไป / เป้าหมายถัดไป" maxLength={200} value={f.milestone} onChange={(e) => set({ milestone: e.target.value })} placeholder="เช่น สัมภาษณ์เกษตรกร 20 รายก่อนสิ้นเดือน" />
      <TextField label="ลิงก์เดโม / เพจ" type="url" maxLength={FIELD.URL} value={f.demoUrl} onChange={(e) => set({ demoUrl: e.target.value })} />
      <TextArea label="รายละเอียด" maxLength={1500} rows={4} value={f.description} onChange={(e) => set({ description: e.target.value })} />

      <fieldset>
        <legend className="field-label">สมาชิกทีม</legend>
        <ul className="mt-2 flex flex-col gap-2">
          {crew.map((m, i) => (
            <li key={m.userId} className="flex items-center gap-2">
              <Avatar name={nameOf(m.userId)} size="sm" />
              <span className="w-32 shrink-0 truncate text-[15px] font-semibold">{nameOf(m.userId)}</span>
              <input
                value={m.role}
                maxLength={FIELD.SHORT}
                onChange={(e) => setCrew((c) => c.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                placeholder="บทบาท เช่น CEO, Dev"
                aria-label={`บทบาทของ ${nameOf(m.userId)}`}
                className="input min-w-0 flex-1 !h-11"
              />
              <IconButton label={`เอา ${nameOf(m.userId)} ออก`} onClick={() => setCrew((c) => c.filter((_, j) => j !== i))} >
                <X />
              </IconButton>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <select value={pick} onChange={(e) => setPick(e.target.value)} className="input min-w-0 flex-1" aria-label="เลือกสมาชิกเข้าทีม">
            <option value="">เลือกสมาชิกเข้าทีม</option>
            {members
              .filter((m) => !crew.some((c) => c.userId === m.userId))
              .map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName}
                </option>
              ))}
          </select>
          <Button
            disabled={!pick}
            onClick={() => {
              setCrew((c) => [...c, { userId: pick, role: '' }]);
              setPick('');
            }}
          >
            เพิ่ม
          </Button>
        </div>
      </fieldset>
    </SheetForm>
  );
}

function TeamCard({ team, canEdit, onOpen }: { team: Team; canEdit: boolean; onOpen: () => void }) {
  return (
    <article className="card flex flex-col overflow-hidden">
      <button type="button" onClick={onOpen} disabled={!canEdit} className="block w-full flex-1 px-5 pt-5 pb-4 text-left enabled:hover:bg-ground/50">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[18px] leading-snug font-bold">{team.name}</h3>
          <Tag>{team.category}</Tag>
        </div>
        {team.tagline && <p className="mt-1 line-clamp-2 text-[15.5px] text-ink-2">{team.tagline}</p>}
        {team.milestone && (
          <p className="mt-3 rounded-[12px] bg-ground px-3.5 py-2.5 text-[14.5px]">
            <span className="text-ink-3">ก้าวต่อไป </span>
            <span className="font-medium">{team.milestone}</span>
          </p>
        )}
      </button>
      <div className="flex items-center gap-2.5 border-t-[1.5px] border-rule-soft px-5 py-3">
        <div className="flex -space-x-2">
          {team.members.slice(0, 5).map((m) => (
            <span key={m.userId} title={`${m.displayName}${m.role ? ` · ${m.role}` : ''}`} className="rounded-full ring-2 ring-paper">
              <Avatar name={m.displayName} size="sm" />
            </span>
          ))}
        </div>
        <span className="text-[14px] text-ink-3">{team.members.length ? `${team.members.length} คน` : 'ยังไม่มีสมาชิก'}</span>
        <span className="flex-1" />
        {team.demoUrl && (
          <a href={team.demoUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-1.5 text-[15px] font-semibold text-ink underline">
            เดโม <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </div>
    </article>
  );
}

export function TeamsPage() {
  const { isCommittee, profile } = useSession();
  const teams = useResource<Team[]>('/teams');
  const members = useResource<MemberRef[]>('/members/refs');
  const [edit, setEdit] = useState<Team | 'new' | null>(null);
  const all = teams.data ?? [];

  return (
    <>
      <PageHeader
        title="ทีมสตาร์ทอัพ"
        description="ทีมที่ชมรมบ่มเพาะ เรียงตามขั้นจากไอเดียจนได้ทุน"
        actions={
          isCommittee && (
            <Button variant="primary" icon={<Plus />} onClick={() => setEdit('new')}>
              เพิ่มทีม
            </Button>
          )
        }
      />
      <PageBody>
        {teams.loading && !teams.data ? (
          <Spinner />
        ) : teams.error && !teams.data ? (
          <ErrorNote message={teams.error} onRetry={teams.reload} />
        ) : all.length === 0 ? (
          <EmptyState
            icon={<Rocket />}
            title="ยังไม่มีทีมในระบบ"
            body="เพิ่มทีมที่ชมรมดูแล แล้วเลื่อนขั้นเมื่อทีมไปถึงเป้าหมาย"
            action={
              isCommittee && (
                <Button variant="primary" onClick={() => setEdit('new')}>
                  เพิ่มทีมแรก
                </Button>
              )
            }
          />
        ) : (
          <div className="flex flex-col gap-8">
            <ol className="card grid grid-cols-5 px-2 py-4" aria-label="จำนวนทีมในแต่ละขั้น">
              {TEAM_STAGES.map((stage, i) => {
                const n = all.filter((t) => t.stage === stage).length;
                return (
                  <li key={stage} className="relative flex flex-col items-center gap-1 px-1 text-center">
                    {i > 0 && <span aria-hidden className="absolute top-[17px] right-1/2 h-1 w-full rounded-full bg-ground-2" />}
                    <span className={cx('num relative z-[1] grid size-9 place-items-center rounded-full text-[16px] font-bold', n ? 'bg-ink text-white' : 'bg-paper text-ink-3 shadow-[inset_0_0_0_2.5px_var(--color-rule)]')}>{n}</span>
                    <span className="text-[13.5px] leading-tight font-semibold sm:text-[15px]">{LABELS.stage[stage]}</span>
                  </li>
                );
              })}
            </ol>
            {TEAM_STAGES.map((stage, i) => {
              const items = all.filter((t) => t.stage === stage);
              if (!items.length) return null;
              return (
                <section key={stage} aria-labelledby={`stage-${stage}`}>
                  <SectionHead id={`stage-${stage}`} title={<><span className="num text-ink-3">{i + 1}.</span> {LABELS.stage[stage]} <span className="num text-[16px] font-semibold text-ink-3">{items.length}</span></>} />
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((t) => (
                      <TeamCard key={t.id} team={t} canEdit={isCommittee || t.members.some((m) => m.userId === profile?.userId)} onOpen={() => setEdit(t)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
        {all.length > 0 && <p className="mt-6 text-[14px] text-ink-3">อัปเดตล่าสุด {dateTH(all[0].updatedAt)}</p>}
      </PageBody>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === 'new' ? 'เพิ่มทีมสตาร์ทอัพ' : 'แก้ไขทีม'} wide>
        {edit && (
          <TeamForm
            team={edit === 'new' ? null : edit}
            members={members.data ?? []}
            onCancel={() => setEdit(null)}
            onDone={() => {
              setEdit(null);
              void teams.reload();
            }}
          />
        )}
      </Sheet>
    </>
  );
}
