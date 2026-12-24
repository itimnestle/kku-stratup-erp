import { Ban, CheckCircle2, Link2, Search, ShieldOff, Unlink } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from '../../../lib/router';
import { ACCOUNT_STATUSES, LABEL, type AccountStatus } from '../../../shared/p1';
import { Button, TabRow, Tag, TextArea } from '../../../ui/primitives';
import { SheetForm, useToast } from '../../../ui/Sheet';
import { fieldErrorsOf, post } from '../../api';
import { useDebounced, useQueryState, useV1 } from '../../hooks';
import { useP1 } from '../../session';
import { AccountStatusTag, Loadable, ReasonSheet, thaiDateTime } from '../../ui';
import { Meta, MemberPicker, Pill, scopeText, StableSheet, useIsSelf, withConflictReload } from './common';
import { personName, type AccountRow, type PickedMember } from './types';

type Action = 'activate' | 'block' | 'revoke' | 'link' | 'unlink';
const STATUS_TABS = ['', ...ACCOUNT_STATUSES] as const;

export function UsersSection() {
  const { can } = useP1();
  const toast = useToast();
  const isSelf = useIsSelf();
  const [status, setStatus] = useQueryState('status');
  const [q, setQ] = useQueryState('q');
  const [text, setText] = useState(q);
  const debounced = useDebounced(text.trim(), 350);
  useEffect(() => {
    if (debounced !== q) setQ(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  // Status is filtered here so each tab can show its count; search runs on the server.
  const res = useV1<AccountRow[]>(`/admin/accounts${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const all = useMemo(() => res.data ?? [], [res.data]);
  const rows = status ? all.filter((a) => a.status === status) : all;
  const counts = useMemo(() => {
    const c: Record<string, number> = { '': all.length };
    all.forEach((a) => (c[a.status] = (c[a.status] ?? 0) + 1));
    return c;
  }, [all]);

  const [action, setAction] = useState<{ kind: Action; acc: AccountRow } | null>(null);
  const close = () => setAction(null);

  const run = async (reason: string) => {
    if (!action) return;
    const { kind, acc } = action;
    const base = `/admin/accounts/${acc.userId}`;
    await withConflictReload(async () => {
      if (kind === 'unlink') {
        await post(`${base}/unlink`, { reason });
      } else {
        const next: AccountStatus = kind === 'activate' ? 'ACTIVE' : kind === 'block' ? 'BLOCKED' : 'REVOKED';
        await post(`${base}/status`, { status: next, reason });
      }
    }, res.reload);
    toast(
      kind === 'unlink' ? 'ยกเลิกการเชื่อมแล้ว' : kind === 'activate' ? 'เปิดใช้งานบัญชีแล้ว' : kind === 'block' ? 'ระงับบัญชีแล้ว' : 'เพิกถอนบัญชีแล้ว'
    );
    void res.reload();
  };

  const sheet = action ? describe(action.kind, action.acc) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <label className="relative">
          <span className="sr-only">ค้นหาบัญชี</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            type="search"
            className="input pl-11"
            placeholder="ค้นหาจากอีเมล หรือชื่อสมาชิกที่เชื่อมไว้"
            value={text}
            maxLength={100}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <TabRow
          value={status}
          onChange={setStatus}
          tabs={STATUS_TABS.map((s) => ({
            value: s,
            label: s ? LABEL.accountStatus[s] : 'ทั้งหมด',
            count: res.data ? (counts[s] ?? 0) : undefined,
          }))}
        />
      </div>

      <Loadable
        loading={res.loading && !res.data}
        error={res.error}
        status={res.status}
        onRetry={() => void res.reload()}
        empty={{
          when: rows.length === 0,
          title: q || status ? 'ไม่พบบัญชีที่ตรงกับเงื่อนไข' : 'ยังไม่มีบัญชีผู้ใช้',
          body: q || status ? 'ลองเปลี่ยนคำค้นหรือสถานะ' : 'บัญชีจะปรากฏเมื่อมีคนเข้าสู่ระบบด้วย Google หรือตอบรับคำเชิญ',
        }}
      >
        <ul className="flex flex-col gap-3">
          {rows.map((a) => (
            <li key={a.userId}>
              <AccountCard
                acc={a}
                self={isSelf(a)}
                canOpenMember={can('members.read')}
                onAction={(kind) => setAction({ kind, acc: a })}
              />
            </li>
          ))}
        </ul>
      </Loadable>

      <ReasonSheet
        open={Boolean(action) && action?.kind !== 'link'}
        onClose={close}
        title={sheet?.title ?? ''}
        description={sheet?.body}
        confirmLabel={sheet?.confirm ?? 'ยืนยัน'}
        danger={action?.kind === 'block' || action?.kind === 'revoke' || action?.kind === 'unlink'}
        onConfirm={run}
      />
      <StableSheet open={action?.kind === 'link'} onClose={close} title="เชื่อมบัญชีกับสมาชิก">
        {action?.kind === 'link' && (
          <LinkForm acc={action.acc} intro={sheet?.body} canSearch={can('members.read')} onCancel={close} onDone={() => {
            close();
            toast('เชื่อมบัญชีกับสมาชิกแล้ว');
            void res.reload();
          }} reload={res.reload} />
        )}
      </StableSheet>
    </div>
  );
}

function describe(kind: Action, acc: AccountRow): { title: string; confirm: string; body: ReactNode } {
  const who = <span className="font-semibold break-all text-ink">{acc.email ?? 'บัญชีนี้'}</span>;
  const n = acc.grants.length;
  switch (kind) {
    case 'activate':
      return {
        title: acc.status === 'PENDING' ? 'อนุมัติบัญชี' : 'เปิดใช้งานบัญชีอีกครั้ง',
        confirm: 'เปิดใช้งาน',
        body: (
          <div className="flex flex-col gap-2">
            <p>บัญชี {who} จะใช้งานได้ตามบทบาทที่มีอยู่</p>
            {!acc.memberId && (
              <p className="rounded-[14px] bg-brand-soft px-4 py-3 text-brand-ink">
                บัญชีนี้ยังไม่เชื่อมกับสมาชิกในทะเบียน แม้เปิดใช้งานแล้วก็ยังไม่เห็นข้อมูลของชมรม แนะนำให้ใช้ “เชื่อมกับสมาชิก” แทน
              </p>
            )}
            {acc.status === 'REVOKED' && <p>บทบาทเดิมถูกถอนไปตอนเพิกถอนแล้ว ต้องมอบบทบาทใหม่ในหน้า “บทบาทและสิทธิ์”</p>}
          </div>
        ),
      };
    case 'block':
      return {
        title: 'ระงับบัญชีชั่วคราว',
        confirm: 'ระงับบัญชี',
        body: (
          <p>
            {who} จะถูกปฏิเสธทุกคำขอทันที แม้ยังเข้าสู่ระบบค้างอยู่ บทบาทที่มี ({n}) ยังเก็บไว้ และกลับมาใช้ได้เมื่อเปิดใช้งานอีกครั้ง
            ระบบไม่ยอมให้ระงับผู้ดูแลระบบสูงสุดคนสุดท้าย
          </p>
        ),
      };
    case 'revoke':
      return {
        title: 'เพิกถอนบัญชี',
        confirm: 'เพิกถอนบัญชี',
        body: (
          <div className="flex flex-col gap-2">
            <p>
              ปิดการเข้าถึงของ {who} และถอนบทบาททั้งหมด ({n} รายการ) ทันที หากภายหลังเปิดใช้งานอีกครั้ง ต้องมอบบทบาทใหม่ทีละรายการ
            </p>
            <p>ถ้าต้องการหยุดชั่วคราว ให้ใช้ “ระงับ” แทน ระบบไม่ยอมให้เพิกถอนผู้ดูแลระบบสูงสุดคนสุดท้าย</p>
          </div>
        ),
      };
    case 'link':
      return {
        title: 'เชื่อมบัญชีกับสมาชิก',
        confirm: 'เชื่อมบัญชี',
        body: (
          <div className="flex flex-col gap-2">
            <p className="rounded-[14px] bg-brand-soft px-4 py-3 text-brand-ink">
              ยืนยันตัวตนนอกระบบก่อน (เช่น พบตัว หรือยืนยันผ่านช่องทางของชมรม) ว่าเจ้าของอีเมล {acc.email ?? ''} คือสมาชิกคนนี้จริง
              อย่าเชื่อมจากชื่อหรือรหัสนักศึกษาเพียงอย่างเดียว
            </p>
            <p>เมื่อเชื่อมแล้ว บัญชีจะเปิดใช้งาน และได้สิทธิ์พื้นฐานตามตำแหน่งหลักในวาระปัจจุบันของสมาชิก (ถ้ามี)</p>
          </div>
        ),
      };
    case 'unlink':
      return {
        title: 'ยกเลิกการเชื่อมบัญชี',
        confirm: 'ยกเลิกการเชื่อม',
        body: (
          <p>
            {who} จะกลับเป็น “รออนุมัติ” และบทบาททั้งหมด ({n} รายการ) จะถูกถอน ข้อมูลสมาชิก {personName(acc) ?? ''} ในทะเบียนไม่ถูกลบ
          </p>
        ),
      };
  }
}

function AccountCard({
  acc: a,
  self,
  canOpenMember,
  onAction,
}: {
  acc: AccountRow;
  self: boolean;
  canOpenMember: boolean;
  onAction: (k: Action) => void;
}) {
  const name = personName(a);
  const locked = self;
  const actions: { kind: Action; label: string; icon: ReactNode; variant?: 'primary' | 'danger'; disabled?: boolean }[] = [];
  if (!a.memberId && (a.status === 'PENDING' || a.status === 'ACTIVE')) {
    actions.push({ kind: 'link', label: 'เชื่อมกับสมาชิก', icon: <Link2 />, variant: a.status === 'PENDING' ? 'primary' : undefined });
  }
  if (a.status !== 'ACTIVE') {
    actions.push({ kind: 'activate', label: a.status === 'PENDING' ? 'อนุมัติ' : 'เปิดใช้งาน', icon: <CheckCircle2 /> });
  }
  if (a.status === 'ACTIVE' || a.status === 'PENDING') actions.push({ kind: 'block', label: 'ระงับ', icon: <Ban />, variant: 'danger' });
  if (a.status !== 'REVOKED') actions.push({ kind: 'revoke', label: 'เพิกถอน', icon: <ShieldOff />, variant: 'danger' });
  if (a.memberId) actions.push({ kind: 'unlink', label: 'ยกเลิกการเชื่อม', icon: <Unlink />, disabled: a.isBootstrapOperator });

  return (
    <article className="card px-4 py-4 sm:px-5" aria-label={a.email ?? a.userId}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-[17px] font-bold break-all">{a.email ?? <span className="text-ink-3">ไม่มีอีเมล</span>}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <AccountStatusTag s={a.status} />
            {a.isBootstrapOperator && <Tag tone="dark">ผู้ดูแลเริ่มต้น (bootstrap)</Tag>}
            {self && <Tag tone="dark">บัญชีของคุณ</Tag>}
          </div>
        </div>
        <div className="text-[14px] text-ink-3">
          <p>ใช้งานล่าสุด {a.lastSeenAt ? thaiDateTime(a.lastSeenAt) : 'ยังไม่เคย'}</p>
          <p>สร้างเมื่อ {thaiDateTime(a.createdAt)}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <Meta label="สมาชิกที่เชื่อม:">
          {a.memberId ? (
            canOpenMember ? (
              <Link to={`/core-team/${a.memberId}`} className="font-semibold text-ink underline decoration-rule underline-offset-4">
                {name ?? 'สมาชิก'}
              </Link>
            ) : (
              <span className="font-semibold text-ink">{name ?? 'สมาชิก'}</span>
            )
          ) : (
            <span className="font-semibold text-brand-ink">ยังไม่เชื่อม</span>
          )}
          {a.memberCode && <span className="num text-ink-3"> · {a.memberCode}</span>}
        </Meta>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[14.5px] text-ink-3">บทบาท:</span>
          {a.grants.length === 0 ? (
            <span className="text-[14.5px] text-ink-2">ไม่มี</span>
          ) : (
            a.grants.map((g) => (
              <Pill key={g.id}>
                {LABEL.role[g.roleCode] ?? g.roleTh} · {scopeText(g)}
                {g.expiresAt && ` · ถึง ${thaiDateTime(g.expiresAt)}`}
              </Pill>
            ))
          )}
        </div>
        {a.statusReason && <Meta label="เหตุผลล่าสุด:">{a.statusReason}</Meta>}
        {a.isBootstrapOperator && (
          <p className="text-[14px] text-ink-3">บัญชีผู้ดูแลเริ่มต้นสร้างผ่านคำสั่งของผู้ดูแลเซิร์ฟเวอร์ ยกเลิกการเชื่อมได้ผ่านคำสั่งนั้นเท่านั้น</p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map((x) => (
          <Button
            key={x.kind}
            size="sm"
            variant={x.variant ?? 'secondary'}
            icon={x.icon}
            disabled={locked || x.disabled}
            onClick={() => onAction(x.kind)}
          >
            {x.label}
          </Button>
        ))}
      </div>
      {locked && (
        <p className="mt-2 text-[14px] text-ink-3">นี่คือบัญชีของคุณ — เปลี่ยนสถานะหรือการเชื่อมของตัวเองไม่ได้ ให้ผู้ดูแลระบบคนอื่นทำแทน</p>
      )}
    </article>
  );
}

function LinkForm({
  acc,
  intro,
  canSearch,
  onCancel,
  onDone,
  reload,
}: {
  acc: AccountRow;
  intro: ReactNode;
  canSearch: boolean;
  onCancel: () => void;
  onDone: () => void;
  reload: () => unknown;
}) {
  const [picked, setPicked] = useState<PickedMember | null>(null);
  const [reason, setReason] = useState('');
  const [fe, setFe] = useState<Record<string, string>>({});
  return (
    <SheetForm
      onCancel={onCancel}
      submitLabel="เชื่อมบัญชี"
      onSubmit={async () => {
        setFe({});
        const next: Record<string, string> = {};
        if (!picked) next.memberId = 'กรุณาเลือกสมาชิก';
        if (reason.trim().length < 5) next.reason = 'กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษร';
        if (Object.keys(next).length) {
          setFe(next);
          throw new Error('กรอกข้อมูลให้ครบก่อน');
        }
        try {
          await withConflictReload(() => post(`/admin/accounts/${acc.userId}/link`, { memberId: picked!.id, reason: reason.trim() }), reload);
        } catch (e) {
          setFe(fieldErrorsOf(e));
          throw e;
        }
        onDone();
      }}
    >
      <div className="text-[15.5px] text-ink-2">{intro}</div>
      {canSearch ? (
        <MemberPicker
          label="สมาชิกในทะเบียน"
          value={picked}
          onChange={setPicked}
          error={fe.memberId}
          hint="เชื่อมได้เฉพาะสมาชิกสถานะปฏิบัติงานหรือศิษย์เก่า ที่ยังไม่มีบัญชี"
        />
      ) : (
        <p className="text-[15px] text-brand-ink">ต้องมีสิทธิ์ดูทะเบียนสมาชิกจึงจะค้นหาสมาชิกเพื่อเชื่อมได้</p>
      )}
      <TextArea
        label="เหตุผลและวิธีที่ยืนยันตัวตน (บันทึกลงประวัติการใช้งาน)"
        required
        rows={3}
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        hint="เช่น ยืนยันตัวตนต่อหน้าที่ประชุมฝ่าย วันที่ …"
        error={fe.reason}
      />
    </SheetForm>
  );
}
