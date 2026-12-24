import { BadgeCheck, Camera, ExternalLink, Star, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Link } from '../../../lib/router';
import {
  contactHref,
  LABEL,
  PROFILE_TEXT_FIELDS,
  type DegreeLevel,
  type ProfileTextField,
  type Tier,
  type Visibility,
} from '../../../shared/p1';
import { Sheet } from '../../../ui/Sheet';
import { Button, cx, EmptyState, Field, Tag } from '../../../ui/primitives';
import { del, fieldErrorsOf, upload, V1Error } from '../../api';
import { useV1 } from '../../hooks';
import type { Contact, MemberAppointmentRow, MemberDetail, MemberSkill, Term } from '../../types';
import { AppointmentStatusTag, ErrorBanner, MemberAvatar, thaiDate, thaiDateTime, thaiRange } from '../../ui';

// ── Shapes of catalog endpoints used by the member pages ──

export interface Faculty {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}
export interface Major {
  id: string;
  facultyId: string;
  code: string;
  nameTh: string;
  nameEn: string;
  degreeLevel: DegreeLevel | null;
  sortOrder: number;
  isActive: boolean;
}
export interface Academics {
  faculties: Faculty[];
  majors: Major[];
  canManage: boolean;
}
export interface SkillCategory {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}
export interface SkillItem {
  id: string;
  categoryId: string;
  code: string;
  nameTh: string;
  nameEn: string;
  description: string | null;
  isActive: boolean;
  listedCount: number;
}
export interface SkillCatalog {
  categories: SkillCategory[];
  skills: SkillItem[];
  canManage: boolean;
}
export interface Department {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}
export interface Position {
  id: string;
  code: string;
  nameTh: string;
  nameEn: string;
  tier: Tier;
  departmentId: string | null;
  departmentCode: string | null;
  departmentTh: string | null;
  sortOrder: number;
  isActive: boolean;
}
export interface AuditRow {
  id: string;
  eventAt: string;
  action: string;
  entityType: string;
  outcome: string;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  requestId: string | null;
  actorEmail: string | null;
}

export const useAcademics = (enabled = true) => useV1<Academics>(enabled ? '/academics' : null);
export const useSkillCatalog = (enabled = true) => useV1<SkillCatalog>(enabled ? '/skills' : null);
export const useDepartments = (enabled = true) =>
  useV1<{ departments: Department[] }>(enabled ? '/organization/departments' : null);
export const usePositions = (enabled = true) => useV1<{ positions: Position[] }>(enabled ? '/organization/positions' : null);
export const useTerms = (enabled = true) => useV1<{ terms: Term[]; today: string }>(enabled ? '/organization/terms' : null);

// ── Errors ──

export const CONFLICT_MESSAGE = 'ข้อมูลถูกแก้ไขโดยผู้อื่น กรุณาโหลดใหม่';

export function isStale(e: unknown): boolean {
  return e instanceof V1Error && e.status === 409 && e.code === 'CONFLICT';
}

/** The error to show: a stale-version 409 becomes the "reload" message. */
export function friendly(e: unknown): unknown {
  return isStale(e) ? new Error(CONFLICT_MESSAGE) : e;
}

// ── Profile text fields (snake in the shared vocabulary, camel in API bodies/responses) ──

export type ProfileTextKey =
  | 'aboutMe'
  | 'personalMotto'
  | 'personalVision'
  | 'clubVision'
  | 'interests'
  | 'experience'
  | 'achievements'
  | 'developmentGoals'
  | 'workingPreferences';

const camel = (s: string) => s.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());

/** Ordered as people read a profile: motto and vision first. */
const TEXT_ORDER: ProfileTextField[] = [
  'personal_motto',
  'personal_vision',
  'club_vision',
  'about_me',
  'interests',
  'experience',
  'achievements',
  'development_goals',
  'working_preferences',
];

export const PROFILE_TEXTS = TEXT_ORDER.map((snake) => ({
  snake,
  key: camel(snake) as ProfileTextKey,
  label: LABEL.profileText[snake],
  max: PROFILE_TEXT_FIELDS[snake],
}));

export type VisibilityKey = 'identityVisibility' | 'photoVisibility' | 'skillsVisibility' | 'academicVisibility';

