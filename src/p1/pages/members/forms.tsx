import { useState } from 'react';
import { DEGREE_LEVELS, LABEL, MEMBER_STATUSES, MEMBER_TYPES, memberDisplayName, type DegreeLevel, type MemberStatus, type MemberType } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { SelectField, TextArea, TextField } from '../../../ui/primitives';
import { patch, post } from '../../api';
import type { MemberDetail } from '../../types';
import { ReasonSheet } from '../../ui';
import { FormSheet, PROFILE_TEXTS, useAcademics, validationError, type ProfileTextKey } from './common';

// ── Identity ──

export interface IdentityDraft {
  honorific: string;
  firstNameTh: string;
  lastNameTh: string;
  firstNameEn: string;
  lastNameEn: string;
  nickname: string;
  memberType: MemberType;
  joinedOn: string;
}

export const emptyIdentity: IdentityDraft = {
  honorific: '',
  firstNameTh: '',
  lastNameTh: '',
  firstNameEn: '',
  lastNameEn: '',
  nickname: '',
  memberType: 'STUDENT',
  joinedOn: '',
};

export function identityFrom(m: MemberDetail['member']): IdentityDraft {
  return {
    honorific: m.honorific ?? '',
    firstNameTh: m.firstNameTh,
    lastNameTh: m.lastNameTh,
    firstNameEn: m.firstNameEn ?? '',
    lastNameEn: m.lastNameEn ?? '',
    nickname: m.nickname ?? '',
    memberType: m.memberType,
    joinedOn: m.joinedOn ?? '',
  };
}

const orNull = (s: string) => (s.trim() ? s.trim() : null);

export function identityBody(d: IdentityDraft) {
  return {
    honorific: orNull(d.honorific),
    firstNameTh: d.firstNameTh.trim(),
    lastNameTh: d.lastNameTh.trim(),
    firstNameEn: orNull(d.firstNameEn),
    lastNameEn: orNull(d.lastNameEn),
    nickname: orNull(d.nickname),
    memberType: d.memberType,
    joinedOn: d.joinedOn || null,
  };
}

export function IdentityInputs({
  value,
  onChange,
  errors,
}: {
  value: IdentityDraft;
  onChange: (next: IdentityDraft) => void;
  errors: Record<string, string>;
}) {
  const set = (patch: Partial<IdentityDraft>) => onChange({ ...value, ...patch });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="ประเภทสมาชิก"
        required
        value={value.memberType}
        onChange={(e) => set({ memberType: e.target.value as MemberType })}
        error={errors.memberType}
        options={MEMBER_TYPES.map((t) => ({ value: t, label: LABEL.memberType[t] }))}
      />
      <TextField
        label="คำนำหน้า"
        value={value.honorific}
        maxLength={50}
        onChange={(e) => set({ honorific: e.target.value })}
        hint="ไม่บังคับ เช่น ผศ. ดร. สำหรับอาจารย์"
        error={errors.honorific}
      />
      <TextField
        label="ชื่อ (ไทย)"
        required
        value={value.firstNameTh}
        maxLength={100}
        autoComplete="off"
        onChange={(e) => set({ firstNameTh: e.target.value })}
        error={errors.firstNameTh}
      />
      <TextField
        label="นามสกุล (ไทย)"
        required
        value={value.lastNameTh}
        maxLength={100}
        autoComplete="off"
        onChange={(e) => set({ lastNameTh: e.target.value })}
        error={errors.lastNameTh}
      />
      <TextField
        label="ชื่อ (อังกฤษ)"
        value={value.firstNameEn}
        maxLength={100}
        autoComplete="off"
        lang="en"
        onChange={(e) => set({ firstNameEn: e.target.value })}
        error={errors.firstNameEn}
      />
      <TextField
        label="นามสกุล (อังกฤษ)"
        value={value.lastNameEn}
        maxLength={100}
        autoComplete="off"
        lang="en"
        onChange={(e) => set({ lastNameEn: e.target.value })}
        error={errors.lastNameEn}
      />
      <TextField
        label="ชื่อเล่น"
        value={value.nickname}
        maxLength={100}
        onChange={(e) => set({ nickname: e.target.value })}
        error={errors.nickname}
      />
      <TextField
        label="วันที่เข้าร่วมชมรม"
        type="date"
        value={value.joinedOn}
        onChange={(e) => set({ joinedOn: e.target.value })}
        error={errors.joinedOn}
      />
    </div>
  );
}

