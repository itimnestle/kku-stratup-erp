import { Eye, Lock, Pencil, Plus, QrCode, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from '../../../lib/router';
import { LABEL, VISIBILITIES, type Visibility } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, cx, EmptyState, Field, Tag, TextField } from '../../../ui/primitives';
import { patch } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import type { MemberDetail } from '../../types';
import { CompletionMeter, Loadable, MemberStatusTag, Panel, thaiDate } from '../../ui';
import {
  AccountFields,
  AcademicFields,
  AppointmentHistory,
  ContactList,
  FormSheet,
  PhotoControl,
  positionLine,
  primaryAppointment,
  ProfileTexts,
  VISIBILITY_FIELDS,
  VisibilityTag,
  type VisibilityKey,
} from './common';
import { CardQrSheet } from '../card/CardQrSheet';
import { ContactsSheet } from './ContactsEditor';
import { profileTextDiff, profileTextsFrom, ProfileTextInputs, type ProfileTextDraft } from './forms';
import { MySkills } from './SkillsEditor';

const PHOTO_BUTTON = 'my-photo-button';
const ADMIN_FIELDS = new Set(['faculty', 'major', 'year_of_study']);
const TEXT_FIELDS = new Set(['nickname', 'personal_motto', 'personal_vision', 'club_vision', 'about_me']);

export function MyProfilePage() {
  const res = useV1<MemberDetail>('/me/profile');
  const d = res.data;
  return (
    <>
      <PageHeader title="โปรไฟล์ของฉัน" />
      <PageBody>
        {res.status === 403 ? (
          <EmptyState
            icon={<UserRound />}
            title="ยังเปิดโปรไฟล์ไม่ได้"
            body={`${res.error ?? ''} — เมื่อบัญชีของคุณเชื่อมกับทะเบียนสมาชิกและได้รับการแต่งตั้งหรือมอบสิทธิ์แล้ว หน้านี้จะใช้งานได้ หากรอนานผิดปกติ ติดต่อผู้ดูแลทะเบียนของชมรม`}
            action={
              <Link to="/home">
                <Button>กลับหน้าแรก</Button>
              </Link>
            }
          />
        ) : (
          <Loadable loading={res.loading && !d} error={d ? null : res.error} status={res.status} onRetry={() => void res.reload()}>
            {d && <Profile detail={d} reload={() => void res.reload()} />}
          </Loadable>
        )}
      </PageBody>
    </>
  );
}

