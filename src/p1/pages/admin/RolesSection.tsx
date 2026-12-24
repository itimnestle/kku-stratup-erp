import { Info, ShieldPlus, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { LABEL, ROLE_CODES, type RoleCode, type ScopeType, type Tier } from '../../../shared/p1';
import { Button, Checkbox, cx, SelectField, TabRow, Tag, TextArea, TextField, type Tone } from '../../../ui/primitives';
import { SheetForm, useToast } from '../../../ui/Sheet';
import { fieldErrorsOf, post } from '../../api';
import { useQueryState, useV1 } from '../../hooks';
import { useP1 } from '../../session';
import type { Term } from '../../types';
import { Loadable, Panel, ReasonSheet, thaiDateTime } from '../../ui';
import type { Department } from '../directory/types';
import { Meta, scopeText, StableSheet, useIsSelf, withConflictReload } from './common';
import { personName, type AccountRow, type GrantRow, type RolesData, type ScopeRule } from './types';

const RULE: Record<ScopeRule, { label: string; tone: Tone; help: string }> = {
  GRANT: { label: 'ตามขอบเขต', tone: 'dark', help: 'ใช้ได้ตามขอบเขตที่มอบ (ทั้งองค์กร ทั้งวาระ หรือเฉพาะฝ่าย)' },
  INTERNAL: { label: 'ภายใน', tone: 'go', help: 'เห็นเฉพาะข้อมูลที่เปิดเผยภายในชมรม เช่น สมุดรายชื่อและผังองค์กร ไม่ใช่ทะเบียนเต็ม' },
  AGGREGATE: { label: 'ภาพรวม', tone: 'neutral', help: 'เห็นเฉพาะตัวเลขสรุป ไม่เห็นข้อมูลรายบุคคล' },
  SELF: { label: 'ตนเอง', tone: 'neutral', help: 'ใช้ได้กับข้อมูลของตนเองเท่านั้น' },
};

/** Scope each role must use (mirrors app.tg_grant_rules). */
const DEFAULT_SCOPE: Record<RoleCode, ScopeType> = {
  SUPER_ADMIN: 'ORGANIZATION',
  MEMBER_ADMIN: 'ORGANIZATION',
  ALUMNI: 'ORGANIZATION',
  EXECUTIVE: 'TERM',
  CORE_MEMBER: 'TERM',
  ADVISOR: 'TERM',
  DEPARTMENT_HEAD: 'DEPARTMENT',
};

/** Appointment tiers that make a member eligible for a term-bound role (mirrors app.tg_grant_rules). */
const ELIGIBLE_TIERS: Partial<Record<RoleCode, Tier[]>> = {
  EXECUTIVE: ['EXECUTIVE'],
  DEPARTMENT_HEAD: ['HEAD'],
  ADVISOR: ['ADVISOR'],
  CORE_MEMBER: ['EXECUTIVE', 'HEAD', 'DEPUTY_HEAD', 'SENIOR_ASSOCIATE', 'ASSOCIATE'],
};

interface AppointmentOption {
  id: string;
  memberId: string;
  termId: string;
  status: 'PLANNED' | 'ACTIVE' | 'CLOSED' | 'CANCELLED';
  tier: Tier;
  positionTh: string;
  departmentCode: string | null;
  departmentTh: string | null;
  isPrimary: boolean;
}

type View = 'roles' | 'matrix' | 'grants';

export function RolesSection() {
  const [view, setView] = useQueryState('view', 'roles');
  const res = useV1<RolesData>('/admin/roles');
  return (
    <div className="flex flex-col gap-4">
      <TabRow
        value={view as View}
        onChange={setView}
        tabs={[
          { value: 'roles', label: 'บทบาท' },
          { value: 'matrix', label: 'ตารางสิทธิ์' },
          { value: 'grants', label: 'การมอบบทบาท' },
        ]}
      />
      <Loadable loading={res.loading && !res.data} error={res.error} status={res.status} onRetry={() => void res.reload()}>
        {res.data &&
          (view === 'matrix' ? <Matrix data={res.data} /> : view === 'grants' ? <Grants data={res.data} /> : <RoleList data={res.data} />)}
      </Loadable>
    </div>
  );
}

function RoleList({ data }: { data: RolesData }) {
  const roles = [...data.roles].sort((a, b) => ROLE_CODES.indexOf(a.code) - ROLE_CODES.indexOf(b.code));
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {roles.map((r) => (
        <li key={r.id} className="card flex flex-col gap-2 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-[18px] font-bold">{LABEL.role[r.code] ?? r.nameTh}</h2>
              <p className="text-[14px] text-ink-3">
                {r.nameEn} · <span className="num">{r.code}</span>
              </p>
            </div>
            {!r.isActive && <Tag>ปิดใช้งาน</Tag>}
          </div>
          {r.description && <p className="text-[15.5px] text-ink-2">{r.description}</p>}
          <p className="mt-auto text-[14.5px] text-ink-3">
            สิทธิ์ <span className="num font-semibold text-ink">{r.permissions.length}</span> รายการ
          </p>
        </li>
      ))}
    </ul>
  );
}

