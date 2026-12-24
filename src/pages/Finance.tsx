import { ExternalLink, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageBody, PageHeader } from '../app/Shell';
import { del, errorMessage, post, put } from '../lib/api';
import { dateShort, dateTH, moneyShort, todayISO } from '../lib/format';
import { takeQueryParam } from '../lib/router';
import { useSession } from '../lib/session';
import { useResource } from '../lib/useResource';
import {
  EXPENSE_CATEGORIES,
  FIELD,
  INCOME_CATEGORIES,
  LABELS,
  type Budget,
  type FinanceSummary,
  type Transaction,
  type TxKind,
} from '../shared/erp';
import { CapacityBar } from '../ui/CapacityBar';
import { Button, cx, EmptyState, ErrorNote, Field, IconButton, Money, SectionHead, SelectField, Spinner, TabRow, Tag, TextArea, TextField } from '../ui/primitives';
import { Sheet, SheetForm, useConfirm, useToast } from '../ui/Sheet';
import { ActionButton, AmountAside, Card, RouteLine, Status, txRoute, txStatus } from '../ui/Card';

type BudgetRef = Pick<Budget, 'id' | 'name' | 'term'>;

// ── Forms ──

function TxForm({ kind, budgets, onDone, onCancel }: { kind: TxKind; budgets: BudgetRef[]; onDone: () => void; onCancel: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    title: '',
    amount: '',
    category: '',
    budgetId: '',
    occurredOn: todayISO(),
    receiptUrl: '',
    note: '',
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const categories = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <SheetForm
      submitLabel={kind === 'income' ? 'บันทึกรายรับ' : 'ส่งใบเบิก'}
      onCancel={onCancel}
      onSubmit={async () => {
        await post('/finance/transactions', { kind, ...f, amount: Number(f.amount) });
        toast(kind === 'income' ? 'บันทึกรายรับแล้ว' : 'ส่งใบเบิกแล้ว รอกรรมการอนุมัติ');
        onDone();
      }}
    >
      <TextField label="รายการ" required maxLength={FIELD.TITLE} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder={kind === 'income' ? 'เช่น ค่าสมาชิก รุ่น 12' : 'เช่น ค่าอาหารว่าง เวิร์กชอป Pitch Deck'} />
      <div className="grid grid-cols-2 gap-x-5 gap-y-5">
        <TextField
          label="จำนวนเงิน (บาท)"
          required
          inputMode="decimal"
          type="number"
          min="0.01"
          step="0.01"
          value={f.amount}
          onChange={(e) => set({ amount: e.target.value })}
          className="[&_input]:num [&_input]:text-[20px] [&_input]:font-semibold"
        />
        <TextField label="วันที่" type="date" required value={f.occurredOn} onChange={(e) => set({ occurredOn: e.target.value })} />
        <SelectField label="หมวด" required value={f.category} onChange={(e) => set({ category: e.target.value })} placeholder="เลือกหมวด" options={categories.map((c) => ({ value: c, label: c }))} />
        <SelectField
          label="ตัดจากงบ"
          value={f.budgetId}
          onChange={(e) => set({ budgetId: e.target.value })}
          placeholder="ไม่ระบุงบ"
          options={budgets.map((b) => ({ value: b.id, label: `${b.name} (${b.term})` }))}
        />
      </div>
      <TextField
        label="ลิงก์ใบเสร็จ / หลักฐาน"
        type="url"
        maxLength={FIELD.URL}
        value={f.receiptUrl}
        onChange={(e) => set({ receiptUrl: e.target.value })}
        placeholder="ลิงก์รูปใบเสร็จใน Google Drive"
        hint="อัปโหลดรูปไว้ใน Drive ของชมรม แล้ววางลิงก์ที่นี่"
      />
      <TextArea label="หมายเหตุ" maxLength={FIELD.NOTE} rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
    </SheetForm>
  );
}

