import { UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useRouter } from '../../../lib/router';
import { addDays, LABEL, lastDayOf, type MemberStatus } from '../../../shared/p1';
import { useToast } from '../../../ui/Sheet';
import { Button, Checkbox, SelectField, TextField } from '../../../ui/primitives';
import { fieldErrorsOf, post } from '../../api';
import { useP1 } from '../../session';
import { PageBody, PageHeader } from '../../Shell';
import { ErrorBanner, Forbidden, Panel } from '../../ui';
import { contactErrors, contactsBody, ContactsEditor, type ContactDraft } from './ContactsEditor';
import { AcademicInputs, academicBody, emptyAcademic, IdentityInputs, emptyIdentity, identityBody, type AcademicDraft, type IdentityDraft } from './forms';
import { friendly, usePositions, useTerms, validationError, focusFirstInvalid } from './common';

const INITIAL_STATUSES: MemberStatus[] = ['ACTIVE', 'INACTIVE', 'ALUMNI'];

interface AppointmentDraft {
  on: boolean;
  termId: string;
  positionId: string;
  startsOn: string;
  lastDay: string;
  isPrimary: boolean;
  activate: boolean;
}

export function MemberNewPage() {
  const { can } = useP1();
  if (!can('members.create')) {
    return (
      <>
        <PageHeader title="เพิ่มสมาชิก" back={{ to: '/core-team', label: 'คณะทำงาน' }} />
        <PageBody>
          <Forbidden message="การเพิ่มสมาชิกเข้าทะเบียนทำได้เฉพาะผู้ดูแลทะเบียนสมาชิก" />
        </PageBody>
      </>
    );
  }
  return <NewMemberForm />;
}

