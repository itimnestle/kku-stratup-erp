import { ArrowRightLeft, BadgeCheck, Pencil, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { LABEL, type Visibility } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, cx, EmptyState, Field, Spinner, TabRow, Tag } from '../../../ui/primitives';
import { post } from '../../api';
import { useQueryState, useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import type { MemberDetail, MemberSkill } from '../../types';
import { CompletionMeter, ErrorBanner, Loadable, MemberStatusTag, Panel, thaiDateTime } from '../../ui';
import {
  AccountFields,
  AcademicFields,
  AppointmentHistory,
  ContactList,
  friendly,
  IdentityFields,
  LinkButton,
  PhotoControl,
  positionLine,
  primaryAppointment,
  ProfileTexts,
  SkillRow,
  VisibilitySummary,
  type AuditRow,
} from './common';
import { ContactsSheet } from './ContactsEditor';
import { EditMemberSheet, StatusSheet, type EditSection } from './forms';

type Tab = 'overview' | 'academic' | 'contacts' | 'skills' | 'positions' | 'account' | 'audit';

export function MemberDetailPage({ id }: { id: string }) {
  const res = useV1<MemberDetail>(`/members/${id}`);
  const d = res.data;
  return (
    <>
      <PageHeader title="ข้อมูลสมาชิก" back={{ to: '/core-team', label: 'คณะทำงาน' }} />
      <PageBody>
        <Loadable loading={res.loading && !d} error={d ? null : res.error} status={res.status} onRetry={() => void res.reload()}>
          {d && res.error && (
            <div className="mb-4">
              <ErrorBanner error={new Error(res.error)} />
            </div>
          )}
          {d && <Detail detail={d} reload={() => void res.reload()} />}
        </Loadable>
      </PageBody>
    </>
  );
}

function Detail({ detail, reload }: { detail: MemberDetail; reload: () => void }) {
  const { can, refresh } = useP1();
  const toast = useToast();
  const m = detail.member;
  const [tab, setTab] = useQueryState('tab', 'overview');
  const [edit, setEdit] = useState<EditSection | null>(null);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const primary = primaryAppointment(detail.appointments);
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'overview', label: 'ภาพรวม' },
    { value: 'academic', label: 'การศึกษา' },
    { value: 'contacts', label: 'ช่องทางติดต่อ', count: detail.contacts.length },
    { value: 'skills', label: 'ทักษะ', count: detail.skills.length },
    { value: 'positions', label: 'ตำแหน่ง', count: detail.appointments.length },
    { value: 'account', label: 'บัญชี' },
    ...(detail.can.audit ? [{ value: 'audit' as Tab, label: 'ประวัติ' }] : []),
  ];
  const current = (tabs.some((t) => t.value === tab) ? tab : 'overview') as Tab;
  const editBtn = (section: EditSection, label = 'แก้ไข') =>
    detail.can.update ? (
      <Button size="sm" icon={<Pencil />} onClick={() => setEdit(section)}>
        {label}
      </Button>
    ) : undefined;

  return (
    <div className="flex flex-col gap-5">
      {/* Identity plate */}
      <section className="card flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-start sm:px-6">
        <PhotoControl
          memberId={m.id}
          name={m.firstNameTh}
          hasPhoto={Boolean(detail.profile?.hasPhoto)}
          endpoint={`/members/${m.id}/photo`}
          editable={detail.can.update}
          onChanged={(_has, msg) => {
            toast(msg);
            reload();
            if (detail.isSelf) void refresh();
          }}
        />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h2 className="text-[24px] leading-tight font-bold break-words sm:text-[26px]">
            {[m.honorific, m.firstNameTh, m.lastNameTh].filter(Boolean).join(' ')}
          </h2>
          {m.nickname && <p className="mt-0.5 text-[17px] text-ink-2">ชื่อเล่น {m.nickname}</p>}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <MemberStatusTag s={m.status} />
            <Tag>{LABEL.memberType[m.memberType]}</Tag>
            <span className="docno text-[14px]">{m.memberCode}</span>
          </div>
          <p className="mt-3 text-[16px] font-semibold">{positionLine(primary) ?? <span className="font-normal text-ink-3">ยังไม่มีตำแหน่งที่มีผล</span>}</p>
          {primary && <p className="text-[14.5px] text-ink-3">{primary.termTh}</p>}
          {detail.completion && (
            <div className="mt-4 flex justify-center sm:justify-start">
              <CompletionMeter percent={detail.completion.percent} />
            </div>
          )}
        </div>
        {(detail.can.update || detail.can.archive) && (
          <div className="flex flex-wrap justify-center gap-2.5 sm:flex-col sm:items-stretch">
            {detail.can.update && (
              <Button variant="primary" icon={<Pencil />} onClick={() => setEdit('identity')}>
                แก้ไขข้อมูล
              </Button>
            )}
            {detail.can.archive && (
              <Button icon={<ArrowRightLeft />} onClick={() => setStatusOpen(true)}>
                เปลี่ยนสถานะ
              </Button>
            )}
          </div>
        )}
      </section>

      <TabRow value={current} onChange={(v) => setTab(v)} tabs={tabs} />

      <div role="tabpanel" aria-label={tabs.find((t) => t.value === current)?.label}>
        {current === 'overview' && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Panel title="แนะนำตัว" action={editBtn('profile')}>
              <ProfileTexts profile={detail.profile} />
            </Panel>
            <div className="flex flex-col gap-5">
              <Panel title="ข้อมูลบุคคล" action={editBtn('identity')}>
                <IdentityFields member={m} />
              </Panel>
              {detail.private && (
                <Panel title="ข้อมูลจำกัดสิทธิ์" action={detail.can.editPrivate ? editBtn('private') : undefined}>
                  <div className="flex flex-col gap-4">
                    <Field label="รหัสนักศึกษา">{detail.private.studentId}</Field>
                    <Field label="บันทึกภายใน">
                      {detail.private.internalNote && <span className="whitespace-pre-line">{detail.private.internalNote}</span>}
                    </Field>
                    <p className="text-[14px] text-ink-3">การเปิดดูส่วนนี้ถูกบันทึกในประวัติการใช้งาน</p>
                  </div>
                </Panel>
              )}
              {detail.profile && (
                <Panel title="การแสดงในสมุดรายชื่อ">
                  <VisibilitySummary profile={detail.profile} />
                  <p className="mt-2 text-[14px] text-ink-3">เจ้าของโปรไฟล์เป็นผู้ตั้งค่าเอง</p>
                </Panel>
              )}
            </div>
          </div>
        )}

        {current === 'academic' && (
          <Panel title="ข้อมูลการศึกษา" action={editBtn('academic')}>
            {detail.academic ? (
              <AcademicFields academic={detail.academic} />
            ) : (
              <p className="text-[16px] text-ink-3">ยังไม่มีข้อมูลการศึกษา (ไม่บังคับสำหรับอาจารย์ที่ปรึกษาและศิษย์เก่า)</p>
            )}
            {detail.profile && (
              <p className="mt-4 text-[14px] text-ink-3">
                สมุดรายชื่อ: <VisibilityText v={detail.profile.academicVisibility} />
              </p>
            )}
          </Panel>
        )}

        {current === 'contacts' && (
          <Panel
            title="ช่องทางติดต่อ"
            action={
              detail.can.update ? (
                <Button size="sm" icon={<Pencil />} onClick={() => setContactsOpen(true)}>
                  แก้ไข
                </Button>
              ) : undefined
            }
          >
            <ContactList contacts={detail.contacts} />
          </Panel>
        )}

        {current === 'skills' && <SkillsTab detail={detail} reload={reload} />}

        {current === 'positions' && (
          <Panel
            title="ประวัติตำแหน่ง"
            action={
              can('appointments.manage') ? <LinkButton to="/organization/appointments">จัดการตำแหน่ง</LinkButton> : undefined
            }
          >
            <AppointmentHistory rows={detail.appointments} />
          </Panel>
        )}

        {current === 'account' && (
          <Panel title="บัญชีเข้าระบบ">
            <AccountFields
              account={detail.account}
              footer={
                <>
                  {detail.account && can('accounts.manage') && <LinkButton to="/admin/users">จัดการบัญชีผู้ใช้</LinkButton>}
                  {!detail.account && can('invitations.manage') && <LinkButton to="/admin/invitations">ส่งคำเชิญ</LinkButton>}
                  {can('roles.read') && <LinkButton to="/admin/roles">ดูบทบาทและสิทธิ์</LinkButton>}
                </>
              }
            />
          </Panel>
        )}

        {current === 'audit' && detail.can.audit && <AuditTab memberId={m.id} />}
      </div>

      {detail.can.update && (
        <>
          <EditMemberSheet section={edit} onClose={() => setEdit(null)} detail={detail} onSaved={reload} onReload={reload} />
          <ContactsSheet
            open={contactsOpen}
            onClose={() => setContactsOpen(false)}
            path={`/members/${m.id}/contacts`}
            contacts={detail.contacts}
            onSaved={reload}
          />
        </>
      )}
      {detail.can.archive && (
        <StatusSheet
          open={statusOpen}
          onClose={() => setStatusOpen(false)}
          detail={detail}
          onSaved={() => {
            reload();
            if (detail.isSelf) void refresh();
          }}
        />
      )}
    </div>
  );
}