function BudgetForm({ budget, onDone, onCancel }: { budget: Budget | null; onDone: (s: FinanceSummary) => void; onCancel: () => void }) {
  const confirm = useConfirm();
  const [f, setF] = useState({
    name: budget?.name ?? '',
    term: budget?.term ?? 'ภาคการศึกษา 2/2569',
    cap: budget ? String(budget.cap) : '',
    note: budget?.note ?? '',
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <SheetForm
      submitLabel={budget ? 'บันทึกงบ' : 'ตั้งงบ'}
      onCancel={onCancel}
      onSubmit={async () => {
        const body = { ...f, cap: Number(f.cap) };
        onDone(budget ? await put<FinanceSummary>(`/finance/budgets/${budget.id}`, body) : await post<FinanceSummary>('/finance/budgets', body));
      }}
      danger={
        budget && (
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ลบงบ "${budget.name}"? รายการที่ผูกไว้จะไม่ถูกลบ แต่จะไม่ระบุงบ`)) return;
              onDone(await del<FinanceSummary>(`/finance/budgets/${budget.id}`));
            }}
          >
            ลบงบ
          </Button>
        )
      }
    >
      <TextField label="ชื่องบ" required maxLength={FIELD.MEDIUM} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="เช่น Startup Bootcamp 2569" />
      <div className="grid grid-cols-2 gap-5">
        <TextField label="ภาคเรียน / ช่วงเวลา" required maxLength={40} value={f.term} onChange={(e) => set({ term: e.target.value })} />
        <TextField label="วงเงิน (บาท)" required type="number" min="0" step="0.01" inputMode="decimal" value={f.cap} onChange={(e) => set({ cap: e.target.value })} />
      </div>
      <TextArea label="หมายเหตุ" maxLength={FIELD.NOTE} rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
    </SheetForm>
  );
}

// ── Transaction detail ──

function TxDetail({ tx, onChanged, onClose }: { tx: Transaction; onChanged: (t: Transaction | null) => void; onClose: () => void }) {
  const { profile, isCommittee, isAdmin } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [fresh, setFresh] = useState(false);
  const status = txStatus(tx);
  const canDecide = isCommittee && tx.status === 'pending' && (tx.requestedBy !== profile?.userId || isAdmin);
  const canDelete = (tx.requestedBy === profile?.userId && tx.status === 'pending') || isAdmin;

  const decide = async (decision: 'approve' | 'reject') => {
    try {
      onChanged(await post<Transaction>(`/finance/transactions/${tx.id}/decision`, { decision }));
      setFresh(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="text-[14.5px] text-ink-3">{tx.kind === 'income' ? 'รายรับ' : 'ขอเบิก'} (บาท)</div>
        <Money value={tx.amount} sign={tx.kind === 'income' ? '+' : undefined} className="block text-[40px] leading-tight font-bold" />
        <p className="mt-1 text-[18px] font-semibold">{tx.title}</p>
      </div>
      <div className="rounded-[18px] bg-ground px-4 py-4">
        <RouteLine stops={txRoute(tx)} />
      </div>
      {status && (
        <div>
          <Status kind={status} by={tx.decidedByName} at={tx.decidedAt} size="lg" fresh={fresh} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
        <Field label="หมวด">{tx.category}</Field>
        <Field label="วันที่">{dateTH(tx.occurredOn)}</Field>
        <Field label="ตัดจากงบ">{tx.budgetName}</Field>
        <Field label="ผู้ขอ / ผู้บันทึก">{tx.requesterName}</Field>
        {tx.note && (
          <Field label="หมายเหตุ" className="col-span-2">
            {tx.note}
          </Field>
        )}
      </div>
      {tx.receiptUrl && (
        <a
          href={tx.receiptUrl}
          target="_blank"
          rel="noreferrer"
          className="flex h-12 items-center justify-center gap-2 rounded-[14px] text-[16px] font-semibold shadow-[inset_0_0_0_1.5px_var(--color-rule)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]"
        >
          <ExternalLink className="size-[18px]" aria-hidden />
          เปิดใบเสร็จ / หลักฐาน
        </a>
      )}
      {canDecide && (
        <div className="grid grid-cols-2 gap-2.5">
          <ActionButton kind="approved" label="อนุมัติ" onPress={() => decide('approve')} className="h-[54px] text-[17px]" />
          <ActionButton kind="rejected" label="ไม่อนุมัติ" onPress={() => decide('reject')} className="h-[54px] text-[17px]" />
        </div>
      )}
      {isCommittee && tx.status === 'pending' && tx.requestedBy === profile?.userId && !isAdmin && (
        <p className="rounded-[14px] bg-ground px-4 py-3 text-[15px] text-ink-2">ใบนี้เป็นของคุณเอง ต้องให้กรรมการคนอื่นอนุมัติ</p>
      )}
      {canDelete && (
        <div>
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 />}
            onClick={async () => {
              if (!confirm(`ยกเลิกใบ ${tx.docNo}?`)) return;
              try {
                await del(`/finance/transactions/${tx.id}`);
                onChanged(null);
                onClose();
              } catch (e) {
                toast(errorMessage(e), 'error');
              }
            }}
          >
            ยกเลิกใบนี้
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Ledger ──

function TxState({ t }: { t: Transaction }) {
  const status = txStatus(t);
  return <Status kind={status ?? 'pending'} size="sm" />;
}

function Ledger({ rows, onOpen }: { rows: Transaction[]; onOpen: (t: Transaction) => void }) {
  if (!rows.length) return <EmptyState title="ไม่มีรายการในหมวดนี้" />;
  return (
    <div className="card overflow-hidden">
      <div className="hidden grid-cols-[72px_minmax(0,1fr)_120px_130px] gap-4 border-b-[1.5px] border-rule-soft px-5 py-3 text-[14px] font-semibold text-ink-3 md:grid">
        <span>วันที่</span>
        <span>รายการ</span>
        <span className="text-right">จำนวน (บาท)</span>
        <span>สถานะ</span>
      </div>
      <ul>
        {rows.map((t) => (
          <li key={t.id} className="list-row">
            <button
              type="button"
              onClick={() => onOpen(t)}
              className={cx(
                'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 text-left transition-colors hover:bg-ground/60',
                'md:grid-cols-[72px_minmax(0,1fr)_120px_130px]',
                t.status === 'rejected' && 'text-ink-3'
              )}
            >
              <span className="num hidden text-[15px] text-ink-2 md:block">{dateShort(t.occurredOn)}</span>
              <span className="min-w-0">
                <span className="block text-[16.5px] leading-snug font-semibold">{t.title}</span>
                <span className="block truncate text-[14px] text-ink-3">
                  <span className="md:hidden">{dateShort(t.occurredOn)} · </span>
                  {t.category}
                  {t.budgetName && ` · ${t.budgetName}`} · {t.requesterName}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1 md:contents">
                <Money
                  value={t.amount}
                  sign={t.kind === 'income' ? '+' : '−'}
                  className={cx('text-right text-[17px] font-bold', t.status === 'rejected' && 'text-ink-3 line-through')}
                />
                <span className="md:flex">
                  <TxState t={t} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type LedgerTab = 'all' | 'pending' | 'income' | 'expense' | 'rejected';

export function FinancePage() {
  const { isCommittee } = useSession();
  const summary = useResource<FinanceSummary>(isCommittee ? '/finance/summary' : null);
  const txs = useResource<Transaction[]>(isCommittee ? '/finance/transactions' : '/finance/mine');
  const budgets = useResource<BudgetRef[]>('/finance/budgets');
  const [tab, setTab] = useState<LedgerTab>('all');
  const [form, setForm] = useState<TxKind | null>(null);
  const [budgetEdit, setBudgetEdit] = useState<Budget | 'new' | null>(null);
  const [open, setOpen] = useState<Transaction | null>(null);

  useEffect(() => {
    if (takeQueryParam('new') === 'expense') setForm('expense');
  }, []);

  const rows = txs.data ?? [];
  const counts = useMemo(
    () => ({
      all: rows.length,
      pending: rows.filter((t) => t.status === 'pending').length,
      income: rows.filter((t) => t.kind === 'income').length,
      expense: rows.filter((t) => t.kind === 'expense').length,
      rejected: rows.filter((t) => t.status === 'rejected').length,
    }),
    [rows]
  );
  const visible = rows.filter((t) =>
    tab === 'all' ? true : tab === 'pending' ? t.status === 'pending' : tab === 'rejected' ? t.status === 'rejected' : t.kind === tab
  );

  const refreshAll = () => {
    void txs.reload();
    void summary.reload();
    void budgets.reload();
  };

  const s = summary.data;

  return (
    <>
      <PageHeader
        title={isCommittee ? 'การเงิน' : 'ใบเบิกของฉัน'}
        description={isCommittee ? 'รายรับรายจ่าย ใบเบิกที่รออนุมัติ และงบของแต่ละโครงการ' : 'เบิกค่าใช้จ่ายที่สำรองจ่ายให้ชมรม แล้วดูได้ว่าถึงขั้นไหน'}
        actions={
          <>
            {isCommittee && (
              <Button icon={<Plus />} onClick={() => setForm('income')}>
                บันทึกรายรับ
              </Button>
            )}
            <Button variant="primary" icon={<Plus />} onClick={() => setForm('expense')}>
              เขียนใบเบิก
            </Button>
          </>
        }
      />
      <PageBody>
        <div className={cx('grid gap-8', isCommittee && 'lg:grid-cols-[minmax(0,1fr)_360px]')}>
          <div className="min-w-0">
            {isCommittee && <TabRow
              className="mb-4"
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'all', label: 'ทั้งหมด', count: counts.all },
                { value: 'pending', label: 'รออนุมัติ', count: counts.pending },
                { value: 'income', label: 'รายรับ', count: counts.income },
                { value: 'expense', label: 'รายจ่าย', count: counts.expense },
                { value: 'rejected', label: 'ไม่อนุมัติ', count: counts.rejected },
              ]}
            />}
            {txs.loading && !txs.data ? (
              <Spinner />
            ) : txs.error && !txs.data ? (
              <ErrorNote message={txs.error} onRetry={txs.reload} />
            ) : isCommittee ? (
              <Ledger rows={visible} onOpen={setOpen} />
            ) : rows.length === 0 ? (
              <EmptyState
                title="ยังไม่เคยเขียนใบเบิก"
                body="สำรองจ่ายค่าอะไรให้ชมรมไป เขียนใบเบิกพร้อมลิงก์ใบเสร็จได้เลย"
                action={
                  <Button variant="primary" onClick={() => setForm('expense')}>
                    เขียนใบเบิก
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {rows.map((t) => (
                  <Card
                    key={t.id}
                    icon={<ReceiptText />}
                    title={t.title}
                    meta={`${t.category} · ${dateShort(t.occurredOn)}`}
                    docNo={t.docNo}
                    aside={<AmountAside value={moneyShort(t.amount)} />}
                    onOpen={() => setOpen(t)}
                  >
                    <RouteLine stops={txRoute(t)} className="mt-1" />
                  </Card>
                ))}
              </div>
            )}
          </div>

          {isCommittee && (
            <aside className="flex min-w-0 flex-col gap-6">
              <section className="card px-5 py-5">
                <div className="text-[14.5px] text-ink-3">ยอดคงเหลือ (บาท)</div>
                <div className={cx('num text-[40px] leading-tight font-bold', (s?.balance ?? 0) < 0 && 'text-brand-ink')}>
                  {s ? <Money value={s.balance} /> : '—'}
                </div>
                {s && (
                  <dl className="num mt-4 grid grid-cols-2 gap-3 rounded-[14px] bg-ground px-4 py-3 text-[15.5px]">
                    <div>
                      <dt className="text-[13.5px] text-ink-3">รับทั้งหมด</dt>
                      <dd className="font-semibold">
                        <Money value={s.income} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[13.5px] text-ink-3">จ่ายทั้งหมด</dt>
                      <dd className="font-semibold">
                        <Money value={s.expense} />
                      </dd>
                    </div>
                  </dl>
                )}
              </section>

              <section aria-labelledby="budgets-title">
                <SectionHead
                  id="budgets-title"
                  title="งบประมาณ"
                  action={
                    <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => setBudgetEdit('new')}>
                      ตั้งงบ
                    </Button>
                  }
                />
                {!s || s.budgets.length === 0 ? (
                  <EmptyState title="ยังไม่มีงบ" body="ตั้งงบให้แต่ละโครงการ แล้วผูกใบเบิกเข้ากับงบ จะเห็นว่าเหลือเท่าไรก่อนเกินเพดาน" />
                ) : (
                  <ul className="card">
                    {s.budgets.map((b) => (
                      <li key={b.id} className="list-row flex items-start gap-2 px-5 py-4">
                        <div className="min-w-0 flex-1">
                          <CapacityBar name={b.name} cap={b.cap} spent={b.spent} pending={b.pending} />
                          <div className="mt-1 text-[13.5px] text-ink-3">{b.term}</div>
                        </div>
                        <IconButton label={`แก้ไขงบ ${b.name}`} onClick={() => setBudgetEdit(b)} className="-mt-2 -mr-2">
                          <Pencil />
                        </IconButton>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          )}
        </div>
      </PageBody>

      <Sheet open={form !== null} onClose={() => setForm(null)} title={form === 'income' ? 'บันทึกรายรับ' : 'ใบเบิกเงิน'}>
        {form && (
          <TxForm
            kind={form}
            budgets={budgets.data ?? []}
            onCancel={() => setForm(null)}
            onDone={() => {
              setForm(null);
              refreshAll();
            }}
          />
        )}
      </Sheet>

      <Sheet open={budgetEdit !== null} onClose={() => setBudgetEdit(null)} title={budgetEdit === 'new' ? 'ตั้งงบประมาณ' : 'แก้ไขงบประมาณ'}>
        {budgetEdit && (
          <BudgetForm
            budget={budgetEdit === 'new' ? null : budgetEdit}
            onCancel={() => setBudgetEdit(null)}
            onDone={(next) => {
              summary.setData(next);
              setBudgetEdit(null);
              void budgets.reload();
            }}
          />
        )}
      </Sheet>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.kind === 'income' ? 'ใบรับเงิน' : 'ใบเบิกเงิน'} docNo={open?.docNo}>
        {open && (
          <TxDetail
            tx={open}
            onClose={() => setOpen(null)}
            onChanged={(next) => {
              if (next) setOpen(next);
              refreshAll();
            }}
          />
        )}
      </Sheet>
    </>
  );
}