// ── Academic ──

export interface AcademicDraft {
  facultyId: string;
  majorId: string;
  degreeLevel: string;
  yearOfStudy: string;
  admissionYear: string;
}

export const emptyAcademic: AcademicDraft = { facultyId: '', majorId: '', degreeLevel: '', yearOfStudy: '', admissionYear: '' };

export function academicFrom(a: MemberDetail['academic']): AcademicDraft {
  return {
    facultyId: a?.facultyId ?? '',
    majorId: a?.majorId ?? '',
    degreeLevel: a?.degreeLevel ?? '',
    yearOfStudy: a?.yearOfStudy ? String(a.yearOfStudy) : '',
    admissionYear: a?.admissionYear ? String(a.admissionYear) : '',
  };
}

export function academicBody(d: AcademicDraft) {
  return {
    facultyId: d.facultyId || null,
    majorId: d.majorId || null,
    degreeLevel: d.degreeLevel || null,
    yearOfStudy: d.yearOfStudy ? Number(d.yearOfStudy) : null,
    admissionYear: d.admissionYear ? Number(d.admissionYear) : null,
  };
}

export function AcademicInputs({
  value,
  onChange,
  errors,
  current,
}: {
  value: AcademicDraft;
  onChange: (next: AcademicDraft) => void;
  errors: Record<string, string>;
  /** Names of the stored faculty/major, shown even if they were since deactivated. */
  current?: MemberDetail['academic'];
}) {
  const academics = useAcademics();
  const set = (patch: Partial<AcademicDraft>) => onChange({ ...value, ...patch });
  const faculties = (academics.data?.faculties ?? []).map((f) => ({ value: f.id, label: f.nameTh }));
  if (current?.facultyId && current.facultyTh && !faculties.some((f) => f.value === current.facultyId)) {
    faculties.push({ value: current.facultyId, label: `${current.facultyTh} (ปิดใช้งาน)` });
  }
  const allMajors = academics.data?.majors ?? [];
  const majors = allMajors.filter((m) => m.facultyId === value.facultyId).map((m) => ({ value: m.id, label: m.nameTh }));
  if (current?.majorId && current.majorTh && current.facultyId === value.facultyId && !majors.some((m) => m.value === current.majorId)) {
    majors.push({ value: current.majorId, label: `${current.majorTh} (ปิดใช้งาน)` });
  }
  const ay = Number(value.admissionYear);
  const ayHint = !value.admissionYear
    ? 'ปี ค.ศ. เช่น 2025'
    : ay > 2400
      ? `ดูเหมือนเป็นปี พ.ศ. — ใช้ ค.ศ. ${ay - 543} แทน`
      : ay >= 1950 && ay <= 2100
        ? `ตรงกับ พ.ศ. ${ay + 543}`
        : 'ปี ค.ศ. ระหว่าง 1950–2100';
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="คณะ"
        value={value.facultyId}
        placeholder={academics.loading ? 'กำลังโหลด…' : 'ไม่ระบุ'}
        disabled={!academics.data}
        onChange={(e) => {
          const facultyId = e.target.value;
          const keep = allMajors.some((m) => m.id === value.majorId && m.facultyId === facultyId);
          set({ facultyId, majorId: keep ? value.majorId : '' });
        }}
        error={errors['academic.facultyId'] ?? (academics.error ?? undefined)}
        options={faculties}
      />
      <SelectField
        label="สาขา"
        value={value.majorId}
        placeholder={value.facultyId ? (majors.length ? 'ไม่ระบุ' : 'คณะนี้ยังไม่มีสาขาในระบบ') : 'เลือกคณะก่อน'}
        disabled={!value.facultyId || !academics.data}
        onChange={(e) => {
          const majorId = e.target.value;
          const m = allMajors.find((x) => x.id === majorId);
          set({ majorId, degreeLevel: !value.degreeLevel && m?.degreeLevel ? m.degreeLevel : value.degreeLevel });
        }}
        error={errors['academic.majorId']}
        options={majors}
      />
      <SelectField
        label="ระดับการศึกษา"
        value={value.degreeLevel}
        placeholder="ไม่ระบุ"
        onChange={(e) => set({ degreeLevel: e.target.value })}
        error={errors['academic.degreeLevel']}
        options={DEGREE_LEVELS.map((d) => ({ value: d, label: LABEL.degree[d as DegreeLevel] }))}
      />
      <SelectField
        label="ชั้นปี"
        value={value.yearOfStudy}
        placeholder="ไม่ระบุ"
        onChange={(e) => set({ yearOfStudy: e.target.value })}
        error={errors['academic.yearOfStudy']}
        options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((y) => ({ value: String(y), label: `ปี ${y}` }))}
      />
      <TextField
        label="ปีที่เข้าศึกษา (ค.ศ.)"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        value={value.admissionYear}
        onChange={(e) => set({ admissionYear: e.target.value.replace(/[^0-9]/g, '') })}
        hint={ayHint}
        error={errors['academic.admissionYear']}
      />
    </div>
  );
}