const VisibilityText = ({ v }: { v: Visibility }) => <span className="font-semibold text-ink-2">{LABEL.visibility[v]}</span>;

function SkillsTab({ detail, reload }: { detail: MemberDetail; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const verify = async (s: MemberSkill) => {
    const verified = s.verificationStatus !== 'VERIFIED';
    setBusy(s.skillId);
    setError(null);
    try {
      await post(`/members/${detail.member.id}/skills/${s.skillId}/verify`, { expectedUpdatedAt: s.updatedAt, verified });
      toast(verified ? `ยืนยันทักษะ “${s.nameTh}” แล้ว` : `ยกเลิกการยืนยัน “${s.nameTh}” แล้ว`);
      reload();
    } catch (e) {
      setError(e);
      reload();
    } finally {
      setBusy(null);
    }
  };
  return (
    <Panel title="ทักษะ">
      {error ? (
        <div className="mb-3">
          <ErrorBanner error={friendly(error)} />
        </div>
      ) : null}
      {detail.skills.length === 0 ? (
        <EmptyState title="ยังไม่ได้ระบุทักษะ" body="สมาชิกเพิ่มทักษะเองได้จากหน้าโปรไฟล์ของตน" />
      ) : (
        <ul>
          {detail.skills.map((s, i) => (
            <li key={s.skillId} className={cx(i > 0 && 'border-t-[1.5px] border-rule-soft')}>
              <SkillRow
                skill={s}
                actions={
                  detail.can.verifySkills ? (
                    <Button
                      size="sm"
                      variant={s.verificationStatus === 'VERIFIED' ? 'ghost' : 'secondary'}
                      icon={s.verificationStatus === 'VERIFIED' ? <Undo2 /> : <BadgeCheck />}
                      busy={busy === s.skillId}
                      disabled={busy !== null && busy !== s.skillId}
                      onClick={() => void verify(s)}
                    >
                      {s.verificationStatus === 'VERIFIED' ? 'ยกเลิกการยืนยัน' : 'ยืนยันทักษะ'}
                    </Button>
                  ) : undefined
                }
              />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[14px] text-ink-3">
        {detail.can.verifySkills
          ? 'ยืนยันเมื่อเห็นผลงานหรือหลักฐานจริง ถ้าเจ้าของแก้ไขทักษะภายหลัง สถานะจะกลับเป็น “ระบุเอง”'
          : 'ทักษะที่ “ยืนยันแล้ว” ผ่านการตรวจโดยหัวหน้าฝ่ายหรือผู้ดูแลที่ได้รับสิทธิ์'}
      </p>
    </Panel>
  );
}

const ACTION_LABEL: Record<string, string> = {
  'member.create': 'สร้างทะเบียนสมาชิก',
  'member.update': 'แก้ไขข้อมูลสมาชิก',
  'member.status.change': 'เปลี่ยนสถานะสมาชิก',
  'member.contacts.update': 'แก้ไขช่องทางติดต่อ',
  'member.skill.update': 'แก้ไขทักษะ',
  'member.skill.remove': 'ลบทักษะ',
  'member.skill.verify': 'ยืนยันทักษะ',
  'member.skill.unverify': 'ยกเลิกการยืนยันทักษะ',
  'member.private.view': 'เปิดดูข้อมูลจำกัดสิทธิ์',
  'member.photo.update': 'เปลี่ยนรูปโปรไฟล์',
  'member.photo.remove': 'ลบรูปโปรไฟล์',
  'profile.self.update': 'เจ้าของแก้ไขโปรไฟล์',
  'appointment.create': 'แต่งตั้งตำแหน่ง',
  'appointment.activate': 'อนุมัติตำแหน่ง',
  'appointment.end': 'สิ้นสุดตำแหน่ง',
  'appointment.cancel': 'ยกเลิกตำแหน่ง',
  'appointment.transfer': 'ย้ายตำแหน่ง/ฝ่าย',
  'appointment.reports_to': 'เปลี่ยนสายรายงาน',
  'account.link': 'เชื่อมบัญชีเข้าระบบ',
  'account.unlink': 'ยกเลิกการเชื่อมบัญชี',
  'account.status': 'เปลี่ยนสถานะบัญชี',
  'invitation.create': 'ส่งคำเชิญ',
  'invitation.accept': 'ตอบรับคำเชิญ',
  'invitation.revoke': 'ยกเลิกคำเชิญ',
  'role.grant': 'มอบสิทธิ์',
  'role.revoke': 'เพิกถอนสิทธิ์',
  'export.basic': 'ส่งออกข้อมูล',
  'export.sensitive': 'ส่งออกข้อมูลส่วนบุคคล',
};

function AuditTab({ memberId }: { memberId: string }) {
  const res = useV1<AuditRow[]>(`/members/${memberId}/audit`);
  const rows = res.data ?? [];
  return (
    <Panel
      title="ประวัติการเปลี่ยนแปลง"
      action={
        <LinkButton to="/admin/audit" variant="ghost">
          ดูบันทึกทั้งหมด
        </LinkButton>
      }
    >
      {res.loading && !res.data ? (
        <Spinner />
      ) : (
        <Loadable
          loading={false}
          error={res.error}
          status={res.status}
          onRetry={() => void res.reload()}
          empty={{ when: rows.length === 0, title: 'ยังไม่มีบันทึกสำหรับสมาชิกคนนี้' }}
        >
          <ol className="flex flex-col">
            {rows.map((r, i) => (
              <li key={r.id} className={cx('flex flex-wrap items-start gap-x-4 gap-y-1 py-3.5', i > 0 && 'border-t-[1.5px] border-rule-soft')}>
                <div className="min-w-0 flex-1 basis-[220px]">
                  <div className="text-[16px] font-semibold">{ACTION_LABEL[r.action] ?? r.action}</div>
                  <div className="text-[14.5px] break-all text-ink-3">{r.actorEmail ?? 'ระบบ'}</div>
                  {r.reason && <p className="mt-1 text-[15px] text-ink-2">เหตุผล: {r.reason}</p>}
                </div>
                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <span className="num text-[14.5px] text-ink-2">{thaiDateTime(r.eventAt)}</span>
                  {r.outcome !== 'SUCCESS' && <Tag>{r.outcome === 'DENIED' ? 'ถูกปฏิเสธ' : r.outcome}</Tag>}
                </div>
              </li>
            ))}
          </ol>
          {rows.length >= 100 && <p className="mt-2 text-[14px] text-ink-3">แสดง 100 รายการล่าสุด</p>}
        </Loadable>
      )}
    </Panel>
  );
}
