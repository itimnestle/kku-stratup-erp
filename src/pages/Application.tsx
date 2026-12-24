import { LogOut } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { errorMessage, put } from '../lib/api';
import { useSession } from '../lib/session';
import { signOutUser } from '../lib/supabase';
import { DEPARTMENT, DIVISIONS, FIELD, LABELS, type Division, type Profile } from '../shared/erp';
import { Logo } from '../app/Shell';
import { dateShort } from '../lib/format';
import { RouteLine, type RouteStop } from '../ui/Card';
import { Button, SelectField, Tag, TextArea, TextField } from '../ui/primitives';

export interface ProfileForm {
  displayName: string;
  studentId: string;
  faculty: string;
  yearLevel: string;
  division: string;
  phone: string;
  lineId: string;
  motivation: string;
}

export function toForm(p: Profile): ProfileForm {
  return {
    displayName: p.displayName,
    studentId: p.studentId ?? '',
    faculty: p.faculty ?? '',
    yearLevel: p.yearLevel ? String(p.yearLevel) : '',
    division: p.division ?? '',
    phone: p.phone ?? '',
    lineId: p.lineId ?? '',
    motivation: p.motivation ?? '',
  };
}

export function fromForm(f: ProfileForm) {
  return {
    ...f,
    yearLevel: f.yearLevel ? Number(f.yearLevel) : null,
    division: (f.division || null) as Division | null,
  };
}

/** The membership fields, shared by the application and the profile page. */
export function ProfileFields({
  form,
  set,
  withMotivation,
  departmentFixed,
}: {
  form: ProfileForm;
  set: (patch: Partial<ProfileForm>) => void;
  withMotivation?: boolean;
  /** The member's position sets the department, so it is shown but not editable here. */
  departmentFixed?: boolean;
}) {
  return (
    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
      <TextField
        label="ชื่อ-นามสกุล"
        required
        maxLength={FIELD.NAME}
        value={form.displayName}
        onChange={(e) => set({ displayName: e.target.value })}
        className="sm:col-span-2"
      />
      <TextField label="รหัสนักศึกษา" inputMode="numeric" maxLength={20} value={form.studentId} onChange={(e) => set({ studentId: e.target.value })} />
      <SelectField
        label="ชั้นปี"
        value={form.yearLevel}
        onChange={(e) => set({ yearLevel: e.target.value })}
        placeholder="เลือกชั้นปี"
        options={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `ปี ${n}` }))}
      />
      <TextField label="คณะ" maxLength={FIELD.NAME} value={form.faculty} onChange={(e) => set({ faculty: e.target.value })} placeholder="เช่น วิศวกรรมศาสตร์" />
      <SelectField
        label={withMotivation ? 'ฝ่ายที่สนใจ' : 'ฝ่าย'}
        hint={departmentFixed ? 'กำหนดตามตำแหน่งในคณะทำงาน' : undefined}
        disabled={departmentFixed}
        value={form.division}
        onChange={(e) => set({ division: e.target.value })}
        placeholder="ยังไม่เลือก"
        options={DIVISIONS.map((d) => ({ value: d, label: DEPARTMENT[d].th }))}
      />
      <TextField label="เบอร์โทร" inputMode="tel" maxLength={20} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
      <TextField label="LINE ID" maxLength={FIELD.SHORT} value={form.lineId} onChange={(e) => set({ lineId: e.target.value })} />
      {withMotivation && (
        <TextArea
          label="ทำไมอยากเข้าชมรม"
          maxLength={FIELD.LONG}
          rows={4}
          value={form.motivation}
          onChange={(e) => set({ motivation: e.target.value })}
          placeholder="เล่าสั้นๆ ว่าสนใจด้านไหน อยากทำอะไรกับชมรม"
          className="sm:col-span-2"
        />
      )}
    </div>
  );
}

/** What a signed-in person sees before they are an active member. */
export function ApplicationPage() {
  const { profile, setProfile } = useSession();
  const [form, setForm] = useState<ProfileForm>(() => toForm(profile!));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (!profile) return null;

  const status = profile.status;
  const editable = status === 'pending' || status === 'rejected';
  const submitted = Boolean(profile.studentId && profile.motivation);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setProfile(await put<Profile>('/me', fromForm(form)));
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const stops: RouteStop[] =
    status === 'rejected'
      ? [
          { label: 'ส่งใบสมัคร', sub: dateShort(profile.createdAt), state: 'done' },
          { label: 'ไม่ผ่าน', sub: profile.approvedAt ? dateShort(profile.approvedAt) : null, state: 'stopped' },
          { label: 'เป็นสมาชิก', state: 'todo' },
        ]
      : [
          { label: 'กรอกข้อมูล', state: submitted ? 'done' : 'now' },
          { label: 'กรรมการพิจารณา', sub: submitted ? 'ตอนนี้' : null, state: submitted ? 'now' : 'todo' },
          { label: 'เป็นสมาชิก', state: 'todo' },
        ];

  return (
    <main className="min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-[680px]">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Logo />
          <Button variant="ghost" size="sm" icon={<LogOut />} onClick={() => void signOutUser()}>
            ออกจากระบบ
          </Button>
        </div>

        <h1 className="text-[28px] leading-tight font-bold md:text-[34px]">ใบสมัครสมาชิก</h1>
        <p className="mt-1.5 max-w-[56ch] text-[16px] text-ink-3">
          {status === 'pending' &&
            (submitted
              ? 'ส่งใบสมัครแล้ว กรรมการกำลังพิจารณา แก้ไขข้อมูลได้จนกว่าจะได้รับการพิจารณา'
              : 'กรอกข้อมูลให้ครบแล้วกดส่ง กรรมการชมรมจะพิจารณารับเข้าเป็นสมาชิก')}
          {status === 'rejected' && 'ใบสมัครครั้งก่อนไม่ผ่านการพิจารณา แก้ไขข้อมูลแล้วส่งใหม่ได้'}
          {status === 'alumni' && 'คุณเป็นศิษย์เก่าของชมรม หากต้องการกลับมาใช้งาน ติดต่อกรรมการ'}
          {status === 'inactive' && 'สมาชิกภาพของคุณถูกพักไว้ ติดต่อกรรมการเพื่อเปิดใช้งานอีกครั้ง'}
        </p>

        {editable && (
          <div className="card mt-6 px-4 py-5">
            <RouteLine stops={stops} />
          </div>
        )}

        <form onSubmit={submit} className="card mt-4 px-5 pt-6 pb-6 sm:px-8">
          {editable ? (
            <ProfileFields form={form} set={(p) => setForm((f) => ({ ...f, ...p }))} withMotivation />
          ) : (
            <div className="flex items-center gap-3">
              <Tag>{LABELS.status[status]}</Tag>
              <span className="text-[16px] font-semibold">{profile.displayName}</span>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-5 text-[15px] font-medium text-brand-ink">
              {error}
            </p>
          )}
          {editable && (
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" size="lg" busy={busy} className="w-full sm:w-auto">
                {submitted ? 'บันทึกการแก้ไข' : 'ส่งใบสมัคร'}
              </Button>
              {saved && (
                <span role="status" className="text-[15.5px] font-semibold text-go">
                  บันทึกแล้ว
                </span>
              )}
            </div>
          )}
        </form>
      </div>
    </main>
  );
}