// ── Profile texts ──

export type ProfileTextDraft = Record<ProfileTextKey, string>;

export function profileTextsFrom(p: MemberDetail['profile']): ProfileTextDraft {
  return Object.fromEntries(PROFILE_TEXTS.map((t) => [t.key, p?.[t.key] ?? ''])) as ProfileTextDraft;
}

/** Only the texts that changed, '' → null. */
export function profileTextDiff(before: ProfileTextDraft, after: ProfileTextDraft): Partial<Record<ProfileTextKey, string | null>> {
  const out: Partial<Record<ProfileTextKey, string | null>> = {};
  for (const t of PROFILE_TEXTS) {
    if (after[t.key].trim() !== before[t.key].trim()) out[t.key] = after[t.key].trim() || null;
  }
  return out;
}

export function ProfileTextInputs({
  value,
  onChange,
  errors,
  prefix = 'profile',
}: {
  value: ProfileTextDraft;
  onChange: (next: ProfileTextDraft) => void;
  errors: Record<string, string>;
  prefix?: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      {PROFILE_TEXTS.map((t) => (
        <TextArea
          key={t.key}
          label={t.label}
          rows={t.max <= 300 ? 2 : 3}
          maxLength={t.max}
          value={value[t.key]}
          onChange={(e) => onChange({ ...value, [t.key]: e.target.value })}
          hint={`${value[t.key].length.toLocaleString('th-TH')}/${t.max.toLocaleString('th-TH')} ตัวอักษร`}
          error={errors[`${prefix}.${t.key}`]}
        />
      ))}
    </div>
  );
}

// ── Admin edit sheet (PATCH /members/:id with version; only changed sections are sent) ──

export type EditSection = 'identity' | 'academic' | 'profile' | 'private';

const SECTION_TITLE: Record<EditSection, string> = {
  identity: 'แก้ไขข้อมูลบุคคล',
  academic: 'แก้ไขข้อมูลการศึกษา',
  profile: 'แก้ไขข้อความแนะนำตัว',
  private: 'แก้ไขข้อมูลทะเบียนที่จำกัดสิทธิ์',
};

function changed<T extends Record<string, unknown>>(before: T, after: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(after) as (keyof T)[]) if (after[k] !== before[k]) out[k] = after[k];
  return out;
}

