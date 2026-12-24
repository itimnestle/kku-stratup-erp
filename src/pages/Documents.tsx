import { ExternalLink, FileText, FolderOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, post, put } from '../lib/api';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { AUDIENCES, DOC_CATEGORIES, FIELD, LABELS, type DocumentLink } from '../shared/erp';
import { Button, EmptyState, ErrorNote, IconButton, Picto, SectionHead, SelectField, Spinner, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm } from '../ui/Sheet';

function DocForm({ doc, onDone, onCancel }: { doc: DocumentLink | null; onDone: (list: DocumentLink[]) => void; onCancel: () => void }) {
  const confirm = useConfirm();
  const [f, setF] = useState({
    title: doc?.title ?? '',
    category: doc?.category ?? 'แบบฟอร์ม',
    url: doc?.url ?? '',
    description: doc?.description ?? '',
    audience: doc?.audience ?? 'all',
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <SheetForm
      submitLabel={doc ? 'บันทึก' : 'เพิ่มเอกสาร'}
      onCancel={onCancel}
      onSubmit={async () => onDone(doc ? await put<DocumentLink[]>(`/documents/${doc.id}`, f) : await post<DocumentLink[]>('/documents', f))}
      danger={
        doc && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบ "${doc.title}" ออกจากรายการเอกสาร?`)) return;
              onDone(await del<DocumentLink[]>(`/documents/${doc.id}`));
            }}
          >
            ลบ
          </Button>
        )
      }
    >
      <TextField label="ชื่อเอกสาร" required maxLength={FIELD.TITLE} value={f.title} onChange={(e) => set({ title: e.target.value })} />
      <TextField label="ลิงก์" required type="url" maxLength={FIELD.URL} value={f.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://drive.google.com/..." />
      <div className="grid grid-cols-2 gap-5">
        <SelectField label="หมวด" value={f.category} onChange={(e) => set({ category: e.target.value as DocumentLink['category'] })} options={DOC_CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <SelectField label="ใครเห็นได้" value={f.audience} onChange={(e) => set({ audience: e.target.value as DocumentLink['audience'] })} options={AUDIENCES.map((a) => ({ value: a, label: LABELS.audience[a] }))} />
      </div>
      <TextArea label="คำอธิบาย" maxLength={FIELD.NOTE} rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} />
    </SheetForm>
  );
}

export function DocumentsPage() {
  const { isCommittee } = useSession();
  const { data, error, loading, reload, setData } = useResource<DocumentLink[]>('/documents');
  const [edit, setEdit] = useState<DocumentLink | 'new' | null>(null);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const docs = (data ?? []).filter((d) => !needle || d.title.toLowerCase().includes(needle) || (d.description ?? '').toLowerCase().includes(needle));
  const folders = DOC_CATEGORIES.map((c) => ({ c, items: docs.filter((d) => d.category === c) })).filter((f) => f.items.length);

  return (
    <>
      <PageHeader
        title="เอกสาร"
        description="ลิงก์แบบฟอร์ม ระเบียบ รายงานการประชุม และไฟล์โครงการของชมรม"
        actions={
          isCommittee && (
            <Button variant="primary" icon={<Plus />} onClick={() => setEdit('new')}>
              เพิ่มเอกสาร
            </Button>
          )
        }
      />
      <PageBody className="max-w-[960px]">
        {loading && !data ? (
          <Spinner />
        ) : error && !data ? (
          <ErrorNote message={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            icon={<FolderOpen />}
            title="ยังไม่มีเอกสาร"
            body="เก็บลิงก์เอกสารสำคัญไว้ที่เดียว สมาชิกใหม่จะหาแบบฟอร์มเจอโดยไม่ต้องถามในกลุ่ม"
            action={
              isCommittee && (
                <Button variant="primary" onClick={() => setEdit('new')}>
                  เพิ่มเอกสารแรก
                </Button>
              )
            }
          />
        ) : (
          <>
            <label className="card mb-7 flex items-center gap-3 px-4">
              <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
              <span className="sr-only">ค้นหาเอกสาร</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาเอกสาร" className="h-13 w-full bg-transparent text-[16.5px] text-ink outline-none placeholder:text-ink-3" />
            </label>
            {folders.length === 0 ? (
              <EmptyState title="ไม่พบเอกสารที่ค้นหา" />
            ) : (
              <div className="flex flex-col gap-8">
                {folders.map(({ c, items }) => (
                  <section key={c} aria-labelledby={`folder-${c}`}>
                    <SectionHead id={`folder-${c}`} title={<>{c} <span className="num text-[16px] font-semibold text-ink-3">{items.length}</span></>} />
                    <ul className="card overflow-hidden">
                      {items.map((d) => (
                        <li key={d.id} className="list-row flex items-center gap-2 pr-3">
                          <a href={d.url} target="_blank" rel="noreferrer" className="group flex min-h-[72px] min-w-0 flex-1 items-center gap-3.5 py-3.5 pl-5">
                            <Picto tone="soft">
                              <FileText />
                            </Picto>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 text-[16.5px] font-semibold">
                                <span className="truncate group-hover:underline">{d.title}</span>
                                <ExternalLink className="size-4 shrink-0 text-ink-3" aria-hidden />
                              </span>
                              {d.description && <span className="block truncate text-[14.5px] text-ink-3">{d.description}</span>}
                            </span>
                          </a>
                          {d.audience === 'committee' && <Tag>กรรมการ</Tag>}
                          {isCommittee && (
                            <IconButton label={`แก้ไข ${d.title}`} onClick={() => setEdit(d)}>
                              <Pencil />
                            </IconButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </PageBody>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === 'new' ? 'เพิ่มเอกสาร' : 'แก้ไขเอกสาร'}>
        {edit && (
          <DocForm
            doc={edit === 'new' ? null : edit}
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
