import { Router } from 'express';
import { TIERS } from '../../../src/shared/p1';
import { ApiError, h, ok, withActor, jb } from '../core';
import { Input, q, qDate, qUuid, uuidParam } from '../input';

export const organization = Router();

async function requirePerm(tx: Parameters<Parameters<typeof withActor>[1]>[0], code: string) {
  const [{ hasPerm }] = await tx`select app.has_perm(${code})`;
  if (!hasPerm) throw new ApiError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดูข้อมูลนี้');
}

// ── Chart ──
organization.get(
  '/organization/chart',
  h(async (req, res) => {
    const termId = qUuid(req.query as Record<string, unknown>, 'termId');
    const asOf = qDate(req.query as Record<string, unknown>, 'asOf');
    const data = await withActor(req, async (tx) => {
      const [{ orgChart }] = await tx`select app.org_chart(${termId}::uuid, ${asOf}::date)`;
      const term = (orgChart as { term?: { startsOn: string; endsOn: string } | null }).term;
      // Terms are half-open [startsOn, endsOn): a date outside would show an empty, misleading chart.
      if (asOf && term && (asOf < term.startsOn || asOf >= term.endsOn)) {
        throw new ApiError(400, 'VALIDATION', 'วันที่ต้องอยู่ภายในวาระที่เลือก', { asOf: 'วันที่ต้องอยู่ภายในวาระที่เลือก' });
      }
      return orgChart;
    });
    ok(res, data);
  })
);

// ── Departments (master rows + current-term counts from the chart projection) ──
organization.get(
  '/organization/departments',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      await requirePerm(tx, 'organization.read');
      const departments = await tx`
        select id, code, name_th, name_en, description_th, description_en, sort_order, is_active
        from public.departments order by sort_order, code`;
      const [{ orgChart }] = await tx`select app.org_chart(null, null)`;
      const [{ manage }] = await tx`select app.has_org_perm('departments.manage') as manage`;
      return { departments, chart: orgChart, canManage: manage };
    });
    ok(res, data);
  })
);

function departmentInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) input.text('code', { max: 10, required: true, pattern: /^[A-Z]{2,10}$/, patternMessage: 'ใช้ตัวอักษรภาษาอังกฤษพิมพ์ใหญ่ 2–10 ตัว' });
  input.text('nameTh', { max: 200, required: true });
  input.text('nameEn', { max: 200, required: true });
  input.text('descriptionTh', { max: 2000 });
  input.text('descriptionEn', { max: 2000 });
  input.int('sortOrder', { min: 0, max: 10000 });
  input.bool('isActive');
  return input.done();
}

organization.post(
  '/organization/departments',
  h(async (req, res) => {
    const p = departmentInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_department(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);

organization.patch(
  '/organization/departments/:id',
  h(async (req, res) => {
    const p = { ...departmentInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_department(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);

// ── Positions ──
organization.get(
  '/organization/positions',
  h(async (req, res) => {
    const tier = q(req.query as Record<string, unknown>, 'tier', 20);
    const dept = q(req.query as Record<string, unknown>, 'department', 10);
    const data = await withActor(req, async (tx) => {
      await requirePerm(tx, 'organization.read');
      const positions = await tx`
        select p.id, p.code, p.name_th, p.name_en, p.tier, p.department_id, d.code as department_code, d.name_th as department_th,
               p.description_th, p.description_en, p.max_concurrent_holders, p.sort_order, p.is_active
        from public.positions p left join public.departments d on d.id = p.department_id
        where true
          ${tier && (TIERS as readonly string[]).includes(tier) ? tx`and p.tier = ${tier}` : tx``}
          ${dept ? tx`and d.code = ${dept}` : tx``}
        order by p.sort_order, p.code`;
      const [{ manage }] = await tx`select app.has_org_perm('positions.manage') as manage`;
      return { positions, canManage: manage };
    });
    ok(res, data);
  })
);

function positionInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) {
    input.text('code', { max: 30, required: true, pattern: /^[A-Z_]{3,30}$/, patternMessage: 'ใช้ A–Z และ _ 3–30 ตัว' });
    input.oneOf('tier', TIERS, { required: true });
  } else if (input.has('tier')) {
    input.oneOf('tier', TIERS);
  }
  input.uuid('departmentId');
  input.text('nameTh', { max: 200, required: true });
  input.text('nameEn', { max: 200, required: true });
  input.text('descriptionTh', { max: 2000 });
  input.text('descriptionEn', { max: 2000 });
  input.int('maxConcurrentHolders', { min: 1, max: 100 });
  input.int('sortOrder', { min: 0, max: 10000 });
  input.bool('isActive');
  return input.done();
}

organization.post(
  '/organization/positions',
  h(async (req, res) => {
    const p = positionInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_position(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);

organization.patch(
  '/organization/positions/:id',
  h(async (req, res) => {
    const p = { ...positionInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_position(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);

// ── Terms ──
organization.get(
  '/organization/terms',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const terms = await tx`
        select t.id, t.code, t.name_th, t.name_en, t.starts_on, t.ends_on, t.status, t.closed_at, t.version
        from public.academic_terms t order by t.starts_on desc`;
      const [{ manage }] = await tx`select app.has_org_perm('terms.manage') as manage`;
      const [{ today }] = await tx`select app.today()::text as today`;
      return { terms, canManage: manage, today };
    });
    ok(res, data);
  })
);

function termInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) input.text('code', { max: 30, required: true, pattern: /^[A-Za-z0-9_-]{2,30}$/, patternMessage: 'ใช้ A–Z, 0–9, _ หรือ - 2–30 ตัว' });
  input.text('nameTh', { max: 200, required: create });
  input.text('nameEn', { max: 200, required: create });
  input.date('startsOn', { required: create });
  input.date('endsOn', { required: create });
  const out = input.out as { starts_on?: string; ends_on?: string };
  if (out.starts_on && out.ends_on && out.starts_on >= out.ends_on) input.fail('endsOn', 'วันสิ้นสุดต้องอยู่หลังวันเริ่ม');
  return input.done();
}

organization.post(
  '/organization/terms',
  h(async (req, res) => {
    const p = termInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.create_term(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);

organization.patch(
  '/organization/terms/:id',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const v = Input.from(req.body).version();
    const { version: _v, ...rest } = req.body as Record<string, unknown>;
    const p = termInput(rest, false);
    const version = await withActor(req, async (tx) => (await tx`select app.update_term(${id}, ${v}, ${jb(p)}::jsonb) as v`)[0].v);
    ok(res, { version });
  })
);

organization.post(
  '/organization/terms/:id/activate',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    input.done();
    const version = await withActor(req, async (tx) => (await tx`select app.activate_term(${id}, ${v}) as v`)[0].v);
    ok(res, { version });
  })
);

organization.post(
  '/organization/terms/:id/close',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    input.text('reason', { max: 500, required: true });
    const { reason } = input.done() as { reason: string };
    const result = await withActor(req, async (tx) => (await tx`select app.close_term(${id}, ${v}, ${reason}) as r`)[0].r);
    ok(res, result);
  })
);

organization.delete(
  '/organization/terms/:id',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    await withActor(req, (tx) => tx`select app.delete_draft_term(${id})`);
    ok(res, { deleted: true });
  })
);

// ── Appointments ──
organization.get(
  '/appointments',
  h(async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const termId = qUuid(query, 'termId');
    const memberId = qUuid(query, 'memberId');
    const status = q(query, 'status', 12);
    const department = q(query, 'department', 10);
    const data = await withActor(req, async (tx) => {
      const rows = await tx`
        select a.id, a.member_id, a.term_id, a.position_id, a.reports_to_appointment_id, a.starts_on, a.ends_on, a.status,
               a.is_primary, a.appointment_note, a.ended_reason, a.version, a.activated_at,
               p.code as position_code, p.name_th as position_th, p.tier, d.code as department_code, d.name_th as department_th,
               m.first_name_th, m.last_name_th, m.nickname, m.member_code,
               t.code as term_code, t.status as term_status
        from public.member_appointments a
        join public.positions p on p.id = a.position_id
        left join public.departments d on d.id = p.department_id
        left join public.members m on m.id = a.member_id
        join public.academic_terms t on t.id = a.term_id
        where a.term_id = coalesce(${termId}::uuid, app.current_term_id())
          ${memberId ? tx`and a.member_id = ${memberId}` : tx``}
          ${status ? tx`and a.status = ${status}` : tx``}
          ${department ? tx`and d.code = ${department.toUpperCase()}` : tx``}
        order by p.sort_order, a.starts_on, m.first_name_th`;
      const [perm] = await tx`select app.has_term_perm('appointments.manage', coalesce(${termId}::uuid, app.current_term_id())) as manage`;
      return { appointments: rows, canManage: perm.manage };
    });
    ok(res, data);
  })
);