function NewMemberForm() {
  const { can, data: session } = useP1();
  const { navigate } = useRouter();
  const toast = useToast();
  const canAppoint = can('appointments.manage');
  const canPrivate = can('members.private.read');

  const [identity, setIdentity] = useState<IdentityDraft>(emptyIdentity);
  const [status, setStatus] = useState<MemberStatus>('ACTIVE');
  const [academic, setAcademic] = useState<AcademicDraft>(emptyAcademic);
  const [contacts, setContacts] = useState<ContactDraft[]>([]);
  const [studentId, setStudentId] = useState('');
  const [appt, setAppt] = useState<AppointmentDraft>({
    on: false,
    termId: '',
    positionId: '',
    startsOn: '',
    lastDay: '',
    isPrimary: true,
    activate: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fe = fieldErrorsOf(error);

  const terms = useTerms(canAppoint);
  const positions = usePositions(canAppoint);
  const openTerms = (terms.data?.terms ?? []).filter((t) => t.status !== 'CLOSED');
  const chosenTerm = openTerms.find((t) => t.id === appt.termId) ?? null;

  const pickTerm = (termId: string) => {
    const t = openTerms.find((x) => x.id === termId);
    setAppt((a) => ({
      ...a,
      termId,
      startsOn: t ? t.startsOn : '',
      lastDay: t ? lastDayOf(t.endsOn) : '',
      activate: t?.status === 'CURRENT' ? a.activate : false,
    }));
  };
  const toggleAppointment = (on: boolean) => {
    setAppt((a) => ({ ...a, on }));
    if (on && !appt.termId) {
      const current = openTerms.find((t) => t.status === 'CURRENT') ?? (session?.currentTerm ? openTerms.find((t) => t.id === session.currentTerm?.id) : undefined);
      if (current) pickTerm(current.id);
    }
  };

  const isStudent = identity.memberType === 'STUDENT';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const local: Record<string, string> = { ...contactErrors(contacts) };
    if (!identity.firstNameTh.trim()) local.firstNameTh = 'กรุณากรอกชื่อ';
    if (!identity.lastNameTh.trim()) local.lastNameTh = 'กรุณากรอกนามสกุล';
    if (appt.on) {
      if (!appt.termId) local.termId = 'กรุณาเลือกวาระ';
      if (!appt.positionId) local.positionId = 'กรุณาเลือกตำแหน่ง';
      if (!appt.startsOn) local.startsOn = 'กรุณาระบุวันเริ่ม';
      if (!appt.lastDay) local.endsOn = 'กรุณาระบุวันสุดท้าย';
      else if (appt.startsOn && appt.lastDay < appt.startsOn) local.endsOn = 'วันสุดท้ายต้องไม่ก่อนวันเริ่ม';
    }
    const invalid = validationError(local);
    if (invalid) {
      setError(invalid);
      focusFirstInvalid();
      return;
    }
    const body: Record<string, unknown> = { ...identityBody(identity), status };
    const acad = academicBody(academic);
    if (Object.values(acad).some((v) => v !== null)) body.academic = acad;
    const c = contactsBody(contacts);
    if (c.length) body.contacts = c;
    if (canPrivate && studentId.trim()) body.private = { studentId: studentId.trim() };
    if (appt.on) {
      body.appointment = {
        termId: appt.termId,
        positionId: appt.positionId,
        startsOn: appt.startsOn,
        endsOn: addDays(appt.lastDay, 1),
        isPrimary: appt.isPrimary,
        activate: appt.activate,
      };
    }
    setBusy(true);
    try {
      const { id } = await post<{ id: string }>('/members', body);
      toast('เพิ่มสมาชิกแล้ว');
      navigate(`/core-team/${id}`);
    } catch (err) {
      setError(err);
      focusFirstInvalid(document, () => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }));
    } finally {
      setBusy(false);
    }
  };

  const apptErr = (k: string) => fe[`appointment.${k}`] ?? fe[k];
  const positionOptions = (positions.data?.positions ?? [])
    .filter((p) => p.isActive)
    .map((p) => ({ value: p.id, label: p.nameTh, group: p.departmentTh ?? LABEL.tier[p.tier] }));

  return (
    <>
      <PageHeader
        title="เพิ่มสมาชิก"
        back={{ to: '/core-team', label: 'คณะทำงาน' }}
        description="รหัสสมาชิกออกให้อัตโนมัติ"
      />
      <PageBody>
        <form noValidate onSubmit={(e) => void submit(e)} className="mx-auto flex max-w-[860px] flex-col gap-5">
          <Panel title="1. ข้อมูลบุคคล">
            <IdentityInputs value={identity} onChange={setIdentity} errors={fe} />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <SelectField
                label="สถานะเริ่มต้น"
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                error={fe.status}
                options={INITIAL_STATUSES.map((s) => ({ value: s, label: LABEL.memberStatus[s] }))}
              />
            </div>
          </Panel>

          <Panel title="2. ข้อมูลการศึกษา">
            {!isStudent && (
              <p className="mb-4 text-[15px] text-ink-3">ไม่บังคับสำหรับ{LABEL.memberType[identity.memberType]} เว้นว่างได้</p>
            )}
            <AcademicInputs value={academic} onChange={setAcademic} errors={fe} />
          </Panel>

          <Panel title="3. ช่องทางติดต่อ">
            <ContactsEditor value={contacts} onChange={setContacts} errors={fe} />
          </Panel>

          {canPrivate && (
            <Panel title="4. ข้อมูลทะเบียนที่จำกัดสิทธิ์">
              <TextField
                label="รหัสนักศึกษา"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                maxLength={50}
                inputMode="text"
                autoComplete="off"
                hint="ไม่บังคับ · เห็นเฉพาะผู้ดูแลที่ได้รับสิทธิ์ ไม่แสดงในสมุดรายชื่อ"
                error={fe['private.studentId']}
              />
            </Panel>
          )}

          {canAppoint && (
            <Panel title={`${canPrivate ? 5 : 4}. แต่งตั้งตำแหน่งทันที`}>
              <Checkbox label="แต่งตั้งตำแหน่งพร้อมกับเพิ่มสมาชิก" checked={appt.on} onChange={toggleAppointment} />
              {appt.on && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <SelectField
                    label="วาระ"
                    required
                    value={appt.termId}
                    onChange={(e) => pickTerm(e.target.value)}
                    placeholder={terms.loading ? 'กำลังโหลด…' : 'เลือกวาระ'}
                    error={apptErr('termId') ?? (terms.error ? terms.error : undefined)}
                    options={openTerms.map((t) => ({ value: t.id, label: `${t.nameTh}${t.status === 'CURRENT' ? ' (ปัจจุบัน)' : ''}` }))}
                  />
                  <SelectField
                    label="ตำแหน่ง"
                    required
                    value={appt.positionId}
                    onChange={(e) => setAppt((a) => ({ ...a, positionId: e.target.value }))}
                    placeholder={positions.loading ? 'กำลังโหลด…' : 'เลือกตำแหน่ง'}
                    error={apptErr('positionId') ?? (positions.error ? positions.error : undefined)}
                    options={positionOptions}
                  />
                  <TextField
                    label="วันเริ่ม"
                    type="date"
                    required
                    value={appt.startsOn}
                    min={chosenTerm?.startsOn}
                    onChange={(e) => setAppt((a) => ({ ...a, startsOn: e.target.value }))}
                    error={apptErr('startsOn')}
                  />
                  <TextField
                    label="วันสุดท้ายที่มีผล"
                    type="date"
                    required
                    value={appt.lastDay}
                    max={chosenTerm ? lastDayOf(chosenTerm.endsOn) : undefined}
                    onChange={(e) => setAppt((a) => ({ ...a, lastDay: e.target.value }))}
                    hint="ค่าเริ่มต้นคือวันสุดท้ายของวาระ"
                    error={apptErr('endsOn')}
                  />
                  <div className="flex flex-col sm:col-span-2">
                    <Checkbox
                      label="เป็นตำแหน่งหลักของวาระนี้"
                      checked={appt.isPrimary}
                      onChange={(v) => setAppt((a) => ({ ...a, isPrimary: v }))}
                    />
                    {chosenTerm?.status === 'CURRENT' && (
                      <Checkbox
                        label="อนุมัติให้มีผลทันที"
                        checked={appt.activate}
                        onChange={(v) => setAppt((a) => ({ ...a, activate: v }))}
                      />
                    )}
                    <p className="text-[14px] text-ink-3">
                      {chosenTerm && chosenTerm.status !== 'CURRENT'
                        ? 'วาระนี้ยังไม่ใช่วาระปัจจุบัน ตำแหน่งจะบันทึกเป็น “รออนุมัติ” และยังไม่ให้สิทธิ์ใด ๆ'
                        : 'ถ้าไม่เลือก ตำแหน่งจะอยู่ในสถานะ “รออนุมัติ” และยังไม่ให้สิทธิ์ใด ๆ จนกว่าจะอนุมัติ'}
                    </p>
                  </div>
                </div>
              )}
            </Panel>
          )}

          {error ? <ErrorBanner error={friendly(error)} /> : null}
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button onClick={() => navigate('/core-team')}>ยกเลิก</Button>
            <Button type="submit" variant="primary" size="lg" icon={<UserPlus />} busy={busy}>
              เพิ่มสมาชิก
            </Button>
          </div>
        </form>
      </PageBody>
    </>
  );
}