export function EditMemberSheet({
  section,
  onClose,
  detail,
  onSaved,
  onReload,
}: {
  section: EditSection | null;
  onClose: () => void;
  detail: MemberDetail;
  onSaved: () => void;
  onReload: () => void;
}) {
  const toast = useToast();
  const m = detail.member;
  const [identity, setIdentity] = useState<IdentityDraft>(() => identityFrom(m));
  const [academic, setAcademic] = useState<AcademicDraft>(() => academicFrom(detail.academic));
  const [texts, setTexts] = useState<ProfileTextDraft>(() => profileTextsFrom(detail.profile));
  const [priv, setPriv] = useState({ studentId: detail.private?.studentId ?? '', internalNote: detail.private?.internalNote ?? '' });
  const [opened, setOpened] = useState<EditSection | null>(null);
  if (section !== opened) {
    setOpened(section);
    if (section) {
      setIdentity(identityFrom(m));
      setAcademic(academicFrom(detail.academic));
      setTexts(profileTextsFrom(detail.profile));
      setPriv({ studentId: detail.private?.studentId ?? '', internalNote: detail.private?.internalNote ?? '' });
    }
  }

  const submit = async () => {
    const body: Record<string, unknown> = { version: m.version };
    if (section === 'identity') {
      const diff = changed(identityBody(identityFrom(m)), identityBody(identity));
      const invalid = validationError({
        ...(identity.firstNameTh.trim() ? {} : { firstNameTh: 'กรุณากรอกชื่อ' }),
        ...(identity.lastNameTh.trim() ? {} : { lastNameTh: 'กรุณากรอกนามสกุล' }),
      });
      if (invalid) throw invalid;
      Object.assign(body, diff);
    } else if (section === 'academic') {
      const diff = changed(academicBody(academicFrom(detail.academic)), academicBody(academic));
      // The faculty/major pair is validated together.
      if ('majorId' in diff || 'facultyId' in diff) {
        diff.facultyId = academic.facultyId || null;
        diff.majorId = academic.majorId || null;
      }
      if (Object.keys(diff).length) body.academic = diff;
    } else if (section === 'profile') {
      const diff = profileTextDiff(profileTextsFrom(detail.profile), texts);
      if (Object.keys(diff).length) body.profile = diff;
    } else if (section === 'private') {
      const diff = changed(
        { studentId: detail.private?.studentId ?? null, internalNote: detail.private?.internalNote ?? null },
        { studentId: priv.studentId.trim() || null, internalNote: priv.internalNote.trim() || null }
      );
      if (Object.keys(diff).length) body.private = diff;
    }
    if (Object.keys(body).length === 1) {
      toast('ไม่มีข้อมูลที่เปลี่ยนแปลง');
      onClose();
      return;
    }
    await patch<{ version: number }>(`/members/${m.id}`, body);
    toast('บันทึกแล้ว');
    onSaved();
    onClose();
  };

  return (
    <FormSheet open={section !== null} onClose={onClose} title={section ? SECTION_TITLE[section] : ''} wide onSubmit={submit} onReload={onReload}>
      {(fe) => (
        <>
          {section === 'identity' && <IdentityInputs value={identity} onChange={setIdentity} errors={fe} />}
          {section === 'academic' && <AcademicInputs value={academic} onChange={setAcademic} errors={fe} current={detail.academic} />}
          {section === 'profile' && (
            <>
              <p className="text-[15px] text-ink-3">ข้อความเหล่านี้เจ้าของโปรไฟล์แก้เองได้ แก้แทนเมื่อได้รับการขอให้ช่วยเท่านั้น</p>
              <ProfileTextInputs value={texts} onChange={setTexts} errors={fe} />
            </>
          )}
          {section === 'private' && (
            <>
              <TextField
                label="รหัสนักศึกษา"
                value={priv.studentId}
                maxLength={50}
                autoComplete="off"
                onChange={(e) => setPriv((p) => ({ ...p, studentId: e.target.value }))}
                hint="ตัวเลข ตัวอักษร และ - เท่านั้น"
                error={fe['private.studentId']}
              />
              <TextArea
                label="บันทึกภายใน"
                rows={3}
                maxLength={2000}
                value={priv.internalNote}
                onChange={(e) => setPriv((p) => ({ ...p, internalNote: e.target.value }))}
                hint="สำหรับงานทะเบียนเท่านั้น ห้ามบันทึกความเห็นส่วนตัวหรือข้อมูลสุขภาพ"
                error={fe['private.internalNote']}
              />
            </>
          )}
        </>
      )}
    </FormSheet>
  );
}

