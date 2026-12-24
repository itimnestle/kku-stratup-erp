import { Router } from 'express';
import { ACCOUNT_STATUSES, ROLE_CODES, SCOPE_TYPES } from '../../../src/shared/p1';
import { env } from '../../env';
import { ApiError, h, ok, rateLimit, withActor, type Tx, jb } from '../core';
import { Input, q, qDate, qInt, qUuid, uuidParam } from '../input';

export const admin = Router();

async function need(tx: Tx, code: string) {
  const [{ allowed }] = await tx`select app.has_perm(${code}) as allowed`;
  if (!allowed) throw new ApiError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดูข้อมูลนี้');
}

// ── Accounts ──
admin.get(
  '/admin/accounts',
  h(async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const status = q(query, 'status', 10);
    const search = q(query, 'q', 100)?.toLowerCase() ?? null;
    const data = await withActor(req, async (tx) => {
      await need(tx, 'accounts.manage');
      const rows = await tx`
        select ua.user_id, ua.email_normalized as email, ua.status, ua.member_id, ua.is_bootstrap_operator, ua.status_reason,
               ua.verified_at, ua.last_seen_at, ua.created_at, ua.version,
               m.member_code, m.first_name_th, m.last_name_th, m.nickname,
               (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'role_code', r.code, 'role_th', r.name_th,
                         'scope_type', g.scope_type, 'term_id', g.term_id, 'department_id', g.department_id,
                         'department_code', d.code, 'expires_at', g.expires_at, 'version', g.version) order by r.code), '[]'::jsonb)
                  from public.user_role_grants g join public.roles r on r.id = g.role_id
                  left join public.departments d on d.id = g.department_id
                  where g.user_id = ua.user_id and g.revoked_at is null) as grants
        from public.user_accounts ua
        left join public.members m on m.id = ua.member_id
        where true
          ${status && (ACCOUNT_STATUSES as readonly string[]).includes(status) ? tx`and ua.status = ${status}` : tx``}
          ${search ? tx`and (ua.email_normalized like ${'%' + search.replace(/[\\%_]/g, (c) => '\\' + c) + '%'}
                            or m.search_text like ${'%' + search.replace(/[\\%_]/g, (c) => '\\' + c) + '%'})` : tx``}
        order by (ua.status = 'PENDING') desc, ua.created_at desc
        limit 500`;
      return rows;
    });
    ok(res, data);
  })
);

admin.post(
  '/admin/accounts/:userId/:action',
  h(async (req, res) => {
    const userId = uuidParam(req.params.userId);
    const input = Input.from(req.body);
    input.text('reason', { max: 500, required: true });
    switch (req.params.action) {
      case 'status': {
        input.oneOf('status', ['ACTIVE', 'BLOCKED', 'REVOKED'] as const, { required: true });
        const b = input.done() as { status: string; reason: string };
        await withActor(req, (tx) => tx`select app.set_account_status(${userId}, ${b.status}, ${b.reason})`);
        break;
      }
      case 'link': {
        input.uuid('memberId', { required: true });
        const b = input.done() as { member_id: string; reason: string };
        await withActor(req, (tx) => tx`select app.link_account(${userId}, ${b.member_id}, ${b.reason})`);
        break;
      }
      case 'unlink': {
        const b = input.done() as { reason: string };
        await withActor(req, (tx) => tx`select app.unlink_account(${userId}, ${b.reason})`);
        break;
      }
      default:
        throw new ApiError(404, 'NOT_FOUND', 'ไม่พบคำสั่ง');
    }
    ok(res, { saved: true });
  })
);

// ── Invitations ──
admin.get(
  '/admin/invitations',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      await need(tx, 'invitations.manage');
      return tx`
        select i.id, i.member_id, i.invited_email_normalized as email,
               case when i.status = 'PENDING' and i.expires_at <= now() then 'EXPIRED' else i.status end as status,
               i.expires_at, i.accepted_at, i.revoked_at, i.created_at,
               m.member_code, m.first_name_th, m.last_name_th, m.nickname
        from public.invitations i left join public.members m on m.id = i.member_id
        order by i.created_at desc limit 300`;
    });
    ok(res, data);
  })
);

admin.post(
  '/admin/invitations',
  rateLimit('invite', 30, 60_000),
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.uuid('memberId', { required: true });
    input.text('email', { max: 320, required: true, pattern: /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/, patternMessage: 'อีเมลไม่ถูกต้อง' });
    const b = input.done() as { member_id: string; email: string };
    const result = await withActor(req, async (tx) => {
      const [{ r }] = await tx`select app.create_invitation(${b.member_id}, ${b.email}) as r`;
      return r as { id: string; token: string; expiresAt: string };
    });
    // The token is returned exactly once, embedded in the link; it is never stored or logged.
    const origin = env.publicOrigin || `${req.protocol}://${req.get('host')}`;
    res.status(201);
    ok(res, { id: result.id, expiresAt: result.expiresAt, link: `${origin}/accept-invite?token=${result.token}` });
  })
);

admin.post(
  '/admin/invitations/:id/revoke',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    input.text('reason', { max: 500, required: true });
    const b = input.done() as { reason: string };
    await withActor(req, (tx) => tx`select app.revoke_invitation(${id}, ${b.reason})`);
    ok(res, { revoked: true });
  })
);

