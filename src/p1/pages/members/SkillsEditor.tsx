import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LABEL } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, cx, EmptyState, SelectField, TextArea, TextField } from '../../../ui/primitives';
import { del, put } from '../../api';
import type { MemberSkill } from '../../types';
import { ErrorBanner } from '../../ui';
import { FormSheet, SkillRow, useSkillCatalog, validationError } from './common';

/** Self-service skills: add from the catalog, edit, remove. Editing resets verification. */
export function MySkills({ skills, onChanged }: { skills: MemberSkill[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<MemberSkill | 'new' | null>(null);
  return (
    <>
      {skills.length === 0 ? (
        <EmptyState
          title="ยังไม่ได้เพิ่มทักษะ"
          body="บอกทีมว่าคุณถนัดอะไร เพื่อให้หาคนร่วมงานได้ง่ายขึ้น"
          action={
            <Button icon={<Plus />} onClick={() => setEditing('new')}>
              เพิ่มทักษะแรก
            </Button>
          }
        />
      ) : (
        <>
          <ul>
            {skills.map((s, i) => (
              <li key={s.skillId} className={cx(i > 0 && 'border-t-[1.5px] border-rule-soft')}>
                <SkillRow
                  skill={s}
                  actions={
                    <Button size="sm" icon={<Pencil />} onClick={() => setEditing(s)} aria-label={`แก้ไขทักษะ ${s.nameTh}`}>
                      แก้ไข
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
          <Button icon={<Plus />} className="mt-3" onClick={() => setEditing('new')}>
            เพิ่มทักษะ
          </Button>
        </>
      )}
      <SkillSheet editing={editing} owned={skills} onClose={() => setEditing(null)} onSaved={onChanged} />
    </>
  );
}

interface SkillDraft {
  skillId: string;
  proficiency: number;
  yearsExperience: string;
  evidenceUrl: string;
  note: string;
}

const draftOf = (s: MemberSkill | null): SkillDraft => ({
  skillId: s?.skillId ?? '',
  proficiency: s?.proficiency ?? 3,
  yearsExperience: s?.yearsExperience !== null && s?.yearsExperience !== undefined ? String(Number(s.yearsExperience)) : '',
  evidenceUrl: s?.evidenceUrl ?? '',
  note: s?.note ?? '',
});

function SkillSheet({
  editing,
  owned,
  onClose,
  onSaved,
}: {
  editing: MemberSkill | 'new' | null;
  owned: MemberSkill[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const existing = editing && editing !== 'new' ? editing : null;
  const [draft, setDraft] = useState<SkillDraft>(() => draftOf(existing));
  const [opened, setOpened] = useState<MemberSkill | 'new' | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<unknown>(null);
  if (editing !== opened) {
    setOpened(editing);
    if (editing) {
      setDraft(draftOf(existing));
      setRemoveError(null);
    }
  }
  const catalog = useSkillCatalog(editing !== null);
  const options = useMemo(() => {
    const have = new Set(owned.map((s) => s.skillId));
    const cats = [...(catalog.data?.categories ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    return cats.flatMap((c) =>
      (catalog.data?.skills ?? [])
        .filter((s) => s.categoryId === c.id && !have.has(s.id))
        .sort((a, b) => a.nameTh.localeCompare(b.nameTh, 'th'))
        .map((s) => ({ value: s.id, label: s.nameEn && s.nameEn !== s.nameTh ? `${s.nameTh} · ${s.nameEn}` : s.nameTh, group: c.nameTh }))
    );
  }, [catalog.data, owned]);
  const description = catalog.data?.skills.find((s) => s.id === draft.skillId)?.description;
  const set = (p: Partial<SkillDraft>) => setDraft((d) => ({ ...d, ...p }));

  const remove = async () => {
    if (!existing || !window.confirm(`ลบทักษะ “${existing.nameTh}” ออกจากโปรไฟล์?`)) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await del(`/me/skills/${existing.skillId}`);
      toast('ลบทักษะแล้ว');
      onSaved();
      onClose();
    } catch (e) {
      setRemoveError(e);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <FormSheet
      open={editing !== null}
      onClose={onClose}
      title={existing ? `แก้ไขทักษะ: ${existing.nameTh}` : 'เพิ่มทักษะ'}
      submitLabel={existing ? 'บันทึก' : 'เพิ่มทักษะ'}
      extraFooter={
        existing ? (
          <Button variant="danger" icon={<Trash2 />} busy={removing} onClick={() => void remove()}>
            ลบ
          </Button>
        ) : undefined
      }
      onSubmit={async () => {
        const local: Record<string, string> = {};
        if (!draft.skillId) local['skill.skillId'] = 'กรุณาเลือกทักษะ';
        const years = draft.yearsExperience.trim();
        if (years && (!Number.isFinite(Number(years)) || Number(years) < 0 || Number(years) > 80)) local['skill.yearsExperience'] = 'ตัวเลข 0–80';
        const url = draft.evidenceUrl.trim();
        if (url && !/^https:\/\/\S{4,}$/.test(url)) local['skill.evidenceUrl'] = 'ต้องเป็นลิงก์ที่ขึ้นต้นด้วย https://';
        const invalid = validationError(local);
        if (invalid) throw invalid;
        await put(`/me/skills/${draft.skillId}`, {
          proficiency: draft.proficiency,
          yearsExperience: years ? Number(years) : null,
          evidenceUrl: url || null,
          note: draft.note.trim() || null,
        });
        toast(existing ? 'บันทึกทักษะแล้ว' : 'เพิ่มทักษะแล้ว');
        onSaved();
        onClose();
      }}
    >
      {(fe) => (
        <>
          {existing?.verificationStatus === 'VERIFIED' && (
            <p className="rounded-[14px] bg-brand-soft px-4 py-3 text-[15px] font-medium text-brand-ink">
              ทักษะนี้ได้รับการยืนยันแล้ว ถ้าแก้ไขแล้วบันทึก สถานะจะกลับเป็น “ระบุเอง” และต้องให้หัวหน้าฝ่ายยืนยันใหม่
            </p>
          )}
          {!existing && (
            <SelectField
              label="ทักษะ"
              required
              value={draft.skillId}
              onChange={(e) => set({ skillId: e.target.value })}
              placeholder={catalog.loading ? 'กำลังโหลด…' : options.length ? 'เลือกทักษะจากรายการ' : 'เพิ่มครบทุกทักษะในรายการแล้ว'}
              disabled={!catalog.data}
              error={fe['skill.skillId'] ?? catalog.error ?? undefined}
              hint={description ?? 'ไม่พบทักษะที่ต้องการ? แจ้งผู้ดูแลข้อมูลหลักให้เพิ่มในรายการ'}
              options={options}
            />
          )}
          <fieldset>
            <legend className="field-label mb-2">
              ระดับความถนัด<span className="ml-0.5 text-brand">*</span>
            </legend>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <label
                  key={n}
                  className={cx(
                    'flex min-h-[60px] cursor-pointer flex-col items-center justify-center rounded-[14px] px-1 py-2 text-center transition-colors',
                    'has-[:focus-visible]:outline-[2.5px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand',
                    draft.proficiency === n ? 'bg-ink text-white' : 'bg-paper text-ink shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]'
                  )}
                >
                  <input type="radio" name="proficiency" value={n} checked={draft.proficiency === n} onChange={() => set({ proficiency: n })} className="sr-only" />
                  <span className="num text-[17px] font-bold">{n}</span>
                  <span className="text-[12.5px] leading-tight font-semibold">{LABEL.proficiency[n]}</span>
                </label>
              ))}
            </div>
            {fe['skill.proficiency'] && <p className="mt-1.5 text-[14px] font-medium text-brand-ink">{fe['skill.proficiency']}</p>}
          </fieldset>
          <TextField
            label="ประสบการณ์ (ปี)"
            type="number"
            inputMode="decimal"
            min={0}
            max={80}
            step={0.5}
            value={draft.yearsExperience}
            onChange={(e) => set({ yearsExperience: e.target.value })}
            hint="ไม่บังคับ เช่น 1.5"
            error={fe['skill.yearsExperience']}
          />
          <TextField
            label="ลิงก์ผลงานหรือหลักฐาน"
            type="url"
            inputMode="url"
            maxLength={500}
            value={draft.evidenceUrl}
            onChange={(e) => set({ evidenceUrl: e.target.value })}
            placeholder="https://"
            hint="ไม่บังคับ · ต้องขึ้นต้นด้วย https:// ช่วยให้หัวหน้าฝ่ายยืนยันได้ง่าย"
            error={fe['skill.evidenceUrl']}
          />
          <TextArea
            label="หมายเหตุ"
            rows={3}
            maxLength={1000}
            value={draft.note}
            onChange={(e) => set({ note: e.target.value })}
            hint="ไม่บังคับ เช่น เครื่องมือที่ใช้ หรือโปรเจกต์ที่เคยทำ"
            error={fe['skill.note']}
          />
          {removeError ? <ErrorBanner error={removeError} /> : null}
        </>
      )}
    </FormSheet>
  );
}
