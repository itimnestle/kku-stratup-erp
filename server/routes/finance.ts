import { Router } from 'express';
import { EXPENSE_CATEGORIES, FIELD, INCOME_CATEGORIES } from '../../src/shared/erp';
import { HttpError, requireActive, requireCommittee } from '../auth';
import { sql } from '../db';
import { financeSummary, transactions } from '../queries';
import {
  asBody,
  dateOnly,
  h,
  money,
  notFound,
  oneOf,
  optText,
  optUrl,
  optUuid,
  text,
  uuidParam,
} from '../validate';

export const finance = Router();

finance.get(
  '/finance/summary',
  h(async (req, res) => {
    requireCommittee(req);
    res.json(await financeSummary());
  })
);

finance.get(
  '/finance/transactions',
  h(async (req, res) => {
    requireCommittee(req);
    res.json(await transactions());
  })
);

finance.get(
  '/finance/mine',
  h(async (req, res) => {
    const user = requireActive(req);
    res.json(await transactions(sql`where t.requested_by = ${user.id}`));
  })
);

// Members file expense slips (ใบเบิก) for approval; committee also records income,
// which is stamped by the recorder on entry.
finance.post(
  '/finance/transactions',
  h(async (req, res) => {
    const user = requireActive(req);
    const b = asBody(req.body);
    const kind = oneOf(b, 'kind', ['income', 'expense'] as const);
    if (kind === 'income' && !user.isCommittee) {
      throw new HttpError(403, 'บันทึกรายรับได้เฉพาะกรรมการ');
    }
    const category = oneOf(b, 'category', kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);
    const autoApprove = kind === 'income';
    const [{ id }] = await sql<{ id: string }[]>`
      insert into transactions (
        doc_no, kind, amount, title, category, budget_id, occurred_on, receipt_url, note,
        requested_by, status, decided_by, decided_at
      ) values (
        next_doc_no(${kind === 'income' ? 'RC' : 'EX'}), ${kind}, ${money(b, 'amount')},
        ${text(b, 'title', FIELD.TITLE)}, ${category}, ${optUuid(b, 'budgetId')},
        ${dateOnly(b, 'occurredOn')}, ${optUrl(b, 'receiptUrl')}, ${optText(b, 'note', FIELD.NOTE)},
        ${user.id}, ${autoApprove ? 'approved' : 'pending'},
        ${autoApprove ? user.id : null}, ${autoApprove ? sql`now()` : null}
      ) returning id`;
    const [row] = await transactions(sql`where t.id = ${id}`, sql``);
    res.status(201).json(row);
  })
);

// Stamp an expense slip. Nobody stamps their own slip, except an admin.
finance.post(
  '/finance/transactions/:id/decision',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const decision = oneOf(asBody(req.body), 'decision', ['approve', 'reject'] as const);
    const [tx] = await sql<{ requestedBy: string; status: string }[]>`
      select requested_by, status from transactions where id = ${id}`;
    if (!tx) notFound();
    if (tx.status !== 'pending') throw new HttpError(409, 'รายการนี้ได้รับการพิจารณาไปแล้ว');
    if (tx.requestedBy === user.id && !user.isAdmin) {
      throw new HttpError(403, 'อนุมัติใบเบิกของตัวเองไม่ได้ ให้กรรมการคนอื่นอนุมัติ');
    }
    await sql`
      update transactions
      set status = ${decision === 'approve' ? 'approved' : 'rejected'},
          decided_by = ${user.id}, decided_at = now()
      where id = ${id}`;
    const [row] = await transactions(sql`where t.id = ${id}`, sql``);
    res.json(row);
  })
);

finance.delete(
  '/finance/transactions/:id',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const [tx] = await sql<{ requestedBy: string; status: string }[]>`
      select requested_by, status from transactions where id = ${id}`;
    if (!tx) notFound();
    const ownPending = tx.requestedBy === user.id && tx.status === 'pending';
    if (!ownPending && !user.isAdmin) {
      throw new HttpError(403, 'ยกเลิกได้เฉพาะใบของตัวเองที่ยังไม่ได้รับการพิจารณา');
    }
    await sql`delete from transactions where id = ${id}`;
    res.status(204).end();
  })
);

// ── Budgets ──

// Budget names for the expense-slip picker (any member).
finance.get(
  '/finance/budgets',
  h(async (req, res) => {
    requireActive(req);
    res.json(await sql`select id, name, term from budgets order by created_at desc`);
  })
);

function budgetFields(b: Record<string, unknown>) {
  return {
    name: text(b, 'name', FIELD.MEDIUM),
    term: text(b, 'term', 40),
    cap: money(b, 'cap', true),
    note: optText(b, 'note', FIELD.NOTE),
  };
}

finance.post(
  '/finance/budgets',
  h(async (req, res) => {
    const user = requireCommittee(req);
    await sql`insert into budgets ${sql({ ...budgetFields(asBody(req.body)), createdBy: user.id })}`;
    res.status(201).json(await financeSummary());
  })
);

finance.put(
  '/finance/budgets/:id',
  h(async (req, res) => {
    requireCommittee(req);
    const id = uuidParam(req.params.id);
    const [row] = await sql`
      update budgets set ${sql(budgetFields(asBody(req.body)))} where id = ${id} returning id`;
    if (!row) notFound();
    res.json(await financeSummary());
  })
);

finance.delete(
  '/finance/budgets/:id',
  h(async (req, res) => {
    requireCommittee(req);
    await sql`delete from budgets where id = ${uuidParam(req.params.id)}`;
    res.json(await financeSummary());
  })
);
