import { Router } from 'express';
import { MEMBER_STATUSES, MEMBER_TYPES } from '../../../src/shared/p1';
import { ApiError, h, ok, rateLimit, withActor, type Tx, jb } from '../core';
import { Input, q, qInt, qUuid, uuidParam } from '../input';
import { parseContacts, parseMember } from '../member-input';

export const members = Router();

const SORTS = {
  name: 'm.first_name_th asc, m.last_name_th asc, m.id asc',
  code: 'm.member_code asc',
  newest: 'm.created_at desc, m.id desc',
  year: 'ma.year_of_study asc nulls last, m.first_name_th asc, m.id asc',
} as const;

export interface MemberFilters {
  q: string | null;
  status: string | null;
  type: string | null;
  department: string | null;
  position: string | null;
  facultyId: string | null;
  majorId: string | null;
  year: number | null;
  skillId: string | null;
  termId: string | null;
}

export function readFilters(query: Record<string, unknown>): MemberFilters {
  const status = q(query, 'status', 20);
  const type = q(query, 'type', 20);
  const year = qInt(query, 'year', 1, 10, 0);
  return {
    q: q(query, 'q', 100)?.toLowerCase() ?? null,
    status: status && (MEMBER_STATUSES as readonly string[]).includes(status) ? status : null,
    type: type && (MEMBER_TYPES as readonly string[]).includes(type) ? type : null,
    department: q(query, 'department', 10),
    position: q(query, 'position', 30),
    facultyId: qUuid(query, 'facultyId'),
    majorId: qUuid(query, 'majorId'),
    year: year || null,
    skillId: qUuid(query, 'skillId'),
    termId: qUuid(query, 'termId'),
  };
}