// ── Roles & grants ──
admin.get(
  '/admin/roles',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      await need(tx, 'roles.read');
      const roles = await tx`
        select r.id, r.code, r.name_th, r.name_en, r.description, r.is_active,
               coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'scope_rule', rp.scope_rule) order by p.code)
                        filter (where p.id is not null), '[]'::jsonb) as permissions
        from public.roles r
        left join public.role_permissions rp on rp.role_id = r.id
        left join public.permissions p on p.id = rp.permission_id
        group by r.id order by r.code`;
      const permissions = await tx`select code, description from public.permissions order by code`;
      const [{ canGrant }] = await tx`select app.has_org_perm('roles.grant') as can_grant`;
      return { roles, permissions, canGrant };
    });
    ok(res, data);
  })
);

admin.get(
  '/admin/grants',
  h(async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const userId = qUuid(query, 'userId');
    const includeRevoked = query.includeRevoked === '1';
    const data = await withActor(req, async (tx) => {
      await need(tx, 'roles.read');
      return tx`
        select g.id, g.user_id, ua.email_normalized as email, r.code as role_code, r.name_th as role_th,
               g.scope_type, g.term_id, t.code as term_code, g.department_id, d.code as department_code,
               g.appointment_id, g.starts_at, g.expires_at, g.revoked_at, g.reason, g.revoke_reason, g.version,
               m.first_name_th, m.last_name_th, m.nickname
        from public.user_role_grants g
        join public.roles r on r.id = g.role_id
        left join public.user_accounts ua on ua.user_id = g.user_id
        left join public.members m on m.id = ua.member_id
        left join public.academic_terms t on t.id = g.term_id
        left join public.departments d on d.id = g.department_id
        where (${includeRevoked} or g.revoked_at is null)
          ${userId ? tx`and g.user_id = ${userId}` : tx``}
        order by g.revoked_at is not null, g.created_at desc
        limit 500`;
    });
    ok(res, data);
  })
);

admin.post(
  '/admin/grants',
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.uuid('userId', { required: true });
    input.oneOf('roleCode', ROLE_CODES, { required: true });
    input.oneOf('scopeType', SCOPE_TYPES, { required: true });
    input.uuid('termId');
    input.uuid('departmentId');
    input.uuid('appointmentId');
    input.text('expiresAt', { max: 40, pattern: /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, patternMessage: 'วันเวลาไม่ถูกต้อง' });
    input.text('reason', { max: 500, required: true });
    const o = input.out as Record<string, unknown>;
    if (o.scope_type === 'TERM' && !o.term_id) input.fail('termId', 'กรุณาเลือกวาระ');
    if (o.scope_type === 'DEPARTMENT' && (!o.term_id || !o.department_id)) input.fail('departmentId', 'กรุณาเลือกวาระและฝ่าย');
    if (o.scope_type === 'ORGANIZATION') {
      delete o.term_id;
      delete o.department_id;
    }
    if (o.scope_type === 'TERM') delete o.department_id;
    if (typeof o.expires_at === 'string') {
      const at = Date.parse(o.expires_at);
      if (Number.isNaN(at)) input.fail('expiresAt', 'วันเวลาไม่ถูกต้อง');
      else if (at <= Date.now()) input.fail('expiresAt', 'วันหมดอายุต้องอยู่ในอนาคต');
    }
    const p = input.done();
    const id = await withActor(req, async (tx) => (await tx`select app.grant_role(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);

admin.post(
  '/admin/grants/:id/revoke',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    input.text('reason', { max: 500, required: true });
    const b = input.done() as { reason: string };
    await withActor(req, (tx) => tx`select app.revoke_role(${id}, ${v}, ${b.reason})`);
    ok(res, { revoked: true });
  })
);

// ── Audit log ──
admin.get(
  '/admin/audit-logs',
  h(async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const action = q(query, 'action', 60);
    const entityType = q(query, 'entityType', 40);
    const entityId = qUuid(query, 'entityId');
    const actor = qUuid(query, 'actorId');
    const outcome = q(query, 'outcome', 10);
    const from = qDate(query, 'from');
    const to = qDate(query, 'to');
    const page = qInt(query, 'page', 1, 100000, 1);
    const pageSize = qInt(query, 'pageSize', 1, 100, 50);
    const rows = await withActor(req, async (tx) => {
      await need(tx, 'audit.read');
      return tx`
        select l.id, l.event_at, l.actor_user_id, ua.email_normalized as actor_email, l.action, l.entity_type, l.entity_id,
               l.term_id, l.department_id, l.outcome, l.request_id, l.reason, l.metadata,
               count(*) over () as total
        from public.audit_logs l
        left join public.user_accounts ua on ua.user_id = l.actor_user_id
        where true
          ${action ? tx`and l.action like ${action.replace(/[\\%_]/g, (c) => '\\' + c) + '%'}` : tx``}
          ${entityType ? tx`and l.entity_type = ${entityType}` : tx``}
          ${entityId ? tx`and l.entity_id = ${entityId}` : tx``}
          ${actor ? tx`and l.actor_user_id = ${actor}` : tx``}
          ${outcome && ['SUCCESS', 'DENIED', 'FAILED'].includes(outcome) ? tx`and l.outcome = ${outcome}` : tx``}
          ${from ? tx`and l.event_at >= (${from}::date)::timestamp at time zone 'Asia/Bangkok'` : tx``}
          ${to ? tx`and l.event_at < ((${to}::date + 1)::timestamp at time zone 'Asia/Bangkok')` : tx``}
        order by l.event_at desc, l.id
        limit ${pageSize} offset ${(page - 1) * pageSize}`;
    });
    ok(
      res,
      rows.map(({ total: _t, ...r }) => r),
      { pagination: { total: Number(rows[0]?.total ?? 0), page, pageSize } }
    );
  })
);