export const VISIBILITY_FIELDS: { key: VisibilityKey; label: string; help: string }[] = [
  { key: 'identityVisibility', label: 'ชื่อเล่นและข้อความแนะนำตัว', help: 'คติ วิสัยทัศน์ และเรื่องเกี่ยวกับคุณในสมุดรายชื่อ' },
  { key: 'photoVisibility', label: 'รูปโปรไฟล์', help: 'รูปที่แสดงในสมุดรายชื่อและแผนผังองค์กร' },
  { key: 'skillsVisibility', label: 'ทักษะ', help: 'ทักษะและระดับความถนัดในหน้าค้นหาทักษะ' },
  { key: 'academicVisibility', label: 'ข้อมูลการศึกษา', help: 'คณะ สาขา และชั้นปี' },
];

export function primaryAppointment(rows: MemberAppointmentRow[]): MemberAppointmentRow | null {
  const live = rows.filter((a) => a.status === 'ACTIVE');
  return live.find((a) => a.isPrimary) ?? live[0] ?? null;
}

export function positionLine(a: { positionTh: string | null; departmentTh: string | null } | null): string | null {
  if (!a?.positionTh) return null;
  return a.departmentTh ? `${a.positionTh} · ${a.departmentTh}` : a.positionTh;
}

export const adYear = (y: number | null | undefined) => (y ? `${y} (พ.ศ. ${y + 543})` : null);

// ── Form sheet: submit/cancel footer, busy state, server field errors handed to the fields ──