// ── Status change ──

const CONSEQUENCE: Record<MemberStatus, string> = {
  ACTIVE: 'สมาชิกกลับมาปฏิบัติงาน — ตำแหน่งและสิทธิ์ที่ถูกปิดไปแล้วจะไม่กลับมาเอง ต้องแต่งตั้งหรือมอบสิทธิ์ใหม่',
  INACTIVE: 'ตำแหน่งที่มีผลจะสิ้นสุด ณ วันที่มีผล ตำแหน่งที่รออนุมัติจะถูกยกเลิก และสิทธิ์ในระบบจะถูกเพิกถอน บัญชียังอยู่',
  ALUMNI: 'ตำแหน่งที่มีผลจะสิ้นสุด ณ วันที่มีผล ตำแหน่งที่รออนุมัติจะถูกยกเลิก สิทธิ์อื่นถูกเพิกถอน ยกเว้นสิทธิ์ศิษย์เก่า',
  RESIGNED: 'ตำแหน่งทั้งหมดสิ้นสุด สิทธิ์ทั้งหมดถูกเพิกถอน และบัญชีเข้าระบบจะถูกเพิกถอน ประวัติยังเก็บไว้ครบ',
  ARCHIVED: 'ตำแหน่งทั้งหมดสิ้นสุด สิทธิ์และบัญชีเข้าระบบถูกเพิกถอน สมาชิกจะไม่แสดงในสมุดรายชื่อ ประวัติยังเก็บไว้ครบ',
};

export function StatusSheet({
  open,
  onClose,
  detail,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  detail: MemberDetail;
  onSaved: () => void;
}) {
  const toast = useToast();
  const m = detail.member;
  const choices = MEMBER_STATUSES.filter((s) => s !== m.status);
  const [target, setTarget] = useState<MemberStatus>(choices[0]);
  const [effectiveOn, setEffectiveOn] = useState('');
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTarget(choices[0]);
      setEffectiveOn('');
    }
  }
  const live = detail.appointments.filter((a) => a.status === 'ACTIVE' || a.status === 'PLANNED').length;
  return (
    <ReasonSheet
      open={open}
      onClose={onClose}
      title="เปลี่ยนสถานะสมาชิก"
      confirmLabel={`เปลี่ยนเป็น “${LABEL.memberStatus[target]}”`}
      danger={target === 'RESIGNED' || target === 'ARCHIVED'}
      description={
        <>
          <span className="font-semibold text-ink">{memberDisplayName(m)}</span> · ตอนนี้ “{LABEL.memberStatus[m.status]}”
        </>
      }
      onConfirm={async (reason) => {
        await post(`/members/${m.id}/status`, { version: m.version, status: target, reason, ...(effectiveOn ? { effectiveOn } : {}) });
        toast(`เปลี่ยนสถานะเป็น “${LABEL.memberStatus[target]}” แล้ว`);
        onSaved();
      }}
    >
      <SelectField
        label="สถานะใหม่"
        value={target}
        onChange={(e) => setTarget(e.target.value as MemberStatus)}
        options={choices.map((s) => ({ value: s, label: LABEL.memberStatus[s] }))}
      />
      <TextField
        label="วันที่มีผล"
        type="date"
        value={effectiveOn}
        onChange={(e) => setEffectiveOn(e.target.value)}
        hint="เว้นว่าง = วันนี้ · ตำแหน่งที่มีผลจะสิ้นสุดในวันนี้"
      />
      <div className="rounded-[18px] bg-ground px-4 py-3.5 text-[15px]">
        <p className="font-semibold">สิ่งที่จะเกิดขึ้น</p>
        <p className="mt-1 text-ink-2">{CONSEQUENCE[target]}</p>
        {target !== 'ACTIVE' && live > 0 && (
          <p className="mt-1.5 font-semibold text-brand-ink">มีตำแหน่งที่มีผลหรือรออนุมัติอยู่ {live} รายการ</p>
        )}
      </div>
    </ReasonSheet>
  );
}
