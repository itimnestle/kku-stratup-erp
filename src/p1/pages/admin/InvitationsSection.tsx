import { AlertTriangle, MailPlus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, IconButton, TabRow, Tag, TextField, type Tone } from '../../../ui/primitives';
import { SheetForm, useToast } from '../../../ui/Sheet';
import { fieldErrorsOf, post } from '../../api';
import { useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { Loadable, ReasonSheet, thaiDateTime } from '../../ui';
import { CopyButton, Meta, MemberPicker, StableSheet, withConflictReload } from './common';
import { personName, type CreatedInvitation, type InvitationRow, type InvitationStatus, type PickedMember } from './types';

const STATUS_LABEL: Record<InvitationStatus, string> = {
  PENDING: 'รอตอบรับ',
  ACCEPTED: 'ตอบรับแล้ว',
  REVOKED: 'ยกเลิกแล้ว',
  EXPIRED: 'หมดอายุ',
};
const STATUS_TONE: Record<InvitationStatus, Tone> = { PENDING: 'brand', ACCEPTED: 'go', REVOKED: 'neutral', EXPIRED: 'neutral' };

export function InvitationsSection() {
  const toast = useToast();
  const { can } = useP1();
  const res = useV1<InvitationRow[]>('/admin/invitations');
  const [filter, setFilter] = useState<'' | InvitationStatus>('');
  const [creating, setCreating] = useState(false);
  // The one-time link lives only in memory and disappears when dismissed or the page is left.
  const [created, setCreated] = useState<(CreatedInvitation & { email: string; name: string }) | null>(null);
  const [revoking, setRevoking] = useState<InvitationRow | null>(null);

  const all = useMemo(() => res.data ?? [], [res.data]);
  const rows = filter ? all.filter((r) => r.status === filter) : all;
  const count = (s: InvitationStatus) => all.filter((r) => r.status === s).length;

  return (
    <div className="flex flex-col gap-4">
      {created && <OneTimeLink inv={created} onDismiss={() => setCreated(null)} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabRow
          value={filter}
          onChange={setFilter}
          className="min-w-0 flex-1"
          tabs={[
            { value: '', label: 'ทั้งหมด', count: res.data ? all.length : undefined },
            ...(['PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'] as const).map((s) => ({
              value: s,
              label: STATUS_LABEL[s],
              count: res.data ? count(s) : undefined,
            })),
          ]}
        />
        <Button variant="primary" icon={<MailPlus />} onClick={() => setCreating(true)} className="w-full sm:w-auto">
          สร้างคำเชิญ
        </Button>
      </div>

      <Loadable
        loading={res.loading && !res.data}
        error={res.error}
        status={res.status}
        onRetry={() => void res.reload()}
        empty={{
          when: rows.length === 0,
          title: filter ? 'ไม่มีคำเชิญในสถานะนี้' : 'ยังไม่มีคำเชิญ',
          body: filter ? undefined : 'สร้างคำเชิญให้สมาชิกที่มีในทะเบียนแล้ว เพื่อให้เข้าระบบด้วยอีเมลที่ระบุได้',
        }}
      >
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold break-words">{personName(r) ?? 'สมาชิก'}</p>
                <p className="text-[15px] break-all text-ink-2">{r.email}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Tag tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Tag>
                  {r.memberCode && <span className="num text-[14px] text-ink-3">{r.memberCode}</span>}
                </div>
                <div className="mt-2 flex flex-col gap-0.5">
                  <Meta label="สร้างเมื่อ">{thaiDateTime(r.createdAt)}</Meta>
                  {r.status === 'PENDING' && <Meta label="หมดอายุ">{thaiDateTime(r.expiresAt)}</Meta>}
                  {r.acceptedAt && <Meta label="ตอบรับเมื่อ">{thaiDateTime(r.acceptedAt)}</Meta>}
                  {r.revokedAt && <Meta label="ยกเลิกเมื่อ">{thaiDateTime(r.revokedAt)}</Meta>}
                </div>
              </div>
              {r.status === 'PENDING' && (
                <Button size="sm" variant="danger" icon={<X />} onClick={() => setRevoking(r)}>
                  ยกเลิกคำเชิญ
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Loadable>

      <StableSheet open={creating} onClose={() => setCreating(false)} title="สร้างคำเชิญ">
        {creating && (
          <CreateForm
            canSearch={can('members.read')}
            onCancel={() => setCreating(false)}
            onCreated={(inv) => {
              setCreating(false);
              setCreated(inv);
              toast('สร้างคำเชิญแล้ว — คัดลอกลิงก์ก่อนปิด');
              void res.reload();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </StableSheet>

      <ReasonSheet
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        title="ยกเลิกคำเชิญ"
        danger
        confirmLabel="ยกเลิกคำเชิญ"
        description={
          revoking && (
            <p>
              ลิงก์ที่ส่งให้ <span className="font-semibold break-all text-ink">{revoking.email}</span> จะใช้ไม่ได้ทันที
              ถ้าต้องการเชิญใหม่ภายหลัง สร้างคำเชิญใหม่ได้
            </p>
          )
        }
        onConfirm={async (reason) => {
          if (!revoking) return;
          await withConflictReload(() => post(`/admin/invitations/${revoking.id}/revoke`, { reason }), res.reload);
          toast('ยกเลิกคำเชิญแล้ว');
          void res.reload();
        }}
      />
    </div>
  );
}

function OneTimeLink({ inv, onDismiss }: { inv: CreatedInvitation & { email: string; name: string }; onDismiss: () => void }) {
  return (
    <section className="card px-4 py-4 shadow-[inset_0_0_0_2px_var(--color-brand)] sm:px-5" aria-labelledby="invite-link-title">
      <div className="flex items-start justify-between gap-3">
        <h2 id="invite-link-title" className="text-[18px] font-bold">
          ลิงก์คำเชิญสำหรับ {inv.name}
        </h2>
        <IconButton label="ปิดและซ่อนลิงก์" onClick={onDismiss} className="-mt-1 -mr-2">
          <X />
        </IconButton>
      </div>
      <p className="mt-1 flex items-start gap-2 text-[15px] font-medium text-brand-ink">
        <AlertTriangle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
        ลิงก์นี้แสดงครั้งเดียว ระบบไม่เก็บไว้ให้ดูอีก คัดลอกแล้วส่งให้เจ้าของอีเมลทางช่องทางส่วนตัว
      </p>
      <label className="mt-3 block">
        <span className="field-label">ลิงก์</span>
        <input
          readOnly
          value={inv.link}
          onFocus={(e) => e.currentTarget.select()}
          className="input num mt-1.5 text-[14.5px]"
          aria-describedby="invite-link-meta"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p id="invite-link-meta" className="text-[14.5px] text-ink-2">
          ใช้ได้กับ <span className="font-semibold break-all">{inv.email}</span> เท่านั้น · หมดอายุ {thaiDateTime(inv.expiresAt)}
        </p>
        <CopyButton text={inv.link} label="คัดลอกลิงก์" />
      </div>
    </section>
  );
}

function CreateForm({
  canSearch,
  onCancel,
  onCreated,
}: {
  canSearch: boolean;
  onCancel: () => void;
  onCreated: (inv: CreatedInvitation & { email: string; name: string }) => void;
}) {
  const [member, setMember] = useState<PickedMember | null>(null);
  const [email, setEmail] = useState('');
  const [fe, setFe] = useState<Record<string, string>>({});
  return (
    <SheetForm
      onCancel={onCancel}
      submitLabel="สร้างคำเชิญ"
      onSubmit={async () => {
        setFe({});
        if (!member) {
          setFe({ memberId: 'กรุณาเลือกสมาชิก' });
          throw new Error('กรุณาเลือกสมาชิกที่จะเชิญ');
        }
        try {
          const inv = await post<CreatedInvitation>('/admin/invitations', { memberId: member.id, email: email.trim() });
          onCreated({ ...inv, email: email.trim().toLowerCase(), name: `${member.firstNameTh} ${member.lastNameTh}` });
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
      }}
    >
      <p className="text-[15.5px] text-ink-2">
        เชิญได้เฉพาะสมาชิกที่มีในทะเบียนแล้ว (สถานะปฏิบัติงานหรือศิษย์เก่า) ผู้รับต้องเข้าสู่ระบบด้วย Google ที่ใช้อีเมลนี้และยืนยันอีเมลแล้ว
        คำเชิญไม่ได้มอบบทบาทผู้ดูแล สิทธิ์จะมาจากตำแหน่งที่อนุมัติแล้วหรือการมอบบทบาทแยกต่างหาก
      </p>
      <p className="text-[14.5px] text-ink-3">ถ้าสมาชิกคนนี้มีคำเชิญที่รอตอบรับอยู่ คำเชิญเดิมจะถูกยกเลิกอัตโนมัติ (ใช้แทนการส่งซ้ำได้)</p>
      {canSearch ? (
        <MemberPicker label="สมาชิก" value={member} onChange={setMember} error={fe.memberId} />
      ) : (
        <p className="text-[15px] text-brand-ink">ต้องมีสิทธิ์ดูทะเบียนสมาชิกจึงจะเลือกสมาชิกได้</p>
      )}
      <TextField
        label="อีเมลที่จะใช้เข้าสู่ระบบ"
        type="email"
        required
        autoComplete="off"
        inputMode="email"
        maxLength={320}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        hint="ควรเป็นอีเมลที่เจ้าตัวยืนยันกับชมรมแล้ว เช่น อีเมล KKU"
        error={fe.email}
      />
    </SheetForm>
  );
}