function Profile({ detail, reload }: { detail: MemberDetail; reload: () => void }) {
  const { can, refresh } = useP1();
  const toast = useToast();
  const canEdit = can('profile.self.update');
  const m = detail.member;
  const primary = primaryAppointment(detail.appointments);
  const [textsOpen, setTextsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const missing = detail.completion?.missing ?? [];

  const prompt = (key: string) => {
    if (key === 'photo') document.getElementById(PHOTO_BUTTON)?.focus();
    else if (TEXT_FIELDS.has(key)) setTextsOpen(true);
    else if (key === 'contacts') setContactsOpen(true);
    else if (key === 'skills') document.getElementById('my-skills')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="card flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-start sm:px-6">
        <PhotoControl
          memberId={m.id}
          name={m.firstNameTh}
          hasPhoto={Boolean(detail.profile?.hasPhoto)}
          endpoint="/me/photo"
          editable={canEdit}
          buttonId={PHOTO_BUTTON}
          onChanged={(_has, msg) => {
            toast(msg);
            reload();
            void refresh();
          }}
        />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h2 className="text-[24px] leading-tight font-bold break-words sm:text-[26px]">
            {[m.honorific, m.firstNameTh, m.lastNameTh].filter(Boolean).join(' ')}
          </h2>
          <p className="mt-0.5 text-[17px] text-ink-2">{m.nickname ? `ชื่อเล่น ${m.nickname}` : 'ยังไม่ได้ใส่ชื่อเล่น'}</p>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <MemberStatusTag s={m.status} />
            <span className="docno text-[14px]">{m.memberCode}</span>
          </div>
          <p className="mt-3 text-[16px] font-semibold">{positionLine(primary) ?? <span className="font-normal text-ink-3">ยังไม่มีตำแหน่งที่มีผล</span>}</p>
          {(m.status === 'ACTIVE' || m.status === 'ALUMNI') && (
            <>
              <Button variant="dark" icon={<QrCode />} className="mt-4 max-sm:w-full" onClick={() => setQrOpen(true)}>
                แสดง QR บัตรของฉัน
              </Button>
              <CardQrSheet memberId={m.id} name={[m.honorific, m.firstNameTh, m.lastNameTh].filter(Boolean).join(' ')} open={qrOpen} onClose={() => setQrOpen(false)} />
            </>
          )}
          {canEdit && (
            <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:justify-start">
              <Button variant="primary" icon={<Pencil />} onClick={() => setTextsOpen(true)}>
                แก้ไขแนะนำตัว
              </Button>
              <Button icon={<Eye />} onClick={() => setPrivacyOpen(true)}>
                ความเป็นส่วนตัว
              </Button>
            </div>
          )}
        </div>
      </section>

      {detail.completion && (
        <Panel title="ความครบถ้วนของโปรไฟล์">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <CompletionMeter percent={detail.completion.percent} />
            <p className="min-w-0 flex-1 basis-[240px] text-[15.5px] text-ink-2">
              {missing.length === 0
                ? 'ครบทุกหัวข้อแล้ว ขอบคุณที่ช่วยให้ทีมรู้จักคุณมากขึ้น'
                : 'เพิ่มหัวข้อด้านล่างเพื่อให้เพื่อนในชมรมรู้จักคุณ หัวข้อที่ไม่อยากเปิดเผย ตั้งเป็นส่วนตัวได้'}
            </p>
          </div>
          {missing.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {missing.map((k) => {
                const label = LABEL.missing[k] ?? k;
                if (ADMIN_FIELDS.has(k) || !canEdit) {
                  return (
                    <li key={k} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ground px-4 text-[15px] text-ink-2">
                      <Lock className="size-4" aria-hidden />
                      {label}
                      {ADMIN_FIELDS.has(k) && <span className="text-[13.5px] text-ink-3">(แจ้งผู้ดูแลทะเบียน)</span>}
                    </li>
                  );
                }
                return (
                  <li key={k}>
                    <Button size="sm" icon={<Plus />} onClick={() => prompt(k)}>
                      เพิ่ม{label}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel
            title="แนะนำตัว"
            action={
              canEdit ? (
                <Button size="sm" icon={<Pencil />} onClick={() => setTextsOpen(true)}>
                  แก้ไข
                </Button>
              ) : undefined
            }
          >
            <ProfileTexts
              profile={detail.profile}
              emptyAction={
                canEdit ? (
                  <Button icon={<Plus />} onClick={() => setTextsOpen(true)}>
                    เขียนแนะนำตัว
                  </Button>
                ) : undefined
              }
            />
          </Panel>

          <Panel
            title="ช่องทางติดต่อ"
            action={
              canEdit ? (
                <Button size="sm" icon={<Pencil />} onClick={() => setContactsOpen(true)}>
                  แก้ไข
                </Button>
              ) : undefined
            }
          >
            <ContactList
              contacts={detail.contacts}
              emptyAction={
                canEdit ? (
                  <Button icon={<Plus />} onClick={() => setContactsOpen(true)}>
                    เพิ่มช่องทางติดต่อ
                  </Button>
                ) : undefined
              }
            />
          </Panel>

          <section id="my-skills" className="scroll-mt-6">
            <Panel title="ทักษะ">
              {canEdit ? (
                <>
                  <MySkills skills={detail.skills} onChanged={reload} />
                  <p className="mt-3 text-[14px] text-ink-3">การแก้ไขทักษะที่ “ยืนยันแล้ว” จะทำให้สถานะกลับเป็น “ระบุเอง” จนกว่าหัวหน้าฝ่ายจะยืนยันใหม่</p>
                </>
              ) : (
                <ReadOnlySkills detail={detail} />
              )}
            </Panel>
          </section>

          <Panel title="ประวัติตำแหน่ง">
            <AppointmentHistory rows={detail.appointments} />
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {detail.profile && (
            <Panel
              title="ใครเห็นอะไรได้บ้าง"
              action={
                canEdit ? (
                  <Button size="sm" icon={<Pencil />} onClick={() => setPrivacyOpen(true)}>
                    ตั้งค่า
                  </Button>
                ) : undefined
              }
            >
              <ul className="flex flex-col">
                {VISIBILITY_FIELDS.map((v, i) => (
                  <li key={v.key} className={cx('flex flex-wrap items-center justify-between gap-2 py-3', i > 0 && 'border-t-[1.5px] border-rule-soft')}>
                    <span className="text-[15.5px]">{v.label}</span>
                    <VisibilityTag v={detail.profile![v.key]} />
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[14px] text-ink-3">ผู้ดูแลที่ได้รับสิทธิ์ยังเห็นข้อมูลทะเบียนตามหน้าที่ ช่องทางติดต่อตั้งค่าแยกรายช่องทาง</p>
            </Panel>
          )}

          <Panel title="ข้อมูลทะเบียน">
            <div className="flex flex-col gap-4">
              <Field label="ชื่อ-นามสกุล (ไทย)">{[m.honorific, m.firstNameTh, m.lastNameTh].filter(Boolean).join(' ')}</Field>
              <Field label="ชื่อ-นามสกุล (อังกฤษ)">{[m.firstNameEn, m.lastNameEn].filter(Boolean).join(' ') || null}</Field>
              {detail.private && <Field label="รหัสนักศึกษา">{detail.private.studentId}</Field>}
              <Field label="ประเภทสมาชิก">{LABEL.memberType[m.memberType]}</Field>
              <Field label="วันที่เข้าร่วม">{m.joinedOn ? thaiDate(m.joinedOn) : null}</Field>
            </div>
            <div className="mt-5 border-t-[1.5px] border-rule-soft pt-4">
              <AcademicFields academic={detail.academic} />
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-[14px] bg-ground px-4 py-3 text-[14.5px] text-ink-2">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
              ชื่อ รหัสนักศึกษา และข้อมูลการศึกษาเป็นข้อมูลทะเบียน ติดต่อผู้ดูแลทะเบียนเพื่อแก้ไข
            </p>
          </Panel>

          <Panel title="บัญชีของฉัน">
            <AccountFields account={detail.account} />
          </Panel>
        </div>
      </div>

      {canEdit && (
        <>
          <TextsSheet open={textsOpen} onClose={() => setTextsOpen(false)} detail={detail} onSaved={reload} onReload={reload} />
          <PrivacySheet open={privacyOpen} onClose={() => setPrivacyOpen(false)} detail={detail} onSaved={reload} onReload={reload} />
          <ContactsSheet open={contactsOpen} onClose={() => setContactsOpen(false)} path="/me/contacts" contacts={detail.contacts} onSaved={reload} />
        </>
      )}
    </div>
  );
}

function ReadOnlySkills({ detail }: { detail: MemberDetail }) {
  if (!detail.skills.length) return <p className="text-[15.5px] text-ink-3">ยังไม่มีทักษะ</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {detail.skills.map((s) => (
        <li key={s.skillId}>
          <Tag tone={s.verificationStatus === 'VERIFIED' ? 'go' : 'neutral'}>
            {s.nameTh} · {LABEL.proficiency[s.proficiency]}
          </Tag>
        </li>
      ))}
    </ul>
  );
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  detail: MemberDetail;
  onSaved: () => void;
  onReload: () => void;
}

function TextsSheet({ open, onClose, detail, onSaved, onReload }: SheetProps) {
  const toast = useToast();
  const [nickname, setNickname] = useState(detail.member.nickname ?? '');
  const [texts, setTexts] = useState<ProfileTextDraft>(() => profileTextsFrom(detail.profile));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setNickname(detail.member.nickname ?? '');
      setTexts(profileTextsFrom(detail.profile));
    }
  }
  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title="แก้ไขแนะนำตัว"
      wide
      onReload={onReload}
      onSubmit={async () => {
        const body: Record<string, unknown> = { version: detail.member.version };
        if (nickname.trim() !== (detail.member.nickname ?? '')) body.nickname = nickname.trim() || null;
        const diff = profileTextDiff(profileTextsFrom(detail.profile), texts);
        if (Object.keys(diff).length) body.profile = diff;
        if (Object.keys(body).length === 1) {
          onClose();
          return;
        }
        await patch('/me/profile', body);
        toast('บันทึกโปรไฟล์แล้ว');
        onSaved();
        onClose();
      }}
    >
      {(fe) => (
        <>
          <TextField label="ชื่อเล่น" value={nickname} maxLength={100} onChange={(e) => setNickname(e.target.value)} error={fe.nickname} />
          <p className="text-[15px] text-ink-3">
            ทุกช่องไม่บังคับ เขียนเท่าที่สะดวก ข้อความแสดงเป็นตัวอักษรธรรมดา · ใครเห็นได้บ้างตั้งที่ “ความเป็นส่วนตัว”
          </p>
          <ProfileTextInputs value={texts} onChange={setTexts} errors={fe} />
        </>
      )}
    </FormSheet>
  );
}

function PrivacySheet({ open, onClose, detail, onSaved, onReload }: SheetProps) {
  const toast = useToast();
  const initial = (): Record<VisibilityKey, Visibility> => ({
    identityVisibility: detail.profile?.identityVisibility ?? 'DIRECTORY',
    photoVisibility: detail.profile?.photoVisibility ?? 'DIRECTORY',
    skillsVisibility: detail.profile?.skillsVisibility ?? 'DIRECTORY',
    academicVisibility: detail.profile?.academicVisibility ?? 'DIRECTORY',
  });
  const [vis, setVis] = useState(initial);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setVis(initial());
  }
  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title="ความเป็นส่วนตัว"
      onReload={onReload}
      onSubmit={async () => {
        const before = initial();
        const diff: Partial<Record<VisibilityKey, Visibility>> = {};
        for (const f of VISIBILITY_FIELDS) if (vis[f.key] !== before[f.key]) diff[f.key] = vis[f.key];
        if (!Object.keys(diff).length) {
          onClose();
          return;
        }
        await patch('/me/profile', { version: detail.member.version, profile: diff });
        toast('บันทึกการตั้งค่าแล้ว');
        onSaved();
        onClose();
      }}
    >
      {(fe) => (
        <>
          <p className="text-[15.5px] text-ink-2">
            เลือกว่าเพื่อนในชมรมจะเห็นข้อมูลแต่ละส่วนในสมุดรายชื่อหรือไม่ ชื่อจริงและตำแหน่งในชมรมยังแสดงตามปกติ
          </p>
          {VISIBILITY_FIELDS.map((f) => (
            <fieldset key={f.key} className="rounded-[18px] bg-ground p-4">
              <legend className="sr-only">{f.label}</legend>
              <p className="text-[16px] font-semibold" aria-hidden>
                {f.label}
              </p>
              <p className="text-[14px] text-ink-3">{f.help}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {VISIBILITIES.map((v) => (
                  <label
                    key={v}
                    className={cx(
                      'flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-[15px] select-none',
                      vis[f.key] === v ? 'bg-paper font-semibold shadow-[inset_0_0_0_2px_var(--color-ink)]' : 'bg-paper/60'
                    )}
                  >
                    <input
                      type="radio"
                      name={f.key}
                      checked={vis[f.key] === v}
                      onChange={() => setVis((s) => ({ ...s, [f.key]: v }))}
                      className="size-5 shrink-0 accent-brand"
                    />
                    {LABEL.visibility[v]}
                  </label>
                ))}
              </div>
              {fe[`profile.${f.key}`] && <p className="mt-1.5 text-[14px] font-medium text-brand-ink">{fe[`profile.${f.key}`]}</p>}
            </fieldset>
          ))}
        </>
      )}
    </FormSheet>
  );
}
