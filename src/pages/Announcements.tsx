import { Megaphone, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, post, put } from '../lib/api';
import { dateTH } from '../lib/format';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { ANNOUNCEMENT_CATEGORIES, AUDIENCES, FIELD, LABELS, type Announcement } from '../shared/erp';
import { Button, Checkbox, cx, EmptyState, ErrorNote, IconButton, SelectField, Spinner, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm } from '../ui/Sheet';

function AnnouncementForm({ item, onDone, onCancel }: { item: Announcement | null; onDone: (list: Announcement[]) => void; onCancel: () => void }) {
  const confirm = useConfirm();
  const [f, setF] = useState({
    title: item?.title ?? '',
    body: item?.body ?? '',
    category: item?.category ?? 'ทั่วไป',
    audience: item?.audience ?? 'all',
    isPinned: item?.isPinned ?? false,
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <SheetForm
      submitLabel={item ? 'บันทึก' : 'ประกาศ'}
      onCancel={onCancel}
      onSubmit={async () => onDone(item ? await put<Announcement[]>(`/announcements/${item.id}`, f) : await post<Announcement[]>('/announcements', f))}
      danger={
        item && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบประกาศ "${item.title}"?`)) return;
              onDone(await del<Announcement[]>(`/announcements/${item.id}`));
            }}
          >
            ลบ
          </Button>
        )
      }
    >
      <TextField label="เรื่อง" required maxLength={FIELD.TITLE} value={f.title} onChange={(e) => set({ title: e.target.value })} />
      <div className="grid grid-cols-2 gap-5">
        <SelectField label="หมวด" value={f.category} onChange={(e) => set({ category: e.target.value as Announcement['category'] })} options={ANNOUNCEMENT_CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <SelectField label="ถึง" value={f.audience} onChange={(e) => set({ audience: e.target.value as Announcement['audience'] })} options={AUDIENCES.map((a) => ({ value: a, label: a === 'all' ? 'สมาชิกทุกคน' : 'กรรมการบริหาร' }))} />
      </div>
      <TextArea label="ข้อความ" required maxLength={FIELD.BODY} rows={9} value={f.body} onChange={(e) => set({ body: e.target.value })} />
      <Checkbox label="ปักหมุดไว้บนสุด" checked={f.isPinned} onChange={(v) => set({ isPinned: v })} />
    </SheetForm>
  );
}

/** One announcement: what, for whom, who said it. */
function Notice({ n, onEdit }: { n: Announcement; onEdit?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const long = n.body.length > 280;
  const urgent = n.category === 'ด่วน';
  return (
    <article className={cx('card px-5 py-5', urgent && 'shadow-[inset_4px_0_0_var(--color-brand),var(--shadow-panel)]')}>
      <div className="flex flex-wrap items-center gap-2">
        {n.isPinned && (
          <Tag tone="dark">
            <Pin aria-hidden />
            ปักหมุด
          </Tag>
        )}
        <Tag tone={urgent ? 'brand' : 'neutral'}>{n.category}</Tag>
        {n.audience === 'committee' && <Tag>{LABELS.audience.committee}</Tag>}
        <span className="flex-1" />
        {onEdit && (
          <IconButton label={`แก้ไข ${n.title}`} onClick={onEdit} className="-my-2 -mr-2">
            <Pencil />
          </IconButton>
        )}
      </div>
      <h2 className="mt-3 text-[20px] leading-snug font-bold">{n.title}</h2>
      <p className="mt-1 text-[14.5px] text-ink-3">
        {n.authorName} · {dateTH(n.createdAt)} · ถึง{n.audience === 'all' ? 'สมาชิกทุกคน' : 'กรรมการบริหาร'}
      </p>
      <p className={cx('mt-3 max-w-[68ch] text-[16px] leading-[1.75] whitespace-pre-line text-ink', long && !expanded && 'line-clamp-5')}>{n.body}</p>
      {long && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-2 h-11 text-[15.5px] font-semibold text-brand-ink underline">
          {expanded ? 'ย่อ' : 'อ่านต่อ'}
        </button>
      )}
    </article>
  );
}

export function AnnouncementsPage() {
  const { isCommittee } = useSession();
  const { data, error, loading, reload, setData } = useResource<Announcement[]>('/announcements');
  const [edit, setEdit] = useState<Announcement | 'new' | null>(null);

  return (
    <>
      <PageHeader
        title="ประกาศ"
        description="ข่าวสารถึงสมาชิกและกรรมการ ประกาศที่ปักหมุดจะอยู่บนสุด"
        actions={
          isCommittee && (
            <Button variant="primary" icon={<Plus />} onClick={() => setEdit('new')}>
              เขียนประกาศ
            </Button>
          )
        }
      />
      <PageBody className="max-w-[880px]">
        {loading && !data ? (
          <Spinner />
        ) : error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            icon={<Megaphone />}
            title="ยังไม่มีประกาศ"
            action={
              isCommittee && (
                <Button variant="primary" onClick={() => setEdit('new')}>
                  เขียนประกาศแรก
                </Button>
              )
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            {data.map((n) => (
              <Notice key={n.id} n={n} onEdit={isCommittee ? () => setEdit(n) : undefined} />
            ))}
          </div>
        )}
      </PageBody>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === 'new' ? 'เขียนประกาศ' : 'แก้ไขประกาศ'} wide>
        {edit && (
          <AnnouncementForm
            item={edit === 'new' ? null : edit}
            onCancel={() => setEdit(null)}
            onDone={(list) => {
              setData(list);
              setEdit(null);
            }}
          />
        )}
      </Sheet>
    </>
  );
}
