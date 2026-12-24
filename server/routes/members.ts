import { Router } from 'express';
import { DIVISIONS, FIELD, POSITION_KEYS, ROLES, positionOf, type MemberRef } from '../../src/shared/erp';
import { HttpError, requireActive, requireAdmin, requireCommittee, requireVerified } from '../auth';
import { sql } from '../db';
import { profileById, profiles } from '../queries';
import { asBody, h, notFound, oneOf, optInt, optOneOf, optText, text, uuidParam } from '../validate';

export const members = Router();

// Session: own profile, including pending applicants.
members.get(
  '/me',
  h(async (req, res) => {
    const user = requireVerified(req);
    const profile = await profileById(user.id);
    // Status and role as the server enforces them (they follow the Phase 1 registry; see auth.ts).
    res.json(profile ? { ...profile, status: user.status, role: user.role } : profile);
  })
);

// Own profile / membership application form.
members.put(
  '/me',
  h(async (req, res) => {
    const user = requireVerified(req);
    const b = asBody(req.body);
    const changes = {
      displayName: text(b, 'displayName', FIELD.NAME),
      studentId: optText(b, 'studentId', 20),
      faculty: optText(b, 'faculty', FIELD.NAME),
      yearLevel: optInt(b, 'yearLevel', 1, 8),
      division: optOneOf(b, 'division', DIVISIONS),
      phone: optText(b, 'phone', 20),
      lineId: optText(b, 'lineId', FIELD.SHORT),
      motivation: optText(b, 'motivation', FIELD.LONG),
    };
    // A department position fixes the member's department; only committee changes that.
    const [current] = await sql<{ position: string | null }[]>`select position from profiles where user_id = ${user.id}`;
    const fixedDepartment = positionOf(current?.position)?.department;
    if (fixedDepartment) changes.division = fixedDepartment;
    // A rejected applicant who edits their form re-enters the review queue.
    await sql`
      update profiles set ${sql(changes)},
        status = case when status = 'rejected' then 'pending' else status end
      where user_id = ${user.id}`;
    res.json(await profileById(user.id));
  })
);

// Lightweight list for pickers (assignee, borrower, team member).
members.get(
  '/members/refs',
  h(async (req, res) => {
    requireActive(req);
    res.json(
      await sql<MemberRef[]>`
        select user_id, display_name, student_id, division
        from profiles where status = 'active'
        order by display_name`
    );
  })
);

// Directory: members see active members without contact details; committee sees everyone.
members.get(
  '/members',
  h(async (req, res) => {
    const user = requireActive(req);
    if (user.isCommittee) {
      res.json(await profiles(sql`order by p.status = 'pending' desc, p.display_name`));
      return;
    }
    const rows = await profiles(sql`where p.status = 'active' order by p.display_name`);
    res.json(rows.map((p) => ({ ...p, email: '', phone: null, lineId: null, motivation: null })));
  })
);

// Stamp an application: approve or reject.
members.post(
  '/members/:id/decision',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const decision = oneOf(asBody(req.body), 'decision', ['approve', 'reject'] as const);
    const [row] = await sql`
      update profiles
      set status = ${decision === 'approve' ? 'active' : 'rejected'},
          approved_by = ${user.id}, approved_at = now()
      where user_id = ${id} and status = 'pending'
      returning user_id`;
    if (!row) throw new HttpError(409, 'ใบสมัครนี้ถูกพิจารณาไปแล้ว');
    res.json(await profileById(id));
  })
);

// Committee edits membership fields; only admins change roles.
members.patch(
  '/members/:id',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const b = asBody(req.body);
    const target = await profileById(id);
    if (!target) notFound();

    const changes: Record<string, unknown> = {};
    if ('status' in b) {
      changes.status = oneOf(b, 'status', ['active', 'alumni', 'inactive'] as const);
    }
    if ('division' in b) changes.division = optOneOf(b, 'division', DIVISIONS);
    if ('position' in b) {
      const key = optOneOf(b, 'position', POSITION_KEYS);
      changes.position = key;
      // A department position places the member in that department.
      const department = positionOf(key)?.department;
      if (department) changes.division = department;
    }
    if ('role' in b) {
      requireAdmin(req);
      changes.role = oneOf(b, 'role', ROLES);
    }
    if (!Object.keys(changes).length) throw new HttpError(400, 'ไม่มีข้อมูลที่จะแก้ไข');

    const losesAdmin =
      target.role === 'admin' &&
      ((changes.role && changes.role !== 'admin') || (changes.status && changes.status !== 'active'));
    if (losesAdmin) {
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from profiles where role = 'admin' and status = 'active'`;
      if (n <= 1) throw new HttpError(409, 'ต้องมีผู้ดูแลระบบอย่างน้อย 1 คน');
    }
    if (target.userId === user.id && changes.status && changes.status !== 'active') {
      throw new HttpError(409, 'เปลี่ยนสถานะของตัวเองไม่ได้');
    }

    await sql`update profiles set ${sql(changes)} where user_id = ${id}`;
    res.json(await profileById(id));
  })
);