organization.post(
  '/appointments',
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.uuid('memberId', { required: true });
    input.uuid('termId', { required: true });
    input.uuid('positionId', { required: true });
    input.uuid('reportsToAppointmentId');
    input.date('startsOn', { required: true });
    input.date('endsOn', { required: true });
    input.bool('isPrimary');
    input.bool('activate');
    input.text('appointmentNote', { max: 1000 });
    const o = input.out as { starts_on?: string; ends_on?: string };
    if (o.starts_on && o.ends_on && o.starts_on >= o.ends_on) input.fail('endsOn', 'วันสิ้นสุดต้องอยู่หลังวันเริ่ม');
    const p = input.done();
    const id = await withActor(req, async (tx) => (await tx`select app.create_appointment(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);

organization.post(
  '/appointments/:id/:action',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    let result: unknown;
    switch (req.params.action) {
      case 'activate': {
        input.done();
        result = await withActor(req, async (tx) => ({ version: (await tx`select app.activate_appointment(${id}, ${v}) as v`)[0].v }));
        break;
      }
      case 'end': {
        input.date('endsOn', { required: true });
        input.text('reason', { max: 500, required: true });
        const b = input.done() as { ends_on: string; reason: string };
        result = await withActor(req, async (tx) => (await tx`select app.end_appointment(${id}, ${v}, ${b.ends_on}::date, ${b.reason}) as r`)[0].r);
        break;
      }
      case 'cancel': {
        input.text('reason', { max: 500, required: true });
        const b = input.done() as { reason: string };
        result = await withActor(req, async (tx) => (await tx`select app.cancel_appointment(${id}, ${v}, ${b.reason}) as r`)[0].r);
        break;
      }
      case 'transfer': {
        input.uuid('positionId', { required: true });
        input.date('effectiveOn', { required: true });
        input.text('reason', { max: 500, required: true });
        input.uuid('reportsToAppointmentId');
        const b = input.done();
        result = await withActor(req, async (tx) => (await tx`select app.transfer_appointment(${id}, ${v}, ${jb(b)}::jsonb) as r`)[0].r);
        break;
      }
      case 'reports-to': {
        input.uuid('reportsToAppointmentId');
        const b = input.done() as { reports_to_appointment_id?: string | null };
        result = await withActor(req, async (tx) => ({
          version: (await tx`select app.set_reports_to(${id}, ${v}, ${b.reports_to_appointment_id ?? null}::uuid) as v`)[0].v,
        }));
        break;
      }
      default:
        throw new ApiError(404, 'NOT_FOUND', 'ไม่พบคำสั่ง');
    }
    ok(res, result);
  })
);