export function FormSheet({
  open,
  onClose,
  title,
  submitLabel = 'บันทึก',
  wide,
  onSubmit,
  onReload,
  extraFooter,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  submitLabel?: string;
  wide?: boolean;
  /** Throw to keep the sheet open; V1Error field errors are passed to `children`. */
  onSubmit: () => Promise<void>;
  /** Offered when the server reports a stale version. */
  onReload?: () => void;
  extraFooter?: ReactNode;
  children: (fieldErrors: Record<string, string>) => ReactNode;
}) {
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      wide={wide}
      footer={
        <>
          {extraFooter && <div className="mr-auto">{extraFooter}</div>}
          <Button onClick={close}>ยกเลิก</Button>
          <Button type="submit" form={formId} variant="primary" busy={busy}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {children(fieldErrorsOf(error))}
        {error ? (
          <div className="flex flex-col gap-2.5">
            <ErrorBanner error={friendly(error)} />
            {isStale(error) && onReload && (
              <Button
                size="sm"
                className="self-start"
                onClick={() => {
                  close();
                  onReload();
                }}
              >
                โหลดข้อมูลล่าสุด
              </Button>
            )}
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}

/** Client-side error for the "fix before sending" case, shaped like a server validation error. */
export function validationError(fieldErrors: Record<string, string>): V1Error | null {
  return Object.keys(fieldErrors).length ? new V1Error(400, 'VALIDATION', 'กรุณาตรวจสอบข้อมูลที่กรอก', fieldErrors) : null;
}

/**
 * After a failed submit, take the user to the first field marked invalid (long forms put it
 * off-screen). Falls back to `fallback` (e.g. the error banner) when no field is marked.
 */
export function focusFirstInvalid(root: ParentNode = document, fallback?: () => void) {
  window.setTimeout(() => {
    const el = root.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!el) return fallback?.();
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.focus({ preventScroll: true });
  }, 0);
}

// ── Photo ──

const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const PHOTO_MAX = 2 * 1024 * 1024;

export function photoProblem(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'ใช้ได้เฉพาะไฟล์ PNG, JPEG หรือ WebP';
  if (file.size > PHOTO_MAX) return 'ไฟล์รูปต้องมีขนาดไม่เกิน 2 MB';
  return null;
}

/** Large avatar with upload / remove. `endpoint` is /me/photo or /members/:id/photo. */
export function PhotoControl({
  memberId,
  name,
  hasPhoto,
  endpoint,
  editable,
  onChanged,
  buttonId,
}: {
  memberId: string;
  name: string;
  hasPhoto: boolean;
  endpoint: string;
  editable: boolean;
  onChanged: (hasPhoto: boolean, message: string) => void;
  /** id for the upload button, so other prompts can focus it. */
  buttonId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [bust, setBust] = useState(0);
  const [busy, setBusy] = useState<'up' | 'rm' | null>(null);
  const [error, setError] = useState<unknown>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const problem = photoProblem(file);
    if (problem) {
      setError(new Error(problem));
      return;
    }
    setBusy('up');
    setError(null);
    try {
      const form = new FormData();
      form.append('photo', file);
      await upload<{ hasPhoto: boolean }>(endpoint, form);
      setBust((b) => b + 1);
      onChanged(true, 'อัปโหลดรูปแล้ว');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async () => {
    if (!window.confirm('ลบรูปโปรไฟล์นี้?')) return;
    setBusy('rm');
    setError(null);
    try {
      await del(endpoint);
      setBust((b) => b + 1);
      onChanged(false, 'ลบรูปแล้ว');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 sm:items-start">
      <MemberAvatar id={memberId} name={name} hasPhoto={hasPhoto} size="xl" bust={bust} className="size-28 text-[34px]" />
      {editable && (
        <>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
            <Button id={buttonId} size="sm" icon={<Camera />} busy={busy === 'up'} disabled={busy !== null} onClick={() => input.current?.click()}>
              {hasPhoto ? 'เปลี่ยนรูป' : 'เพิ่มรูป'}
            </Button>
            {hasPhoto && (
              <Button size="sm" variant="ghost" icon={<Trash2 />} busy={busy === 'rm'} disabled={busy !== null} onClick={() => void remove()}>
                ลบรูป
              </Button>
            )}
          </div>
          <p className="max-w-[30ch] text-center text-[14px] text-ink-3 sm:text-left">PNG, JPEG หรือ WebP ไม่เกิน 2 MB</p>
          {error ? <ErrorBanner error={error} /> : null}
        </>
      )}
    </div>
  );
}

// ── Read-only blocks shared by the detail page and My Profile ──

export function ProfileTexts({ profile, emptyAction }: { profile: MemberDetail['profile']; emptyAction?: ReactNode }) {
  const filled = PROFILE_TEXTS.filter((t) => profile?.[t.key]);
  if (!filled.length) {
    return <EmptyState title="ยังไม่ได้เขียนแนะนำตัว" body="คติประจำตัว วิสัยทัศน์ และเรื่องเกี่ยวกับตัวเองจะแสดงที่นี่" action={emptyAction} />;
  }
  return (
    <dl className="flex flex-col">
      {filled.map((t, i) => (
        <div key={t.key} className={cx('py-4', i > 0 && 'border-t-[1.5px] border-rule-soft', i === 0 && 'pt-0')}>
          <dt className="text-[14px] font-semibold text-ink-3">{t.label}</dt>
          <dd
            className={cx(
              'mt-1 max-w-[66ch] break-words whitespace-pre-line',
              t.key === 'personalMotto' ? 'text-[18px] font-semibold' : 'text-[16px]'
            )}
          >
            {profile?.[t.key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function VisibilitySummary({ profile }: { profile: MemberDetail['profile'] }) {
  if (!profile) return null;
  return (
    <ul className="flex flex-col">
      {VISIBILITY_FIELDS.map((v, i) => (
        <li key={v.key} className={cx('flex flex-wrap items-center justify-between gap-2 py-3', i > 0 && 'border-t-[1.5px] border-rule-soft')}>
          <span className="text-[15.5px]">{v.label}</span>
          <VisibilityTag v={profile[v.key]} />
        </li>
      ))}
    </ul>
  );
}

export const VisibilityTag = ({ v }: { v: Visibility }) => (
  <Tag tone={v === 'DIRECTORY' ? 'go' : 'neutral'}>{LABEL.visibility[v]}</Tag>
);

export function AcademicFields({ academic }: { academic: MemberDetail['academic'] }) {
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      <Field label="คณะ">{academic?.facultyTh}</Field>
      <Field label="สาขา">{academic?.majorTh}</Field>
      <Field label="ระดับการศึกษา">{academic?.degreeLevel ? LABEL.degree[academic.degreeLevel as DegreeLevel] : null}</Field>
      <Field label="ชั้นปี">{academic?.yearOfStudy ? `ปี ${academic.yearOfStudy}` : null}</Field>
      <Field label="ปีที่เข้าศึกษา (ค.ศ.)">{adYear(academic?.admissionYear)}</Field>
    </div>
  );
}

export function ContactList({ contacts, emptyAction }: { contacts: Contact[]; emptyAction?: ReactNode }) {
  if (!contacts.length) {
    return <EmptyState title="ยังไม่มีช่องทางติดต่อที่คุณเห็นได้" body="ช่องทางที่ตั้งเป็นส่วนตัวจะแสดงเฉพาะผู้ที่ได้รับสิทธิ์" action={emptyAction} />;
  }
  return (
    <ul className="flex flex-col">
      {contacts.map((c, i) => {
        const href = contactHref(c.kind, c.value);
        const external = href?.startsWith('https://');
        return (
          <li key={c.id ?? c.kind} className={cx('flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3.5', i > 0 && 'border-t-[1.5px] border-rule-soft')}>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] text-ink-3">{LABEL.contactKind[c.kind]}</div>
              {href ? (
                <a
                  href={href}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noopener noreferrer' : undefined}
                  className="inline-flex max-w-full items-center gap-1.5 text-[16px] font-semibold break-all text-brand-ink underline-offset-2 hover:underline"
                >
                  {c.value}
                  {external && (
                    <>
                      <ExternalLink className="size-4 shrink-0" aria-hidden />
                      <span className="sr-only">(เปิดในแท็บใหม่)</span>
                    </>
                  )}
                </a>
              ) : (
                <div className="text-[16px] font-semibold break-all">{c.value}</div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.isPrimary && (
                <Tag tone="dark">
                  <Star aria-hidden />
                  ช่องทางหลัก
                </Tag>
              )}
              <Tag>{LABEL.contactVisibility[c.visibility]}</Tag>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ProficiencyMeter({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={cx('h-2 w-4 rounded-full', n <= level ? 'bg-ink' : 'bg-ground-2')} />
        ))}
      </span>
      <span className="text-[14.5px] font-semibold">
        {LABEL.proficiency[level] ?? ''} <span className="num font-normal text-ink-3">({level}/5)</span>
      </span>
    </span>
  );
}

export const VerifiedTag = ({ skill }: { skill: Pick<MemberSkill, 'verificationStatus' | 'verifiedAt'> }) =>
  skill.verificationStatus === 'VERIFIED' ? (
    <Tag tone="go">
      <BadgeCheck aria-hidden />
      ยืนยันแล้ว
    </Tag>
  ) : (
    <Tag>ระบุเอง</Tag>
  );

export function SkillRow({ skill, actions }: { skill: MemberSkill; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2.5 py-4">
      <div className="min-w-0 flex-1 basis-[240px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[17px] font-semibold">{skill.nameTh}</span>
          <VerifiedTag skill={skill} />
        </div>
        <div className="mt-0.5 text-[14.5px] text-ink-3">
          {skill.categoryTh}
          {skill.nameEn && skill.nameEn !== skill.nameTh ? ` · ${skill.nameEn}` : ''}
          {skill.yearsExperience !== null && skill.yearsExperience !== undefined ? (
            <span className="num"> · ประสบการณ์ {Number(skill.yearsExperience)} ปี</span>
          ) : null}
        </div>
        <div className="mt-2">
          <ProficiencyMeter level={skill.proficiency} />
        </div>
        {skill.note && <p className="mt-2 max-w-[62ch] text-[15px] whitespace-pre-line text-ink-2">{skill.note}</p>}
        {skill.evidenceUrl && /^https:\/\//.test(skill.evidenceUrl) && (
          <a
            href={skill.evidenceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex max-w-full items-center gap-1.5 text-[15px] font-semibold break-all text-brand-ink underline-offset-2 hover:underline"
          >
            ดูหลักฐาน/ผลงาน
            <ExternalLink className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">(เปิดในแท็บใหม่)</span>
          </a>
        )}
        {skill.verificationStatus === 'VERIFIED' && skill.verifiedAt && (
          <p className="mt-1.5 text-[14px] text-ink-3">ยืนยันเมื่อ {thaiDateTime(skill.verifiedAt)}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Appointment history: table from 1024px, stacked rows below. */
export function AppointmentHistory({ rows }: { rows: MemberAppointmentRow[] }) {
  if (!rows.length) return <EmptyState title="ยังไม่มีประวัติตำแหน่ง" body="เมื่อได้รับการแต่งตั้งในวาระใด ประวัติจะแสดงที่นี่" />;
  return (
    <>
      <div className="hidden lg:block">
        <table className="w-full text-left text-[15px]">
          <thead>
            <tr className="border-b-[1.5px] border-rule-soft text-[14px] text-ink-3">
              <th scope="col" className="py-2.5 pr-3 font-semibold">วาระ</th>
              <th scope="col" className="py-2.5 pr-3 font-semibold">ตำแหน่ง</th>
              <th scope="col" className="py-2.5 pr-3 font-semibold">ช่วงเวลา</th>
              <th scope="col" className="py-2.5 font-semibold">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-b-[1.5px] border-rule-soft align-top last:border-0">
                <td className="py-3 pr-3">{a.termTh}</td>
                <td className="py-3 pr-3">
                  <div className="font-semibold">{a.positionTh}</div>
                  <div className="text-[14px] text-ink-3">{a.departmentTh ?? LABEL.tier[a.tier]}</div>
                </td>
                <td className="num py-3 pr-3 whitespace-nowrap">{thaiRange(a.startsOn, a.endsOn)}</td>
                <td className="py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <AppointmentStatusTag s={a.status} />
                    <Tag>{a.isPrimary ? 'ตำแหน่งหลัก' : 'ตำแหน่งรอง'}</Tag>
                  </div>
                  {a.endedReason && <p className="mt-1 max-w-[36ch] text-[14px] text-ink-3">{a.endedReason}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col lg:hidden">
        {rows.map((a, i) => (
          <li key={a.id} className={cx('py-3.5', i > 0 && 'border-t-[1.5px] border-rule-soft')}>
            <div className="text-[16.5px] font-semibold">{a.positionTh}</div>
            <div className="text-[14.5px] text-ink-3">
              {a.departmentTh ?? LABEL.tier[a.tier]} · {a.termTh}
            </div>
            <div className="num mt-1 text-[14.5px]">{thaiRange(a.startsOn, a.endsOn)}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <AppointmentStatusTag s={a.status} />
              <Tag>{a.isPrimary ? 'ตำแหน่งหลัก' : 'ตำแหน่งรอง'}</Tag>
            </div>
            {a.endedReason && <p className="mt-1.5 text-[14px] text-ink-3">{a.endedReason}</p>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[14px] text-ink-3">ช่วงเวลาแสดงตั้งแต่วันเริ่มถึงวันสุดท้ายที่ตำแหน่งมีผล</p>
    </>
  );
}

export function AccountFields({ account, footer }: { account: MemberDetail['account']; footer?: ReactNode }) {
  if (!account) {
    return (
      <div>
        <p className="text-[16px]">สมาชิกคนนี้ยังไม่มีบัญชีเข้าระบบ</p>
        <p className="mt-1 text-[14.5px] text-ink-3">ทะเบียนสร้างไว้ก่อนได้ บัญชีจะเชื่อมเมื่อสมาชิกตอบรับคำเชิญด้วยอีเมลที่ตรวจสอบแล้ว</p>
        {footer && <div className="mt-4 flex flex-wrap gap-2.5">{footer}</div>}
      </div>
    );
  }
  return (
    <div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Field label="สถานะบัญชี">
          <Tag tone={account.status === 'ACTIVE' ? 'go' : account.status === 'PENDING' ? 'brand' : account.status === 'BLOCKED' ? 'dark' : 'neutral'}>
            {LABEL.accountStatus[account.status]}
          </Tag>
        </Field>
        <Field label="อีเมลที่ใช้เข้าระบบ">{account.emailNormalized}</Field>
        <Field label="ยืนยันอีเมลเมื่อ">{account.verifiedAt ? thaiDateTime(account.verifiedAt) : null}</Field>
        <Field label="ใช้งานล่าสุด">{account.lastSeenAt ? thaiDateTime(account.lastSeenAt) : null}</Field>
      </div>
      {footer && <div className="mt-5 flex flex-wrap gap-2.5">{footer}</div>}
    </div>
  );
}

export function IdentityFields({ member }: { member: MemberDetail['member'] }) {
  const en = [member.firstNameEn, member.lastNameEn].filter(Boolean).join(' ');
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      <Field label="ชื่อ-นามสกุล (ไทย)">
        {[member.honorific, member.firstNameTh, member.lastNameTh].filter(Boolean).join(' ')}
      </Field>
      <Field label="ชื่อ-นามสกุล (อังกฤษ)">{en || null}</Field>
      <Field label="ชื่อเล่น">{member.nickname}</Field>
      <Field label="รหัสสมาชิก">
        <span className="docno text-ink">{member.memberCode}</span>
      </Field>
      <Field label="ประเภทสมาชิก">{LABEL.memberType[member.memberType]}</Field>
      <Field label="วันที่เข้าร่วม">{member.joinedOn ? thaiDate(member.joinedOn) : null}</Field>
    </div>
  );
}

export function LinkButton({ to, children, variant = 'secondary' }: { to: string; children: ReactNode; variant?: 'secondary' | 'ghost' }) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex h-11 items-center justify-center gap-2 rounded-[14px] px-3.5 text-[15px] font-semibold whitespace-nowrap [&_svg]:size-[19px]',
        variant === 'secondary'
          ? 'bg-paper text-ink shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]'
          : 'text-ink-2 hover:bg-ink/[0.06] hover:text-ink'
      )}
    >
      {children}
    </Link>
  );
}