function Legend() {
  return (
    <div className="card px-4 py-4 sm:px-5">
      <h2 className="mb-2 flex items-center gap-2 text-[16px] font-bold">
        <Info className="size-[18px]" aria-hidden />
        ความหมายของป้าย
      </h2>
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(Object.keys(RULE) as ScopeRule[]).map((k) => (
          <div key={k} className="flex items-start gap-2.5">
            <dt className="shrink-0">
              <Tag tone={RULE[k].tone}>{RULE[k].label}</Tag>
            </dt>
            <dd className="text-[14.5px] text-ink-2">{RULE[k].help}</dd>
          </div>
        ))}
        <div className="flex items-start gap-2.5">
          <dt className="w-[52px] shrink-0 text-center text-ink-3">—</dt>
          <dd className="text-[14.5px] text-ink-2">ไม่มีสิทธิ์นี้</dd>
        </div>
      </dl>
    </div>
  );
}

function Matrix({ data }: { data: RolesData }) {
  const roles = [...data.roles].sort((a, b) => ROLE_CODES.indexOf(a.code) - ROLE_CODES.indexOf(b.code));
  const cell = new Map<string, ScopeRule>();
  roles.forEach((r) => r.permissions.forEach((p) => cell.set(`${r.code}|${p.code}`, p.scopeRule)));
  return (
    <div className="flex flex-col gap-4">
      <Legend />
      <p className="px-1 text-[14.5px] text-ink-3">ตารางนี้อ่านอย่างเดียว ค่าตั้งต้นเป็นข้อเสนอที่เจ้าของระบบต้องอนุมัติก่อนใช้งานจริง</p>
      <div className="card overflow-x-auto" tabIndex={0} role="region" aria-label="ตารางบทบาทและสิทธิ์ (เลื่อนซ้ายขวาได้)">
        <table className="w-full min-w-[860px] border-separate border-spacing-0 text-left text-[14.5px]">
          <caption className="sr-only">สิทธิ์ของแต่ละบทบาท</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 border-b-[1.5px] border-rule bg-paper px-4 py-3 font-semibold text-ink-2">
                สิทธิ์
              </th>
              {roles.map((r) => (
                <th key={r.code} scope="col" className="border-b-[1.5px] border-rule px-2 py-3 text-center align-bottom font-semibold">
                  <span className="block leading-tight">{LABEL.role[r.code] ?? r.nameTh}</span>
                  <span className="num block text-[12.5px] font-medium text-ink-3">{r.code}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.permissions.map((p) => (
              <tr key={p.code} className="group">
                <th
                  scope="row"
                  className="sticky left-0 z-10 max-w-[260px] border-b border-rule-soft bg-paper px-4 py-2.5 align-top font-normal group-hover:bg-ground"
                >
                  <span className="num block font-semibold text-ink">{p.code}</span>
                  {p.description && <span className="block text-[13.5px] text-ink-3">{p.description}</span>}
                </th>
                {roles.map((r) => {
                  const rule = cell.get(`${r.code}|${p.code}`);
                  return (
                    <td key={r.code} className="border-b border-rule-soft px-2 py-2.5 text-center align-middle group-hover:bg-ground">
                      {rule ? (
                        <Tag tone={RULE[rule].tone}>{RULE[rule].label}</Tag>
                      ) : (
                        <span className="text-ink-3">
                          <span aria-hidden>—</span>
                          <span className="sr-only">ไม่มีสิทธิ์</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Grants({ data }: { data: RolesData }) {
  const { can } = useP1();
  const toast = useToast();
  const [userId, setUserId] = useQueryState('user');
  const [includeRevoked, setIncludeRevoked] = useQueryState('revoked');
  const params = new URLSearchParams();
  if (userId) params.set('userId', userId);
  if (includeRevoked) params.set('includeRevoked', '1');
  const qs = params.toString();
  const res = useV1<GrantRow[]>(`/admin/grants${qs ? `?${qs}` : ''}`);
  const accounts = useV1<AccountRow[]>(can('accounts.manage') ? '/admin/accounts' : null);
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState<GrantRow | null>(null);

  // Filter options: every account when we may list them, otherwise the people seen in grants.
  const [seen, setSeen] = useState<Map<string, string>>(new Map());
  const rows = res.data ?? [];
  if (!accounts.data && rows.some((g) => !seen.has(g.userId))) {
    const next = new Map(seen);
    rows.forEach((g) => next.set(g.userId, `${g.email ?? g.userId}${personName(g) ? ` — ${personName(g)}` : ''}`));
    setSeen(next);
  }
  const userOptions = accounts.data
    ? accounts.data.map((a) => ({ value: a.userId, label: `${a.email ?? a.userId}${personName(a) ? ` — ${personName(a)}` : ''}` }))
    : [...seen.entries()].map(([value, label]) => ({ value, label }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
          <SelectField
            label="ผู้ใช้"
            className="min-w-0 sm:max-w-[420px] sm:flex-1"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="ทุกคน"
            options={userOptions}
          />
          <Checkbox label="รวมรายการที่ถอนแล้ว" checked={Boolean(includeRevoked)} onChange={(v) => setIncludeRevoked(v ? '1' : '')} />
        </div>
        {data.canGrant && (
          <Button variant="primary" icon={<ShieldPlus />} onClick={() => setGranting(true)}>
            มอบบทบาท
          </Button>
        )}
      </div>

      <Loadable
        loading={res.loading && !res.data}
        error={res.error}
        status={res.status}
        onRetry={() => void res.reload()}
        empty={{ when: rows.length === 0, title: 'ไม่มีการมอบบทบาทตามเงื่อนไขนี้' }}
      >
        <ul className="flex flex-col gap-3">
          {rows.map((g) => (
            <li key={g.id} className={cx('card flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5', g.revokedAt && 'bg-ground')}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag tone={g.revokedAt ? 'neutral' : 'dark'}>{LABEL.role[g.roleCode] ?? g.roleTh}</Tag>
                  <Tag>{scopeText(g)}</Tag>
                  {g.appointmentId && <Tag>ผูกกับตำแหน่ง</Tag>}
                  {g.revokedAt && <Tag>ถอนแล้ว</Tag>}
                </div>
                <p className="mt-1.5 text-[16px] font-semibold break-all">{g.email ?? g.userId}</p>
                {personName(g) && <p className="text-[15px] text-ink-2">{personName(g)}</p>}
                <div className="mt-1.5 flex flex-col gap-0.5">
                  <Meta label="เริ่ม">{thaiDateTime(g.startsAt)}</Meta>
                  {g.expiresAt && <Meta label="หมดอายุ">{thaiDateTime(g.expiresAt)}</Meta>}
                  {g.reason && <Meta label="เหตุผล:">{g.reason}</Meta>}
                  {g.revokedAt && (
                    <Meta label="ถอนเมื่อ">
                      {thaiDateTime(g.revokedAt)}
                      {g.revokeReason && ` — ${g.revokeReason}`}
                    </Meta>
                  )}
                </div>
              </div>
              {data.canGrant && !g.revokedAt && (
                <Button size="sm" variant="danger" icon={<ShieldX />} onClick={() => setRevoking(g)}>
                  ถอนบทบาท
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Loadable>

      <StableSheet open={granting} onClose={() => setGranting(false)} title="มอบบทบาท" wide>
        {granting && (
          <GrantForm
            data={data}
            accounts={accounts.data}
            accountsError={accounts.error}
            onCancel={() => setGranting(false)}
            onDone={() => {
              setGranting(false);
              toast('มอบบทบาทแล้ว');
              void res.reload();
              void accounts.reload();
            }}
          />
        )}
      </StableSheet>

      <ReasonSheet
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        title="ถอนบทบาท"
        danger
        confirmLabel="ถอนบทบาท"
        description={
          revoking && (
            <div className="flex flex-col gap-2">
              <p>
                ถอน <span className="font-semibold text-ink">{LABEL.role[revoking.roleCode]}</span> ({scopeText(revoking)}) จาก{' '}
                <span className="font-semibold break-all text-ink">{revoking.email ?? revoking.userId}</span> สิทธิ์จะหมดผลทันที
              </p>
              {revoking.appointmentId && <p>บทบาทนี้ได้มาจากตำแหน่ง หากตำแหน่งยังมีผล ควรจัดการที่การแต่งตั้งด้วย</p>}
              {revoking.roleCode === 'SUPER_ADMIN' && (
                <p className="rounded-[14px] bg-brand-soft px-4 py-3 text-brand-ink">
                  ระบบต้องมีผู้ดูแลระบบสูงสุดที่ใช้งานได้อย่างน้อย 1 คนเสมอ หากนี่คือคนสุดท้าย ให้มอบบทบาทนี้แก่ผู้แทนก่อน
                </p>
              )}
            </div>
          )
        }
        onConfirm={async (reason) => {
          if (!revoking) return;
          await withConflictReload(() => post(`/admin/grants/${revoking.id}/revoke`, { version: revoking.version, reason }), res.reload);
          toast('ถอนบทบาทแล้ว');
          void res.reload();
        }}
      />
    </div>
  );
}

function GrantForm({
  data,
  accounts,
  accountsError,
  onCancel,
  onDone,
}: {
  data: RolesData;
  accounts: AccountRow[] | null;
  accountsError: string | null;
  onCancel: () => void;
  onDone: () => void;
}) {
  const isSelf = useIsSelf();
  const terms = useV1<{ terms: Term[] }>('/organization/terms');
  const departments = useV1<{ departments: Department[] }>('/organization/departments');
  const currentTerm = terms.data?.terms.find((t) => t.status === 'CURRENT');
  const [f, setF] = useState({
    userId: '',
    roleCode: '' as RoleCode | '',
    termId: '',
    appointmentId: '',
    expiresOn: '',
    reason: '',
    confirmed: false,
  });
  const [fe, setFe] = useState<Record<string, string>>({});
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }));

  const scopeType: ScopeType = f.roleCode ? DEFAULT_SCOPE[f.roleCode] : 'ORGANIZATION';
  const needsAppointment = scopeType !== 'ORGANIZATION';
  const superAdmin = f.roleCode === 'SUPER_ADMIN';
  const minReason = superAdmin ? 10 : 5;
  const termId = f.termId || currentTerm?.id || '';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const account = accounts?.find((a) => a.userId === f.userId) ?? null;

  // Term-bound roles must be tied to the recipient's own approved appointment in that term.
  const appts = useV1<{ appointments: AppointmentOption[] }>(
    needsAppointment && account?.memberId && termId ? `/appointments?termId=${termId}&memberId=${account.memberId}` : null
  );
  const eligible = (appts.data?.appointments ?? []).filter(
    (a) => (a.status === 'ACTIVE' || a.status === 'PLANNED') && f.roleCode && ELIGIBLE_TIERS[f.roleCode]?.includes(a.tier)
  );
  const appointment = eligible.find((a) => a.id === f.appointmentId) ?? null;
  const departmentId =
    scopeType === 'DEPARTMENT' && appointment?.departmentCode
      ? (departments.data?.departments.find((d) => d.code === appointment.departmentCode)?.id ?? '')
      : '';

  const active = (accounts ?? []).filter((a) => a.status === 'ACTIVE');
  const roleOptions = [...data.roles]
    .filter((r) => r.isActive)
    .sort((a, b) => ROLE_CODES.indexOf(a.code) - ROLE_CODES.indexOf(b.code))
    .map((r) => ({ value: r.code, label: `${LABEL.role[r.code] ?? r.nameTh} (${r.code})` }));
  const role = data.roles.find((r) => r.code === f.roleCode);

  return (
    <SheetForm
      onCancel={onCancel}
      submitLabel="มอบบทบาท"
      onSubmit={async () => {
        setFe({});
        const errs: Record<string, string> = {};
        if (!f.userId) errs.userId = 'กรุณาเลือกบัญชี';
        if (!f.roleCode) errs.roleCode = 'กรุณาเลือกบทบาท';
        if (needsAppointment && !termId) errs.termId = 'กรุณาเลือกวาระ';
        if (needsAppointment && !f.appointmentId) errs.appointmentId = 'กรุณาเลือกตำแหน่งที่ใช้เป็นฐานของบทบาทนี้';
        if (scopeType === 'DEPARTMENT' && f.appointmentId && !departmentId) errs.appointmentId = 'ตำแหน่งนี้ไม่มีฝ่าย';
        if (f.reason.trim().length < minReason) errs.reason = `กรุณาระบุเหตุผลอย่างน้อย ${minReason} ตัวอักษร`;
        if (superAdmin && !f.confirmed) errs.confirmed = 'กรุณายืนยันก่อนมอบสิทธิ์สูงสุด';
        if (Object.keys(errs).length) {
          setFe(errs);
          throw new Error('กรอกข้อมูลให้ครบก่อน');
        }
        try {
          await post('/admin/grants', {
            userId: f.userId,
            roleCode: f.roleCode,
            scopeType,
            termId: needsAppointment ? termId : undefined,
            departmentId: scopeType === 'DEPARTMENT' ? departmentId : undefined,
            appointmentId: needsAppointment ? f.appointmentId : undefined,
            expiresAt: f.expiresOn ? `${f.expiresOn}T23:59:59+07:00` : undefined,
            reason: f.reason.trim(),
          });
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
        onDone();
      }}
    >
      <p className="text-[15.5px] text-ink-2">
        มอบได้เฉพาะบัญชีที่ใช้งานได้ และมอบให้ตนเองไม่ได้ บทบาทระดับวาระและฝ่ายต้องผูกกับตำแหน่งที่ได้รับแต่งตั้งของผู้รับในวาระนั้น
        และหมดผลเมื่อตำแหน่งหรือวาระสิ้นสุด ทุกการมอบต้องมีเหตุผลและถูกบันทึกไว้
      </p>
      {accounts ? (
        <SelectField
          label="บัญชีผู้รับ"
          required
          value={f.userId}
          onChange={(e) => set({ userId: e.target.value, appointmentId: '' })}
          placeholder="เลือกบัญชีที่ใช้งานได้"
          options={active
            .filter((a) => !isSelf(a))
            .map((a) => ({ value: a.userId, label: `${a.email ?? a.userId}${personName(a) ? ` — ${personName(a)}` : ''}` }))}
          error={fe.userId}
          hint="บัญชีของคุณเองไม่อยู่ในรายการ"
        />
      ) : (
        <p className="text-[15px] text-brand-ink">{accountsError ?? 'ต้องมีสิทธิ์จัดการบัญชีผู้ใช้จึงจะเลือกบัญชีผู้รับได้'}</p>
      )}
      <SelectField
        label="บทบาท"
        required
        value={f.roleCode}
        onChange={(e) => set({ roleCode: e.target.value as RoleCode | '', confirmed: false, appointmentId: '' })}
        placeholder="เลือกบทบาท"
        options={roleOptions}
        error={fe.roleCode}
        hint={role?.description ?? undefined}
      />
      {f.roleCode && (
        <div className="rounded-[14px] bg-ground px-4 py-3 text-[15px]">
          <span className="text-ink-3">ขอบเขต: </span>
          <span className="font-semibold">{LABEL.scope[scopeType]}</span>
          <span className="text-ink-3"> — กำหนดตามบทบาท</span>
          {scopeType === 'DEPARTMENT' && <span className="block text-[14px] text-ink-3">ฝ่ายมาจากตำแหน่งหัวหน้าฝ่ายที่เลือกด้านล่าง</span>}
        </div>
      )}
      {needsAppointment && (
        <>
          <SelectField
            label="วาระ"
            required
            value={termId}
            onChange={(e) => set({ termId: e.target.value, appointmentId: '' })}
            placeholder={terms.loading ? 'กำลังโหลด…' : 'เลือกวาระ'}
            options={(terms.data?.terms ?? [])
              .filter((t) => t.status !== 'CLOSED')
              .map((t) => ({ value: t.id, label: `${t.nameTh} (${t.code})${t.status === 'CURRENT' ? ' — ปัจจุบัน' : ''}` }))}
            error={fe.termId ?? terms.error}
          />
          {!f.userId ? (
            <p className="text-[14.5px] text-ink-3">เลือกบัญชีผู้รับก่อน แล้วระบบจะแสดงตำแหน่งที่ใช้ได้</p>
          ) : !account?.memberId ? (
            <p className="text-[15px] text-brand-ink">บัญชีนี้ยังไม่เชื่อมกับสมาชิก จึงมอบได้เฉพาะบทบาทระดับองค์กร</p>
          ) : appts.loading && !appts.data ? (
            <p className="text-[14.5px] text-ink-3">กำลังโหลดตำแหน่ง…</p>
          ) : appts.error ? (
            <p className="text-[15px] text-brand-ink">{appts.error}</p>
          ) : eligible.length === 0 ? (
            <p className="text-[15px] text-brand-ink">
              ผู้รับไม่มีตำแหน่งที่อนุมัติแล้วในวาระนี้ซึ่งมีสิทธิ์รับบทบาทนี้ แต่งตั้งตำแหน่งให้ก่อนในหน้า “การแต่งตั้ง”
            </p>
          ) : (
            <SelectField
              label="ตำแหน่งที่ผูกกับบทบาท"
              required
              value={f.appointmentId}
              onChange={(e) => set({ appointmentId: e.target.value })}
              placeholder="เลือกตำแหน่ง"
              options={eligible.map((a) => ({
                value: a.id,
                label: `${a.positionTh}${a.departmentTh ? ` · ${a.departmentTh}` : ''}${a.status === 'PLANNED' ? ' (รออนุมัติ)' : ''}${a.isPrimary ? '' : ' (ตำแหน่งรอง)'}`,
              }))}
              error={fe.appointmentId}
            />
          )}
        </>
      )}
      <TextField
        label="วันหมดอายุ (ไม่บังคับ)"
        type="date"
        min={today}
        value={f.expiresOn}
        onChange={(e) => set({ expiresOn: e.target.value })}
        hint="สิทธิ์หมดผลเมื่อสิ้นวันที่เลือก (เวลาไทย) เว้นว่างไว้ถ้าไม่มีกำหนด"
        error={fe.expiresAt}
      />
      <TextArea
        label="เหตุผล (บันทึกลงประวัติการใช้งาน)"
        required
        rows={3}
        maxLength={500}
        value={f.reason}
        onChange={(e) => set({ reason: e.target.value })}
        hint={`อย่างน้อย ${minReason} ตัวอักษร`}
        error={fe.reason}
      />
      {superAdmin && (
        <div className="rounded-[14px] bg-brand-soft px-4 py-3">
          <p className="text-[15px] font-medium text-brand-ink">
            ผู้ดูแลระบบสูงสุดทำได้ทุกอย่าง รวมถึงมอบหรือถอนสิทธิ์ของคนอื่น มอบเฉพาะผู้ที่ได้รับอนุมัติแล้วเท่านั้น
          </p>
          <Checkbox label="ฉันยืนยันว่าการมอบสิทธิ์นี้ได้รับอนุมัติแล้ว" checked={f.confirmed} onChange={(v) => set({ confirmed: v })} />
          {fe.confirmed && <p className="text-[14px] font-medium text-brand-ink">{fe.confirmed}</p>}
        </div>
      )}
    </SheetForm>
  );
}
