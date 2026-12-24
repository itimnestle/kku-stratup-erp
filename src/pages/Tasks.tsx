import { ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, errorMessage, patch, post, put } from '../lib/api';
import { relativeDue } from '../lib/format';
import { takeQueryParam } from '../lib/router';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import {
  DEPARTMENT,
  DIVISIONS,
  FIELD,
  LABELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type MemberRef,
  type Task,
  type TaskStatus,
} from '../shared/erp';
import { Avatar, Button, cx, EmptyState, ErrorNote, SelectField, Spinner, TabRow, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm, useToast } from '../ui/Sheet';
import { Status } from '../ui/Card';

const COLUMN_DOT: Record<TaskStatus, string> = {
  todo: 'bg-paper shadow-[inset_0_0_0_2.5px_var(--color-rule)]',
  in_progress: 'bg-paper shadow-[inset_0_0_0_4px_var(--color-brand)]',
  review: 'bg-ink',
  done: 'bg-go',
};

function TaskForm({ task, members, onDone, onCancel }: { task: Task | null; members: MemberRef[]; onDone: () => void; onCancel: () => void }) {
  const { profile, isCommittee } = useSession();
  const confirm = useConfirm();
  const [f, setF] = useState({
    title: task?.title ?? '',
    details: task?.details ?? '',
    division: task?.division ?? profile?.division ?? '',
    assigneeId: task?.assigneeId ?? profile?.userId ?? '',
    dueOn: task?.dueOn ?? '',
    priority: task?.priority ?? 'medium',
    status: task?.status ?? 'todo',
    progress: task?.progress ?? 0,
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const canDelete = task && (isCommittee || task.createdBy === profile?.userId);

  return (
    <SheetForm
      submitLabel={task ? 'บันทึก' : 'เพิ่มงาน'}
      onCancel={onCancel}
      onSubmit={async () => {
        const body = { ...f, assigneeId: f.assigneeId || null, dueOn: f.dueOn || null };
        if (task) await put(`/tasks/${task.id}`, body);
        else await post('/tasks', body);
        onDone();
      }}
      danger={
        canDelete && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบงาน "${task.title}"?`)) return;
              await del(`/tasks/${task.id}`);
              onDone();
            }}
          >
            ลบ
          </Button>
        )
      }
    >
      <TextField label="ชื่องาน" required maxLength={FIELD.TITLE} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="เช่น ทำโปสเตอร์เปิดรับสมัครรุ่นใหม่" />
      <TextArea label="รายละเอียด" maxLength={FIELD.LONG} rows={3} value={f.details} onChange={(e) => set({ details: e.target.value })} />
      <div className="grid grid-cols-2 gap-5">
        <SelectField label="ฝ่าย" required value={f.division} onChange={(e) => set({ division: e.target.value as Task['division'] })} placeholder="เลือกฝ่าย" options={DIVISIONS.map((d) => ({ value: d, label: DEPARTMENT[d].th }))} />
        <SelectField label="ผู้รับผิดชอบ" value={f.assigneeId} onChange={(e) => set({ assigneeId: e.target.value })} placeholder="ยังไม่มอบหมาย" options={members.map((m) => ({ value: m.userId, label: m.displayName }))} />
        <TextField label="กำหนดส่ง" type="date" value={f.dueOn} onChange={(e) => set({ dueOn: e.target.value })} />
        <SelectField label="ความเร่งด่วน" value={f.priority} onChange={(e) => set({ priority: e.target.value as Task['priority'] })} options={TASK_PRIORITIES.map((p) => ({ value: p, label: LABELS.priority[p] }))} />
        <SelectField label="สถานะ" value={f.status} onChange={(e) => set({ status: e.target.value as TaskStatus })} options={TASK_STATUSES.map((s) => ({ value: s, label: LABELS.taskStatus[s] }))} />
        <div>
          <label className="field-label" htmlFor="task-progress">
            ความคืบหน้า <span className="num text-ink">{f.status === 'done' ? 100 : f.progress}%</span>
          </label>
          <input
            id="task-progress"
            type="range"
            min={0}
            max={100}
            step={5}
            value={f.status === 'done' ? 100 : f.progress}
            disabled={f.status === 'done'}
            onChange={(e) => set({ progress: Number(e.target.value) })}
            className="mt-3 w-full accent-brand"
          />
        </div>
      </div>
    </SheetForm>
  );
}

function TaskCard({ task, onOpen, onMove }: { task: Task; onOpen: () => void; onMove: (s: TaskStatus) => void }) {
  const { profile, isCommittee } = useSession();
  const due = task.status !== 'done' ? relativeDue(task.dueOn) : null;
  const canEdit = isCommittee || task.createdBy === profile?.userId || task.assigneeId === profile?.userId;
  const idx = TASK_STATUSES.indexOf(task.status);
  const next = TASK_STATUSES[idx + 1];
  const done = task.status === 'done';

  return (
    <article className="card relative px-4 py-4 transition-shadow hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onOpen}
          className={cx(
            'min-w-0 flex-1 text-left text-[16.5px] leading-snug font-semibold after:absolute after:inset-0 after:rounded-[20px] after:content-[""] focus-visible:outline-none focus-visible:after:outline-[2.5px] focus-visible:after:outline-brand',
            done && 'text-ink-3'
          )}
        >
          {task.title}
        </button>
        {!done && task.priority === 'high' && <Tag tone="brand">ด่วน</Tag>}
      </div>
      <div className="mt-0.5 text-[14px] text-ink-3">
        {DEPARTMENT[task.division].th} · <span className="num">{task.docNo}</span>
      </div>
      {!done && task.progress > 0 && (
        <div className="mt-3 flex items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ground-2" role="img" aria-label={`ความคืบหน้า ${task.progress}%`}>
            <div className="h-full rounded-full bg-ink" style={{ width: `${task.progress}%` }} />
          </div>
          <span className="num text-[13.5px] font-semibold text-ink-2">{task.progress}%</span>
        </div>
      )}
      {done && <Status kind="done" by={task.completedByName} at={task.completedAt} size="sm" className="mt-3" />}
      <div className="mt-3.5 flex items-center gap-2">
        {task.assigneeName ? (
          <span className="flex min-w-0 items-center gap-2">
            <Avatar name={task.assigneeName} size="sm" />
            <span className="truncate text-[14px] text-ink-2">{task.assigneeName}</span>
          </span>
        ) : (
          <span className="text-[14px] text-ink-3">ยังไม่มอบหมาย</span>
        )}
        <span className="flex-1" />
        {due && (
          <Tag tone={due.tone === 'ok' ? 'neutral' : 'brand'} className="num shrink-0">
            {due.text}
          </Tag>
        )}
      </div>
      {canEdit && next && (
        <Button
          size="sm"
          variant={next === 'done' ? 'primary' : 'secondary'}
          onClick={() => onMove(next)}
          className="relative z-10 mt-3 w-full"
          icon={next === 'done' ? <Check /> : <ArrowRight />}
        >
          {next === 'done' ? 'ทำเสร็จแล้ว' : `ย้ายไป ${LABELS.taskStatus[next]}`}
        </Button>
      )}
    </article>
  );
}

export function TasksPage() {
  const { profile } = useSession();
  const toast = useToast();
  const tasks = useResource<Task[]>('/tasks');
  const members = useResource<MemberRef[]>('/members/refs');
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [division, setDivision] = useState('');
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const [mobileCol, setMobileCol] = useState<TaskStatus>('todo');

  useEffect(() => {
    if (takeQueryParam('new')) setEdit('new');
  }, []);

  const all = tasks.data ?? [];
  const mineCount = all.filter((t) => t.assigneeId === profile?.userId && t.status !== 'done').length;
  const visible = useMemo(
    () => all.filter((t) => (scope === 'all' || t.assigneeId === profile?.userId || t.createdBy === profile?.userId) && (!division || t.division === division)),
    [all, scope, division, profile]
  );
  const columns = TASK_STATUSES.map((s) => ({ status: s, items: visible.filter((t) => t.status === s) }));

  const move = async (task: Task, status: TaskStatus) => {
    const progress = status === 'done' ? 100 : status === 'review' ? Math.max(task.progress, 90) : status === 'in_progress' ? Math.max(task.progress, 10) : task.progress;
    tasks.setData(all.map((t) => (t.id === task.id ? { ...t, status, progress } : t)));
    try {
      const next = await patch<Task>(`/tasks/${task.id}/status`, { status, progress });
      tasks.setData((tasks.data ?? all).map((t) => (t.id === next.id ? next : t)));
    } catch (e) {
      toast(errorMessage(e), 'error');
      void tasks.reload();
    }
  };

  return (
    <>
      <PageHeader
        title="งาน"
        description="มอบหมาย ติดตาม และเลื่อนงานไปข้างหน้าทีละขั้น"
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setEdit('new')}>
            เพิ่มงาน
          </Button>
        }
      />
      <PageBody>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <TabRow
            value={scope}
            onChange={setScope}
            tabs={[
              { value: 'mine', label: 'งานของฉัน', count: mineCount },
              { value: 'all', label: 'ทั้งชมรม', count: all.filter((t) => t.status !== 'done').length },
            ]}
          />
          <select
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            aria-label="กรองตามฝ่าย"
            className="input !h-11 w-auto min-w-[190px] !rounded-full !text-[15.5px]"
          >
            <option value="">ทุกฝ่าย</option>
            {DIVISIONS.map((d) => (
              <option key={d} value={d}>
                {DEPARTMENT[d].th}
              </option>
            ))}
          </select>
        </div>

        {tasks.loading && !tasks.data ? (
          <Spinner />
        ) : tasks.error && !tasks.data ? (
          <ErrorNote message={tasks.error} onRetry={tasks.reload} />
        ) : visible.length === 0 ? (
          <EmptyState
            title={scope === 'mine' ? 'ยังไม่มีงานของคุณ' : 'ยังไม่มีงานบนกระดาน'}
            body="เพิ่มงานแล้วมอบหมายให้เพื่อนในฝ่าย ทุกคนจะเห็นความคืบหน้าบนกระดานเดียวกัน"
            action={
              <Button variant="primary" onClick={() => setEdit('new')}>
                เพิ่มงาน
              </Button>
            }
          />
        ) : (
          <>
            {/* Phone: one column at a time */}
            <TabRow
              className="mb-4 md:hidden"
              value={mobileCol}
              onChange={setMobileCol}
              tabs={columns.map((c) => ({ value: c.status, label: LABELS.taskStatus[c.status], count: c.items.length }))}
            />
            <div className="grid gap-4 md:grid-cols-4">
              {columns.map((c) => (
                <section key={c.status} aria-label={LABELS.taskStatus[c.status]} className={cx('min-w-0', mobileCol !== c.status && 'hidden md:block')}>
                  <h2 className="mb-3 hidden items-center gap-2.5 px-1 text-[17px] font-bold md:flex">
                    <span aria-hidden className={cx('size-3.5 rounded-full', COLUMN_DOT[c.status])} />
                    {LABELS.taskStatus[c.status]}
                    <span className="num font-semibold text-ink-3">{c.items.length}</span>
                  </h2>
                  <div className="flex flex-col gap-3">
                    {c.items.map((t) => (
                      <TaskCard key={t.id} task={t} onOpen={() => setEdit(t)} onMove={(s) => move(t, s)} />
                    ))}
                    {c.items.length === 0 && <div className="rounded-[20px] border-2 border-dashed border-rule py-8 text-center text-[15px] text-ink-3">ไม่มีงาน</div>}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </PageBody>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === 'new' ? 'เพิ่มงาน' : 'แก้ไขงาน'}>
        {edit && (
          <TaskForm
            task={edit === 'new' ? null : edit}
            members={members.data ?? []}
            onCancel={() => setEdit(null)}
            onDone={() => {
              setEdit(null);
              void tasks.reload();
            }}
          />
        )}
      </Sheet>
    </>
  );
}
