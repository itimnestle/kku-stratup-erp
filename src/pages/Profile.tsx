import { useState, type FormEvent } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { errorMessage, put } from '../lib/api';
import { dateTH } from '../lib/format';
import { useSession } from '../lib/session';
import { LABELS, positionLabel, positionOf, type Profile } from '../shared/erp';
import { Avatar, Button, Tag } from '../ui/primitives';
import { fromForm, ProfileFields, toForm, type ProfileForm } from './Application';

export function ProfilePage() {
  const { profile, setProfile } = useSession();
  const [form, setForm] = useState<ProfileForm>(() => toForm(profile!));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  if (!profile) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      setProfile(await put<Profile>('/me', fromForm(form)));
      setNote({ text: 'บันทึกแล้ว', ok: true });
    } catch (err) {
      setNote({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="โปรไฟล์ของฉัน" description="ข้อมูลที่กรรมการและเพื่อนในชมรมเห็น" />
      <PageBody className="max-w-[780px]">
        <section className="flex flex-wrap items-center gap-4 rounded-[24px] bg-ink px-5 py-5 text-white sm:px-7">
          <Avatar name={profile.displayName} size="lg" className="bg-white text-ink" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[22px] font-bold">{profile.displayName}</div>
            <div className="truncate text-[15px] text-white/70">{profile.email}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Tag className="bg-white/15 text-white">{LABELS.role[profile.role]}</Tag>
              {positionLabel(profile.position) && <Tag className="bg-white/15 text-white">{positionLabel(profile.position)}</Tag>}
            </div>
          </div>
          {profile.status === 'active' && (
            <p className="w-full text-[14.5px] text-white/70 sm:w-auto sm:text-right">
              สมาชิกตั้งแต่
              <span className="num block text-[16px] font-semibold text-white">{dateTH(profile.approvedAt ?? profile.createdAt)}</span>
            </p>
          )}
        </section>
        <form onSubmit={submit} className="card mt-5 px-5 pt-6 pb-6 sm:px-7">
          <ProfileFields form={form} set={(p) => setForm((f) => ({ ...f, ...p }))} departmentFixed={Boolean(positionOf(profile.position)?.department)} />
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" size="lg" busy={busy} className="w-full sm:w-auto">
              บันทึก
            </Button>
            {note && (
              <span role="status" className={note.ok ? 'text-[15.5px] font-semibold text-go' : 'text-[15.5px] font-semibold text-brand-ink'}>
                {note.text}
              </span>
            )}
          </div>
        </form>
      </PageBody>
    </>
  );
}