function like(s: string): string {
  return `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Shared by list and export: rows the caller may read (RLS), with optional filters. */
export function memberRows(tx: Tx, f: MemberFilters) {
  const term = tx`coalesce(${f.termId}::uuid, app.current_term_id())`;
  return tx`
    from public.members m
    left join public.member_profiles mp on mp.member_id = m.id
    left join public.member_academic ma on ma.member_id = m.id
    left join public.faculties fa on fa.id = ma.faculty_id
    left join public.majors mj on mj.id = ma.major_id
    left join lateral (
      select a.id as appointment_id, a.status as appointment_status, a.is_primary, p.code as position_code,
             p.name_th as position_th, p.tier, d.code as department_code, d.name_th as department_th
      from public.member_appointments a
      join public.positions p on p.id = a.position_id
      left join public.departments d on d.id = p.department_id
      where a.member_id = m.id and a.term_id = ${term} and a.status <> 'CANCELLED'
      order by (a.status = 'ACTIVE') desc, a.is_primary desc, a.starts_on desc
      limit 1
    ) pa on true
    where true
      ${f.q ? tx`and m.search_text like ${like(f.q)}` : tx``}
      ${f.status ? tx`and m.status = ${f.status}` : tx``}
      ${f.type ? tx`and m.member_type = ${f.type}` : tx``}
      ${f.facultyId ? tx`and ma.faculty_id = ${f.facultyId}` : tx``}
      ${f.majorId ? tx`and ma.major_id = ${f.majorId}` : tx``}
      ${f.year ? tx`and ma.year_of_study = ${f.year}` : tx``}
      ${f.skillId ? tx`and exists (select 1 from public.member_skills s where s.member_id = m.id and s.skill_id = ${f.skillId})` : tx``}
      ${f.department ? tx`and exists (select 1 from public.member_appointments a2 join public.positions p2 on p2.id = a2.position_id
                                      join public.departments d2 on d2.id = p2.department_id
                                      where a2.member_id = m.id and a2.term_id = ${term} and a2.status <> 'CANCELLED' and d2.code = ${f.department})` : tx``}
      ${f.position ? tx`and exists (select 1 from public.member_appointments a3 join public.positions p3 on p3.id = a3.position_id
                                    where a3.member_id = m.id and a3.term_id = ${term} and a3.status <> 'CANCELLED' and p3.code = ${f.position})` : tx``}
  `;
}

members.get(
  '/members',
  rateLimit('search', 240, 60_000),
  h(async (req, res) => {
    const f = readFilters(req.query as Record<string, unknown>);
    const page = qInt(req.query as Record<string, unknown>, 'page', 1, 100000, 1);
    const pageSize = qInt(req.query as Record<string, unknown>, 'pageSize', 1, 100, 20);
    const sortKey = (q(req.query as Record<string, unknown>, 'sort', 10) ?? 'name') as keyof typeof SORTS;
    const order = SORTS[sortKey] ?? SORTS.name;
    const data = await withActor(req, async (tx) => {
      const [{ hasPerm }] = await tx`select app.has_perm('members.read')`;
      if (!hasPerm) throw new ApiError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดูทะเบียนสมาชิก');
      // Page first, then compute profile completion for the page rows only: with the window
      // count in the same SELECT, completion_for() would run for every matching member (QA-08).
      const rows = await tx`
        select p.*, (app.completion_for(p.id) ->> 'percent')::int as completion
        from (
          select m.id, m.member_code, m.first_name_th, m.last_name_th, m.first_name_en, m.last_name_en, m.nickname,
                 m.honorific, m.member_type, m.status, m.version,
                 (mp.photo_object_path is not null) as has_photo,
                 fa.name_th as faculty_th, mj.name_th as major_th, ma.year_of_study,
                 pa.position_code, pa.position_th, pa.tier, pa.department_code, pa.department_th, pa.appointment_status,
                 count(*) over () as total,
                 row_number() over (order by ${tx.unsafe(order)}) as ord
          ${memberRows(tx, f)}
          order by ${tx.unsafe(order)}
          limit ${pageSize} offset ${(page - 1) * pageSize}
        ) p
        order by p.ord`;
      return { items: rows.map(({ total: _t, ord: _o, ...r }) => r), total: Number(rows[0]?.total ?? 0), page, pageSize };
    });
    ok(res, data.items, { pagination: { total: data.total, page: data.page, pageSize: data.pageSize } });
  })
);

members.post(
  '/members',
  h(async (req, res) => {
    const payload = parseMember(req.body, 'create');
    const input = Input.from(req.body);
    // Optional "Assignment" section, created in the same transaction.
    let appointment: Record<string, unknown> | null = null;
    if (input.has('appointment') && input.raw('appointment')) {
      const a = Input.from(input.raw('appointment'));
      a.uuid('termId', { required: true });
      a.uuid('positionId', { required: true });
      a.date('startsOn', { required: true });
      a.date('endsOn', { required: true });
      a.bool('isPrimary');
      a.bool('activate');
      appointment = a.done();
    }
    const id = await withActor(req, async (tx) => {
      const [{ createMember }] = await tx`select app.create_member(${jb(payload)}::jsonb)`;
      if (appointment) {
        await tx`select app.create_appointment(${jb({ ...appointment, member_id: createMember })}::jsonb)`;
      }
      return createMember as string;
    });
    res.status(201);
    ok(res, { id });
  })
);

/** Everything about one member that the caller may see. RLS decides each section. */
export async function loadMemberDetail(tx: Tx, id: string, opts: { self?: boolean } = {}) {
  const [member] = await tx`
    select m.id, m.member_code, m.first_name_th, m.last_name_th, m.first_name_en, m.last_name_en, m.nickname, m.honorific,
           m.member_type, m.status, m.joined_on, m.archived_at, m.version, m.created_at, m.updated_at
    from public.members m where m.id = ${id}`;
  if (!member) return null;
  const [profile] = await tx`
    select (photo_object_path is not null) as has_photo, about_me, personal_motto, personal_vision, club_vision, interests,
           experience, achievements, development_goals, working_preferences, identity_visibility, photo_visibility,
           skills_visibility, academic_visibility, version
    from public.member_profiles where member_id = ${id}`;
  const [academic] = await tx`
    select ma.faculty_id, ma.major_id, ma.degree_level, ma.year_of_study, ma.admission_year,
           f.name_th as faculty_th, f.name_en as faculty_en, mj.name_th as major_th, mj.name_en as major_en
    from public.member_academic ma
    left join public.faculties f on f.id = ma.faculty_id
    left join public.majors mj on mj.id = ma.major_id
    where ma.member_id = ${id}`;
  const [priv] = await tx`select student_id, internal_note from public.member_private where member_id = ${id}`;
  const contacts = await tx`
    select id, kind, value, visibility, is_primary, version from public.member_contacts where member_id = ${id} order by kind`;
  const skills = await tx`
    select ms.skill_id, s.code, s.name_th, s.name_en, c.code as category_code, c.name_th as category_th,
           ms.proficiency, ms.years_experience, ms.evidence_url, ms.note, ms.verification_status, ms.verified_at, ms.updated_at
    from public.member_skills ms join public.skills s on s.id = ms.skill_id
    join public.skill_categories c on c.id = s.category_id
    where ms.member_id = ${id} order by ms.proficiency desc, s.name_en`;
  const appointments = await tx`
    select a.id, a.term_id, t.code as term_code, t.name_th as term_th, t.status as term_status,
           p.code as position_code, p.name_th as position_th, p.name_en as position_en, p.tier,
           d.code as department_code, d.name_th as department_th,
           a.starts_on, a.ends_on, a.status, a.is_primary, a.reports_to_appointment_id, a.ended_reason, a.version
    from public.member_appointments a
    join public.academic_terms t on t.id = a.term_id
    join public.positions p on p.id = a.position_id
    left join public.departments d on d.id = p.department_id
    where a.member_id = ${id}
    order by t.starts_on desc, a.is_primary desc, a.starts_on desc`;
  const [account] = await tx`select status, email_normalized, verified_at, last_seen_at from public.user_accounts where member_id = ${id}`;
  const [{ completionFor }] = await tx`select app.completion_for(${id})`;
  const [{ myMemberId }] = await tx`select app.my_member_id()`;
  const [perm] = await tx`
    select app.member_in_scope('members.update', ${id}) as can_update,
           app.member_in_scope('members.archive', ${id}) as can_archive,
           app.member_in_scope('skills.verify', ${id}) as can_verify,
           app.member_in_scope('members.private.read', ${id}) as can_private,
           app.has_org_perm('audit.read') as can_audit`;

  const isSelf = myMemberId === id;
  if (priv && !isSelf && !opts.self) {
    await tx`select app.log_access('member.private.view', 'member', ${id}, '{}'::jsonb)`;
  }
  return {
    member,
    profile: profile ?? null,
    academic: academic ?? null,
    private: priv ?? null,
    contacts,
    skills,
    appointments,
    account: account ?? null,
    completion: completionFor,
    isSelf,
    can: {
      update: perm.canUpdate || false,
      archive: perm.canArchive || false,
      verifySkills: (perm.canVerify && !isSelf) || false,
      editPrivate: perm.canPrivate || false,
      audit: perm.canAudit || false,
    },
  };
}

members.get(
  '/members/:id',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const data = await withActor(req, (tx) => loadMemberDetail(tx, id));
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบสมาชิก หรือคุณไม่มีสิทธิ์ดูข้อมูลนี้');
    ok(res, data);
  })
);

members.patch(
  '/members/:id',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const version = input.version();
    input.done();
    const { version: _v, ...rest } = req.body as Record<string, unknown>;
    const payload = parseMember(rest, 'update');
    const result = await withActor(req, async (tx) => {
      const [{ updateMember }] = await tx`select app.update_member(${id}, ${version}, ${jb(payload)}::jsonb)`;
      return { version: updateMember };
    });
    ok(res, result);
  })
);

members.put(
  '/members/:id/contacts',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const contacts = parseContacts(input.raw('contacts'), (k, m) => input.fail(k, m));
    input.done();
    await withActor(req, (tx) => tx`select app.set_member_contacts(${id}, ${jb(contacts)}::jsonb)`);
    ok(res, { saved: contacts.length });
  })
);

members.post(
  '/members/:id/status',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const version = input.version();
    input.oneOf('status', MEMBER_STATUSES, { required: true });
    input.text('reason', { max: 500, required: true });
    input.date('effectiveOn');
    const b = input.done() as { status: string; reason: string; effective_on?: string };
    const result = await withActor(req, async (tx) => {
      const [{ changeMemberStatus }] = await tx`
        select app.change_member_status(${id}, ${version}, ${b.status}, ${b.reason}, ${b.effective_on ?? null}::date)`;
      return { version: changeMemberStatus };
    });
    ok(res, result);
  })
);

members.post(
  '/members/:id/skills/:skillId/verify',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const skillId = uuidParam(req.params.skillId);
    const input = Input.from(req.body);
    input.text('expectedUpdatedAt', { max: 40, required: true });
    input.bool('verified');
    const b = input.done() as { expected_updated_at: string; verified?: boolean };
    const result = await withActor(req, async (tx) => {
      const [{ verifyMemberSkill }] = await tx`
        select app.verify_member_skill(${id}, ${skillId}, ${b.expected_updated_at}::timestamptz, ${b.verified !== false})`;
      return { updatedAt: verifyMemberSkill };
    });
    ok(res, result);
  })
);

members.get(
  '/members/:id/audit',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const rows = await withActor(req, async (tx) => {
      const [{ hasOrgPerm }] = await tx`select app.has_org_perm('audit.read')`;
      if (!hasOrgPerm) throw new ApiError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดูบันทึกการตรวจสอบ');
      return tx`
        select l.id, l.event_at, l.action, l.entity_type, l.outcome, l.reason, l.metadata, l.request_id,
               ua.email_normalized as actor_email
        from public.audit_logs l left join public.user_accounts ua on ua.user_id = l.actor_user_id
        where l.entity_id = ${id} or l.metadata ->> 'member_id' = ${id}::text
        order by l.event_at desc limit 100`;
    });
    ok(res, rows);
  })
);
