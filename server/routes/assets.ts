import { Router } from 'express';
import { ASSET_CONDITIONS, FIELD } from '../../src/shared/erp';
import { HttpError, requireActive, requireCommittee } from '../auth';
import { sql } from '../db';
import { assets as assetsQuery, loans as loansQuery } from '../queries';
import {
  asBody,
  bool,
  dateOnly,
  h,
  notFound,
  oneOf,
  optOneOf,
  optText,
  optUuid,
  text,
  uuidParam,
} from '../validate';

export const assets = Router();

async function nextAssetCode(): Promise<string> {
  const [{ n }] = await sql<{ n: number }[]>`
    select coalesce(max(substring(code from '^EQ-(\\d+)$')::int), 0) + 1 as n from assets`;
  return `EQ-${String(n).padStart(3, '0')}`;
}

function assetFields(b: Record<string, unknown>) {
  return {
    name: text(b, 'name', FIELD.MEDIUM),
    category: text(b, 'category', FIELD.SHORT),
    condition: oneOf(b, 'condition', ASSET_CONDITIONS),
    location: optText(b, 'location', FIELD.MEDIUM),
    note: optText(b, 'note', FIELD.NOTE),
  };
}

assets.get(
  '/assets',
  h(async (req, res) => {
    requireActive(req);
    res.json(await assetsQuery());
  })
);

assets.post(
  '/assets',
  h(async (req, res) => {
    requireCommittee(req);
    const b = asBody(req.body);
    const code = optText(b, 'code', 30) || (await nextAssetCode());
    try {
      const [{ id }] = await sql<{ id: string }[]>`
        insert into assets ${sql({ code, ...assetFields(b) })} returning id`;
      const [row] = await assetsQuery(sql`where a.id = ${id}`);
      res.status(201).json(row);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new HttpError(409, `รหัส ${code} ถูกใช้แล้ว`);
      throw error;
    }
  })
);

assets.put(
  '/assets/:id',
  h(async (req, res) => {
    requireCommittee(req);
    const id = uuidParam(req.params.id);
    const [found] = await sql`update assets set ${sql(assetFields(asBody(req.body)))} where id = ${id} returning id`;
    if (!found) notFound();
    const [row] = await assetsQuery(sql`where a.id = ${id}`);
    res.json(row);
  })
);

assets.delete(
  '/assets/:id',
  h(async (req, res) => {
    requireCommittee(req);
    const id = uuidParam(req.params.id);
    const [open] = await sql`select 1 from loans where asset_id = ${id} and status in ('requested', 'out')`;
    if (open) throw new HttpError(409, 'มีใบยืมค้างอยู่ ลบไม่ได้');
    await sql`delete from assets where id = ${id}`;
    res.status(204).end();
  })
);

// ── Loans ──

assets.get(
  '/loans',
  h(async (req, res) => {
    const user = requireActive(req);
    const mine = req.query.scope === 'mine' || !user.isCommittee;
    res.json(await loansQuery(mine ? sql`where l.borrower_id = ${user.id}` : sql``));
  })
);

// A member requests a slip; committee can hand over on the spot for someone (status out).
assets.post(
  '/loans',
  h(async (req, res) => {
    const user = requireActive(req);
    const b = asBody(req.body);
    const assetId = optUuid(b, 'assetId');
    if (!assetId) throw new HttpError(400, 'กรุณาเลือกครุภัณฑ์');
    const handover = bool(b, 'handover') && user.isCommittee;
    const borrowerId = (user.isCommittee && optUuid(b, 'borrowerId')) || user.id;
    if (handover && borrowerId === user.id && !user.isAdmin) {
      throw new HttpError(403, 'ส่งมอบให้ตัวเองไม่ได้ ให้กรรมการคนอื่นอนุมัติ');
    }
    const dueOn = dateOnly(b, 'dueOn');
    try {
      const [{ id }] = await sql<{ id: string }[]>`
        insert into loans (doc_no, asset_id, borrower_id, purpose, due_on, status, decided_by, decided_at)
        values (
          next_doc_no('LN'), ${assetId}, ${borrowerId}, ${text(b, 'purpose', 300)}, ${dueOn},
          ${handover ? 'out' : 'requested'}, ${handover ? user.id : null}, ${handover ? sql`now()` : null}
        ) returning id`;
      const [row] = await loansQuery(sql`where l.id = ${id}`, sql``);
      res.status(201).json(row);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '23505') throw new HttpError(409, 'ครุภัณฑ์นี้มีใบยืมค้างอยู่แล้ว');
      if (code === '23503') throw new HttpError(404, 'ไม่พบครุภัณฑ์หรือสมาชิก');
      throw error;
    }
  })
);

assets.post(
  '/loans/:id/decision',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const decision = oneOf(asBody(req.body), 'decision', ['approve', 'reject'] as const);
    const [loan] = await sql<{ borrowerId: string; status: string }[]>`
      select borrower_id, status from loans where id = ${id}`;
    if (!loan) notFound();
    if (loan.status !== 'requested') throw new HttpError(409, 'รายการนี้ได้รับการพิจารณาไปแล้ว');
    if (loan.borrowerId === user.id && !user.isAdmin) {
      throw new HttpError(403, 'อนุมัติใบยืมของตัวเองไม่ได้');
    }
    await sql`
      update loans set status = ${decision === 'approve' ? 'out' : 'rejected'},
        decided_by = ${user.id}, decided_at = now()
      where id = ${id}`;
    const [row] = await loansQuery(sql`where l.id = ${id}`, sql``);
    res.json(row);
  })
);

// Receive the item back, optionally recording its condition.
assets.post(
  '/loans/:id/return',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const condition = optOneOf(asBody(req.body ?? {}), 'condition', ASSET_CONDITIONS);
    const [loan] = await sql<{ assetId: string }[]>`
      update loans set status = 'returned', returned_at = now(), received_by = ${user.id}
      where id = ${id} and status = 'out'
      returning asset_id`;
    if (!loan) throw new HttpError(409, 'ใบนี้ไม่ได้อยู่ในสถานะกำลังยืม');
    if (condition) await sql`update assets set condition = ${condition} where id = ${loan.assetId}`;
    const [row] = await loansQuery(sql`where l.id = ${id}`, sql``);
    res.json(row);
  })
);

assets.delete(
  '/loans/:id',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const [loan] = await sql<{ borrowerId: string; status: string }[]>`
      select borrower_id, status from loans where id = ${id}`;
    if (!loan) notFound();
    if (!(loan.borrowerId === user.id && loan.status === 'requested') && !user.isAdmin) {
      throw new HttpError(403, 'ยกเลิกได้เฉพาะใบยืมของตัวเองที่ยังรออนุมัติ');
    }
    await sql`delete from loans where id = ${id}`;
    res.status(204).end();
  })
);
