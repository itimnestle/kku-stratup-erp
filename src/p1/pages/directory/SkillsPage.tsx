import { ChevronRight, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from '../../../lib/router';
import { Button, Checkbox, IconButton, SelectField, Tag, TextArea, TextField } from '../../../ui/primitives';
import { Sheet, SheetForm, useToast } from '../../../ui/Sheet';
import { fieldErrorsOf, patch, post } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import { Forbidden, Loadable } from '../../ui';
import type { SkillCatalog, SkillCategory, SkillItem } from './types';

type Editing =
  | { kind: 'category'; item: SkillCategory | null }
  | { kind: 'skill'; item: SkillItem | null; categoryId?: string }
  | null;

export function SkillsPage() {
  const { canAny, can } = useP1();
  const [showInactive, setShowInactive] = useState(false);
  const allowed = canAny('directory.read', 'skills.catalog.manage');
  // Inactive entries are only interesting to people who maintain the catalog.
  const res = useV1<SkillCatalog>(allowed ? (can('skills.catalog.manage') ? '/skills?all=1' : '/skills') : null);
  const [editing, setEditing] = useState<Editing>(null);
  const data = res.data;
  const manage = Boolean(data?.canManage);
  const linkable = can('directory.read');

  if (!allowed) {
    return (
      <>
        <PageHeader title="ทักษะ" />
        <PageBody>
          <Forbidden />
        </PageBody>
      </>
    );
  }

  const categories = (data?.categories ?? []).filter((c) => showInactive || c.isActive);
  const skillsOf = (catId: string) => (data?.skills ?? []).filter((s) => s.categoryId === catId && (showInactive || s.isActive));
  const hasInactive = Boolean(data && (data.categories.some((c) => !c.isActive) || data.skills.some((s) => !s.isActive)));

  return (
    <>
      <PageHeader
        title="ทักษะ"
        description="รายการทักษะที่สมาชิกเลือกใส่ในโปรไฟล์ได้ ตัวเลขคือจำนวนสมาชิกที่เปิดให้เห็นทักษะนั้นในสมุดรายชื่อ"
        actions={
          manage ? (
            <>
              <Button icon={<Plus />} onClick={() => setEditing({ kind: 'category', item: null })}>
                เพิ่มหมวด
              </Button>
              <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ kind: 'skill', item: null })}>
                เพิ่มทักษะ
              </Button>
            </>
          ) : undefined
        }
      />
      <PageBody>
        <Loadable
          loading={res.loading && !data}
          error={res.error}
          status={res.status}
          onRetry={() => void res.reload()}
          empty={{
            when: Boolean(data) && categories.length === 0,
            title: 'ยังไม่มีหมวดทักษะ',
            body: manage ? 'เริ่มจากเพิ่มหมวด แล้วจึงเพิ่มทักษะในหมวดนั้น' : 'ผู้ดูแลข้อมูลหลักยังไม่ได้เพิ่มรายการทักษะ',
          }}
        >
          {manage && hasInactive && (
            <div className="mb-3 px-1">
              <Checkbox label="แสดงรายการที่ปิดใช้งานแล้ว" checked={showInactive} onChange={setShowInactive} />
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {categories.map((cat) => {
              const skills = skillsOf(cat.id);
              return (
                <section key={cat.id} className="card px-4 py-4 sm:px-5" aria-labelledby={`cat-${cat.id}`}>
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 id={`cat-${cat.id}`} className="text-[18px] font-bold">
                        {cat.nameTh}
                      </h2>
                      <p className="text-[14px] text-ink-3">
                        {cat.nameEn}
                        {manage && <span className="num"> · {cat.code}</span>}
                      </p>
                      {!cat.isActive && <Tag className="mt-1">ปิดใช้งาน</Tag>}
                    </div>
                    {manage && (
                      <div className="flex shrink-0 gap-1">
                        <IconButton label={`เพิ่มทักษะในหมวด ${cat.nameTh}`} onClick={() => setEditing({ kind: 'skill', item: null, categoryId: cat.id })}>
                          <Plus />
                        </IconButton>
                        <IconButton label={`แก้ไขหมวด ${cat.nameTh}`} onClick={() => setEditing({ kind: 'category', item: cat })}>
                          <Pencil />
                        </IconButton>
                      </div>
                    )}
                  </div>
                  {skills.length === 0 ? (
                    <p className="py-2 text-[15px] text-ink-3">ยังไม่มีทักษะในหมวดนี้</p>
                  ) : (
                    <ul className="flex flex-col">
                      {skills.map((s) => (
                        <li key={s.id} className="list-row flex items-center gap-2 last:border-b-0">
                          <SkillRow skill={s} linkable={linkable && s.isActive} showCode={manage} />
                          {manage && (
                            <IconButton label={`แก้ไขทักษะ ${s.nameTh}`} onClick={() => setEditing({ kind: 'skill', item: s })}>
                              <Pencil />
                            </IconButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </Loadable>
      </PageBody>

      <Sheet
        open={editing?.kind === 'category'}
        onClose={() => setEditing(null)}
        title={editing?.kind === 'category' && editing.item ? 'แก้ไขหมวดทักษะ' : 'เพิ่มหมวดทักษะ'}
      >
        {editing?.kind === 'category' && (
          <CategoryForm
            item={editing.item}
            onDone={() => {
              setEditing(null);
              void res.reload();
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Sheet>
      <Sheet
        open={editing?.kind === 'skill'}
        onClose={() => setEditing(null)}
        title={editing?.kind === 'skill' && editing.item ? 'แก้ไขทักษะ' : 'เพิ่มทักษะ'}
      >
        {editing?.kind === 'skill' && data && (
          <SkillForm
            item={editing.item}
            defaultCategoryId={editing.categoryId}
            categories={data.categories}
            onDone={() => {
              setEditing(null);
              void res.reload();
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Sheet>
    </>
  );
}

function SkillRow({ skill: s, linkable, showCode }: { skill: SkillItem; linkable: boolean; showCode: boolean }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{s.nameTh}</span>
        <span className="block text-[14px] text-ink-3">
          {s.nameEn}
          {showCode && <span className="num"> · {s.code}</span>}
          {!s.isActive && ' · ปิดใช้งาน'}
        </span>
      </span>
      <span className="num shrink-0 text-[14.5px] text-ink-2" aria-label={`สมาชิก ${s.listedCount} คน`}>
        {s.listedCount.toLocaleString('th-TH')} คน
      </span>
    </>
  );
  return linkable ? (
    <Link
      to={`/directory?skillId=${s.id}`}
      className="-mx-2 flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-ground"
      title="ดูสมาชิกที่มีทักษะนี้ในสมุดรายชื่อ"
    >
      {body}
      <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
    </Link>
  ) : (
    <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2">{body}</div>
  );
}

function CategoryForm({ item, onDone, onCancel }: { item: SkillCategory | null; onDone: () => void; onCancel: () => void }) {
  const toast = useToast();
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
      submitLabel={item ? 'บันทึก' : 'เพิ่มหมวด'}
      onSubmit={async () => {
        setFe({});
        const body = { nameTh: f.nameTh, nameEn: f.nameEn, sortOrder: Number(f.sortOrder) || 0, isActive: f.isActive };
        try {
          if (item) await patch(`/skill-categories/${item.id}`, body);
          else await post('/skill-categories', { ...body, code: f.code.trim().toUpperCase() });
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
        toast(item ? 'บันทึกหมวดแล้ว' : 'เพิ่มหมวดแล้ว');
        onDone();
      }}
    >
      {item ? (
        <p className="text-[15px] text-ink-3">
          รหัส <span className="num font-semibold text-ink">{item.code}</span> — เปลี่ยนไม่ได้หลังสร้าง
        </p>
      ) : (
        <TextField
          label="รหัสหมวด"
          required
          value={f.code}
          maxLength={30}
          autoCapitalize="characters"
          onChange={(e) => set({ code: e.target.value.toUpperCase() })}
          hint="A–Z และ _ เช่น DATA_SCIENCE — เปลี่ยนไม่ได้หลังสร้าง"
          error={fe.code}
        />
      )}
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
        hint="เลขน้อยแสดงก่อน"
        error={fe.sortOrder}
      />
      {item && (
        <div>
          <Checkbox label="เปิดใช้งาน" checked={f.isActive} onChange={(v) => set({ isActive: v })} />
          <p className="text-[14px] text-ink-3">ปิดใช้งานแทนการลบ ทักษะที่สมาชิกใส่ไว้แล้วยังอยู่ แต่จะเลือกหมวดนี้เพิ่มไม่ได้</p>
        </div>
      )}
    </SheetForm>
  );
}

function SkillForm({
  item,
  defaultCategoryId,
  categories,
  onDone,
  onCancel,
}: {
  item: SkillItem | null;
  defaultCategoryId?: string;
  categories: SkillCategory[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [f, setF] = useState({
    code: item?.code ?? '',
    categoryId: item?.categoryId ?? defaultCategoryId ?? '',
    nameTh: item?.nameTh ?? '',
    nameEn: item?.nameEn ?? '',
    description: item?.description ?? '',
    isActive: item?.isActive ?? true,
  });
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));
  const options = categories
    .filter((c) => c.isActive || c.id === f.categoryId)
    .map((c) => ({ value: c.id, label: c.isActive ? c.nameTh : `${c.nameTh} (ปิดใช้งาน)` }));
  return (
    <SheetForm
      onCancel={onCancel}
      submitLabel={item ? 'บันทึก' : 'เพิ่มทักษะ'}
      onSubmit={async () => {
        setFe({});
        const body = {
          categoryId: f.categoryId || undefined,
          nameTh: f.nameTh,
          nameEn: f.nameEn,
          description: f.description.trim() || null,
          isActive: f.isActive,
        };
        try {
          if (item) await patch(`/skills/${item.id}`, body);
          else await post('/skills', { ...body, code: f.code.trim().toUpperCase() });
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
        toast(item ? 'บันทึกทักษะแล้ว' : 'เพิ่มทักษะแล้ว');
        onDone();
      }}
    >
      {item ? (
        <p className="text-[15px] text-ink-3">
          รหัส <span className="num font-semibold text-ink">{item.code}</span> — เปลี่ยนไม่ได้หลังสร้าง
        </p>
      ) : (
        <TextField
          label="รหัสทักษะ"
          required
          value={f.code}
          maxLength={40}
          autoCapitalize="characters"
          onChange={(e) => set({ code: e.target.value.toUpperCase() })}
          hint="A–Z, 0–9 และ _ เช่น DATA_ANALYSIS — เปลี่ยนไม่ได้หลังสร้าง"
          error={fe.code}
        />
      )}
      <SelectField
        label="หมวด"
        required
        value={f.categoryId}
        onChange={(e) => set({ categoryId: e.target.value })}
        placeholder="เลือกหมวด"
        options={options}
        error={fe.categoryId}
      />
      <TextField label="ชื่อภาษาไทย" required maxLength={200} value={f.nameTh} onChange={(e) => set({ nameTh: e.target.value })} error={fe.nameTh} />
      <TextField label="ชื่อภาษาอังกฤษ" required maxLength={200} value={f.nameEn} onChange={(e) => set({ nameEn: e.target.value })} error={fe.nameEn} />
      <TextArea
        label="คำอธิบาย (ไม่บังคับ)"
        rows={3}
        maxLength={1000}
        value={f.description}
        onChange={(e) => set({ description: e.target.value })}
        error={fe.description}
      />
      {item && (
        <div>
          <Checkbox label="เปิดใช้งาน" checked={f.isActive} onChange={(v) => set({ isActive: v })} />
          <p className="text-[14px] text-ink-3">ปิดใช้งานแทนการลบ สมาชิกที่ใส่ทักษะนี้ไว้แล้วยังเห็นอยู่ แต่จะเลือกเพิ่มใหม่ไม่ได้</p>
        </div>
      )}
    </SheetForm>
  );
}
