import { Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, errorMessage, post, put } from '../lib/api';
import { relativeDue, todayISO } from '../lib/format';
import { takeQueryParam } from '../lib/router';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import { ASSET_CONDITIONS, FIELD, type Asset, type Loan, type MemberRef } from '../shared/erp';
import { Button, Checkbox, EmptyState, ErrorNote, IconButton, SelectField, Spinner, TabRow, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm, useToast } from '../ui/Sheet';
import { ActionButton, Card, loanRoute, RouteLine, Status } from '../ui/Card';

function AssetForm({ asset, onDone, onCancel }: { asset: Asset | null; onDone: () => void; onCancel: () => void }) {
  const confirm = useConfirm();
  const [f, setF] = useState({
    code: asset?.code ?? '',
    name: asset?.name ?? '',
    category: asset?.category ?? '',
    condition: asset?.condition ?? 'ดี',
    location: asset?.location ?? '',
    note: asset?.note ?? '',
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <SheetForm
      submitLabel={asset ? 'บันทึก' : 'ลงทะเบียนครุภัณฑ์'}
      onCancel={onCancel}
      onSubmit={async () => {
        if (asset) await put(`/assets/${asset.id}`, f);
        else await post('/assets', f);
        onDone();
      }}
      danger={
        asset && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบ ${asset.code} ${asset.name} ออกจากทะเบียน?`)) return;
              await del(`/assets/${asset.id}`);
              onDone();
            }}
          >
            ลบ
          </Button>
        )
      }
    >
      <div className="grid grid-cols-[130px_1fr] gap-5">
        <TextField
          label="รหัส"
          maxLength={30}
          value={f.code}
          onChange={(e) => set({ code: e.target.value })}
          placeholder="อัตโนมัติ"
          disabled={Boolean(asset)}
          className="[&_input]:num"
        />
        <TextField label="ชื่อครุภัณฑ์" required maxLength={FIELD.MEDIUM} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="เช่น โปรเจกเตอร์ Epson EB-X51" />
      </div>
      <div className="grid grid-cols-2 gap-5">
        <TextField label="หมวด" required maxLength={FIELD.SHORT} value={f.category} onChange={(e) => set({ category: e.target.value })} placeholder="เช่น อุปกรณ์นำเสนอ" list="asset-categories" />
        <SelectField label="สภาพ" required value={f.condition} onChange={(e) => set({ condition: e.target.value as Asset['condition'] })} options={ASSET_CONDITIONS.map((c) => ({ value: c, label: c }))} />
      </div>
      <datalist id="asset-categories">
        {['อุปกรณ์นำเสนอ', 'กล้อง/เสียง', 'คอมพิวเตอร์', 'เฟอร์นิเจอร์', 'ป้าย/บูธ', 'อื่น ๆ'].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <TextField label="ที่เก็บ" maxLength={FIELD.MEDIUM} value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="เช่น ตู้ 2 ห้องชมรม" />
      <TextArea label="หมายเหตุ" maxLength={FIELD.NOTE} rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
    </SheetForm>
  );
}

function LoanForm({ assets, preset, onDone, onCancel }: { assets: Asset[]; preset: string | null; onDone: (handedOver: boolean) => void; onCancel: () => void }) {
  const { isCommittee, profile } = useSession();
  const toast = useToast();
  const members = useResource<MemberRef[]>(isCommittee ? '/members/refs' : null);
  const available = assets.filter((a) => !a.openLoanId && a.condition !== 'สูญหาย');
  const [f, setF] = useState({ assetId: preset ?? '', purpose: '', dueOn: todayISO(7), borrowerId: '', handover: false });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  return (
    <SheetForm
      submitLabel={f.handover ? 'บันทึกการส่งมอบ' : 'ส่งคำขอยืม'}
      onCancel={onCancel}
      onSubmit={async () => {
        await post('/loans', { ...f, borrowerId: f.borrowerId || null });
        toast(f.handover ? 'บันทึกการส่งมอบแล้ว' : 'ส่งคำขอยืมแล้ว รอกรรมการอนุมัติ');
        onDone(isCommittee && f.handover);
      }}
    >
      <SelectField
        label="ครุภัณฑ์"
        required
        value={f.assetId}
        onChange={(e) => set({ assetId: e.target.value })}
        placeholder={available.length ? 'เลือกของที่ว่าง' : 'ตอนนี้ไม่มีของว่าง'}
        options={available.map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }))}
      />
      {isCommittee && (
        <SelectField
          label="ผู้ยืม"
          value={f.borrowerId}
          onChange={(e) => set({ borrowerId: e.target.value })}
          placeholder={`ตัวเอง (${profile?.displayName ?? ''})`}
          options={(members.data ?? []).filter((m) => m.userId !== profile?.userId).map((m) => ({ value: m.userId, label: m.displayName }))}
        />
      )}
      <TextField label="ใช้ทำอะไร" required maxLength={300} value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} placeholder="เช่น ใช้ในงาน Demo Day ที่ตึก HS" />
      <TextField label="กำหนดคืน" type="date" required min={todayISO()} value={f.dueOn} onChange={(e) => set({ dueOn: e.target.value })} />
      {isCommittee && f.borrowerId && (
        <Checkbox label="ส่งมอบของให้ตอนนี้เลย" checked={f.handover} onChange={(v) => set({ handover: v })} />
      )}
    </SheetForm>
  );
}

function availability(a: Asset): { text: string; short: string; tone: 'go' | 'brand' | 'neutral' } {
  if (!a.openLoanId) {
    return a.condition === 'สูญหาย' ? { text: 'สูญหาย', short: 'สูญหาย', tone: 'neutral' } : { text: 'ว่าง', short: 'ว่าง', tone: 'go' };
  }
  if (a.openLoanStatus === 'requested') return { text: `รออนุมัติ · ${a.openLoanBorrower}`, short: 'รออนุมัติ', tone: 'neutral' };
  const due = relativeDue(a.openLoanDueOn);
  return {
    text: `${a.openLoanBorrower} · คืน ${due?.text ?? ''}`,
    short: due?.tone === 'late' ? 'เลยกำหนด' : 'ถูกยืม',
    tone: due?.tone === 'late' ? 'brand' : 'neutral',
  };
}

function LoanCard({ loan, onChanged }: { loan: Loan; onChanged: (l: Loan) => void }) {
  const { isCommittee, isAdmin, profile } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [fresh, setFresh] = useState(false);
  const due = relativeDue(loan.dueOn);
  const mine = loan.borrowerId === profile?.userId;
  const late = loan.status === 'out' && due?.tone === 'late';

  const act = async (fn: () => Promise<Loan>) => {
    try {
      onChanged(await fn());
      setFresh(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const status =
    loan.status === 'returned' ? (
      <Status kind="returned" by={loan.receivedByName} at={loan.returnedAt} fresh={fresh} />
    ) : loan.status === 'rejected' ? (
      <Status kind="rejected" by={loan.decidedByName} at={loan.decidedAt} fresh={fresh} />
    ) : undefined;

  return (
    <Card
      icon={<Package />}
      title={loan.assetName}
      meta={`${loan.assetCode} · ผู้ยืม ${loan.borrowerName}`}
      docNo={loan.docNo}
      aside={late ? <Tag tone="brand">{due?.text}</Tag> : undefined}
      status={status}
      footer={
        loan.status === 'requested' ? (
          isCommittee && (!mine || isAdmin) ? (
            <div className="grid w-full grid-cols-2 gap-2.5">
              <ActionButton kind="out" label="อนุมัติ ส่งมอบ" onPress={() => act(() => post<Loan>(`/loans/${loan.id}/decision`, { decision: 'approve' }))} />
              <ActionButton kind="rejected" label="ไม่อนุมัติ" onPress={() => act(() => post<Loan>(`/loans/${loan.id}/decision`, { decision: 'reject' }))} />
            </div>
          ) : mine ? (
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                if (!confirm('ยกเลิกใบยืมนี้?')) return;
                try {
                  await del(`/loans/${loan.id}`);
                  onChanged({ ...loan, status: 'rejected' });
                } catch (e) {
                  toast(errorMessage(e), 'error');
                }
              }}
            >
              ยกเลิกใบยืม
            </Button>
          ) : undefined
        ) : loan.status === 'out' && isCommittee ? (
          <ActionButton kind="returned" label="รับของคืนแล้ว" onPress={() => act(() => post<Loan>(`/loans/${loan.id}/return`))} className="w-full" />
        ) : undefined
      }
    >
      <p className="text-[15.5px] text-ink-2">
        <span className="text-ink-3">ใช้ทำ </span>
        {loan.purpose}
      </p>
      <RouteLine stops={loanRoute(loan)} className="mt-4" />
    </Card>
  );
}

type Tab = 'register' | 'requested' | 'out' | 'history';

export function AssetsPage() {
  const { isCommittee } = useSession();
  const assets = useResource<Asset[]>('/assets');
  const loans = useResource<Loan[]>('/loans');
  const [tab, setTab] = useState<Tab>('register');
  const [q, setQ] = useState('');
  const [assetEdit, setAssetEdit] = useState<Asset | 'new' | null>(null);
  const [loanFor, setLoanFor] = useState<string | 'any' | null>(null);

  useEffect(() => {
    if (takeQueryParam('new')) setLoanFor('any');
  }, []);

  const allLoans = loans.data ?? [];
  const groups = useMemo(
    () => ({
      requested: allLoans.filter((l) => l.status === 'requested'),
      out: allLoans.filter((l) => l.status === 'out').sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
      history: allLoans.filter((l) => l.status === 'returned' || l.status === 'rejected'),
    }),
    [allLoans]
  );

  const needle = q.trim().toLowerCase();
  const inventory = (assets.data ?? []).filter(
    (a) => !needle || a.name.toLowerCase().includes(needle) || a.code.toLowerCase().includes(needle) || a.category.toLowerCase().includes(needle)
  );

  const refresh = () => {
    void assets.reload();
    void loans.reload();
  };

  const loading = assets.loading && !assets.data;
  const error = assets.error || loans.error;

  return (
    <>
      <PageHeader
        title="ครุภัณฑ์"
        description={isCommittee ? 'ทะเบียนของชมรม ใบยืมที่รออนุมัติ และของที่ยังไม่คืน' : 'ดูของที่ว่าง แล้วกดยืม กรรมการจะอนุมัติและส่งมอบให้'}
        actions={
          <>
            {isCommittee && (
              <Button icon={<Plus />} onClick={() => setAssetEdit('new')}>
                ลงทะเบียนของ
              </Button>
            )}
            <Button variant="primary" icon={<Plus />} onClick={() => setLoanFor('any')}>
              {isCommittee ? 'เขียนใบยืม / ส่งมอบ' : 'ขอยืม'}
            </Button>
          </>
        }
      />
      <PageBody>
        <TabRow
          className="mb-4"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'register', label: 'ทะเบียน', count: assets.data?.length },
            { value: 'requested', label: isCommittee ? 'รออนุมัติ' : 'ใบยืมที่รอ', count: groups.requested.length },
            { value: 'out', label: 'กำลังยืม', count: groups.out.length },
            { value: 'history', label: 'ประวัติ', count: groups.history.length },
          ]}
        />
        {loading ? (
          <Spinner />
        ) : error ? (
          <ErrorNote message={error} onRetry={refresh} />
        ) : tab === 'register' ? (
          <div className="flex flex-col gap-3">
            <label className="card flex items-center gap-3 px-4">
              <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
              <span className="sr-only">ค้นหาครุภัณฑ์</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ค้นหาชื่อ รหัส หรือหมวด"
                className="h-13 w-full bg-transparent text-[16.5px] text-ink outline-none placeholder:text-ink-3"
              />
            </label>
            {inventory.length === 0 ? (
              <EmptyState
                icon={<Package />}
                title={needle ? 'ไม่พบครุภัณฑ์ที่ค้นหา' : 'ยังไม่มีครุภัณฑ์ในทะเบียน'}
                body={needle ? undefined : 'ลงทะเบียนของของชมรม เช่น โปรเจกเตอร์ ไมค์ ป้ายบูธ เพื่อให้สมาชิกยืมผ่านระบบได้'}
                action={
                  isCommittee && !needle ? (
                    <Button variant="primary" onClick={() => setAssetEdit('new')}>
                      ลงทะเบียนของชิ้นแรก
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="card">
                {inventory.map((a) => {
                  const st = availability(a);
                  const free = !a.openLoanId && a.condition !== 'สูญหาย';
                  return (
                    <li key={a.id} className="list-row flex min-h-[76px] items-center gap-3.5 px-5 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-[16.5px] leading-snug font-semibold">{a.name}</div>
                        <div className="truncate text-[14px] text-ink-3">
                          <span className="num">{a.code}</span> · {a.category}
                          {a.location && ` · ${a.location}`}
                          {a.condition !== 'ดี' && ` · สภาพ${a.condition}`}
                        </div>
                        {a.openLoanId && <div className="mt-0.5 truncate text-[14px] text-ink-2 md:hidden">{st.text}</div>}
                      </div>
                      <span className="hidden max-w-[260px] truncate text-[14.5px] text-ink-2 md:block">{a.openLoanId ? st.text : ''}</span>
                      {free ? (
                        <Button size="sm" variant="secondary" onClick={() => setLoanFor(a.id)}>
                          ยืม
                        </Button>
                      ) : (
                        <Tag tone={st.tone}>{st.short}</Tag>
                      )}
                      {isCommittee && (
                        <IconButton label={`แก้ไข ${a.name}`} onClick={() => setAssetEdit(a)} className="-mr-2">
                          <Pencil />
                        </IconButton>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          (() => {
            const list = groups[tab];
            if (!list.length) {
              return (
                <EmptyState
                  title={tab === 'requested' ? 'ไม่มีใบยืมรออนุมัติ' : tab === 'out' ? 'ไม่มีของถูกยืมอยู่' : 'ยังไม่มีประวัติการยืม'}
                />
              );
            }
            return (
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((l) => (
                  <LoanCard key={l.id} loan={l} onChanged={() => refresh()} />
                ))}
              </div>
            );
          })()
        )}
      </PageBody>

      <Sheet open={assetEdit !== null} onClose={() => setAssetEdit(null)} title={assetEdit === 'new' ? 'ลงทะเบียนครุภัณฑ์' : 'แก้ไขครุภัณฑ์'}>
        {assetEdit && (
          <AssetForm
            asset={assetEdit === 'new' ? null : assetEdit}
            onCancel={() => setAssetEdit(null)}
            onDone={() => {
              setAssetEdit(null);
              refresh();
            }}
          />
        )}
      </Sheet>
      <Sheet open={loanFor !== null} onClose={() => setLoanFor(null)} title="ใบยืมครุภัณฑ์">
        {loanFor && (
          <LoanForm
            assets={assets.data ?? []}
            preset={loanFor === 'any' ? null : loanFor}
            onCancel={() => setLoanFor(null)}
            onDone={(handedOver) => {
              setLoanFor(null);
              setTab(handedOver ? 'out' : 'requested');
              refresh();
            }}
          />
        )}
      </Sheet>
    </>
  );
}
