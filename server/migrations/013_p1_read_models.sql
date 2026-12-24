-- Phase 1 · 013 — authorized read projections.
-- These return only what the caller may see. Base-table RLS still applies to every other
-- query; these exist for the cases RLS cannot express safely (column projections that
-- depend on per-member visibility, and aggregates).

-- What the caller is allowed to do (drives navigation; the server still checks everything).
create or replace function app.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'account', (
      select jsonb_build_object('status', ua.status, 'member_id', ua.member_id,
                                'is_bootstrap_operator', ua.is_bootstrap_operator, 'version', ua.version)
      from public.user_accounts ua where ua.user_id = auth.uid()),
    'active', app.is_active_account(),
    'grants', coalesce((
      select jsonb_agg(jsonb_build_object('role', e.role_code, 'scope_type', e.scope_type,
                                          'term_id', e.term_id, 'department_id', e.department_id) order by e.role_code)
      from app.effective_grants() e), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(distinct p.code)
      from app.effective_grants() e
      join public.roles r on r.code = e.role_code
      join public.role_permissions rp on rp.role_id = r.id
      join public.permissions p on p.id = rp.permission_id), '[]'::jsonb),
    'org_permissions', coalesce((
      select jsonb_agg(distinct p.code)
      from app.effective_grants() e
      join public.roles r on r.code = e.role_code
      join public.role_permissions rp on rp.role_id = r.id and rp.scope_rule = 'GRANT'
      join public.permissions p on p.id = rp.permission_id
      where e.scope_type = 'ORGANIZATION'), '[]'::jsonb)
  )
$$;

-- Profile completion over the defined profile fields. Private-by-choice fields still count
-- as filled (the member provided them); nothing is penalised for being hidden.
create or replace function app.profile_completion(p_member uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (
    (case when mp.photo_object_path is not null then 1 else 0 end) +
    (case when m.nickname is not null then 1 else 0 end) +
    (case when ma.faculty_id is not null then 1 else 0 end) +
    (case when ma.major_id is not null then 1 else 0 end) +
    (case when ma.year_of_study is not null or m.member_type <> 'STUDENT' then 1 else 0 end) +
    (case when mp.personal_motto is not null then 1 else 0 end) +
    (case when mp.personal_vision is not null then 1 else 0 end) +
    (case when mp.club_vision is not null then 1 else 0 end) +
    (case when mp.about_me is not null then 1 else 0 end) +
    (case when exists (select 1 from public.member_contacts c where c.member_id = m.id) then 1 else 0 end) +
    (case when exists (select 1 from public.member_skills s where s.member_id = m.id) then 1 else 0 end)
  ) * 100 / 11
  from public.members m
  left join public.member_profiles mp on mp.member_id = m.id
  left join public.member_academic ma on ma.member_id = m.id
  where m.id = p_member
$$;

-- Client-callable: completion only for members the caller may read.
create or replace function app.completion_for(p_member uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app.is_self(p_member) or app.member_in_scope('members.read', p_member)) then
    return null;
  end if;
  return jsonb_build_object('percent', app.profile_completion(p_member), 'missing', app.profile_missing(p_member));
end;
$$;

-- Which profile fields are still empty (for "what can I add" hints).
create or replace function app.profile_missing(p_member uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.k), '[]'::jsonb) from (
    select unnest(array[
      case when mp.photo_object_path is null then 'photo' end,
      case when m.nickname is null then 'nickname' end,
      case when ma.faculty_id is null then 'faculty' end,
      case when ma.major_id is null then 'major' end,
      case when ma.year_of_study is null and m.member_type = 'STUDENT' then 'year_of_study' end,
      case when mp.personal_motto is null then 'personal_motto' end,
      case when mp.personal_vision is null then 'personal_vision' end,
      case when mp.club_vision is null then 'club_vision' end,
      case when mp.about_me is null then 'about_me' end,
      case when not exists (select 1 from public.member_contacts c where c.member_id = m.id) then 'contacts' end,
      case when not exists (select 1 from public.member_skills s where s.member_id = m.id) then 'skills' end
    ]) k
    from public.members m
    left join public.member_profiles mp on mp.member_id = m.id
    left join public.member_academic ma on ma.member_id = m.id
    where m.id = p_member
  ) x where x.k is not null
$$;

-- The current (or given) term id.
create or replace function app.current_term_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.academic_terms where status = 'CURRENT'
$$;

-- Primary effective appointment of a member in a term at a date.
create or replace function app.primary_appointment(p_member uuid, p_term uuid, p_as_of date)
returns table (appointment_id uuid, position_code text, position_th text, position_en text, tier text,
               department_id uuid, department_code text, department_th text)
language sql stable security definer set search_path = '' as $$
  select a.id, p.code, p.name_th, p.name_en, p.tier, d.id, d.code, d.name_th
  from public.member_appointments a
  join public.positions p on p.id = a.position_id
  left join public.departments d on d.id = p.department_id
  where a.member_id = p_member and a.term_id = p_term and a.status in ('ACTIVE', 'CLOSED')
    and p_as_of >= a.starts_on and p_as_of < a.ends_on
  order by a.is_primary desc, p.sort_order
  limit 1
$$;

-- Directory-safe card for one member, as seen by the caller.
create or replace function app.directory_card(p_member uuid, p_full boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_term uuid := app.current_term_id();
  m public.members%rowtype;
  mp public.member_profiles%rowtype;
  v jsonb;
  v_pos record;
begin
  select * into m from public.members where id = p_member;
  select * into mp from public.member_profiles where member_id = p_member;
  select * into v_pos from app.primary_appointment(p_member, v_term, app.today());
  v := jsonb_build_object(
    'id', m.id, 'member_code', m.member_code,
    'first_name_th', m.first_name_th, 'last_name_th', m.last_name_th,
    'first_name_en', m.first_name_en, 'last_name_en', m.last_name_en,
    'nickname', m.nickname, 'honorific', m.honorific, 'member_type', m.member_type,
    'has_photo', mp.photo_object_path is not null and mp.photo_visibility = 'DIRECTORY',
    'position', case when v_pos.appointment_id is null then null else jsonb_build_object(
        'code', v_pos.position_code, 'name_th', v_pos.position_th, 'name_en', v_pos.position_en, 'tier', v_pos.tier,
        'department_code', v_pos.department_code, 'department_th', v_pos.department_th) end
  );
  if mp.academic_visibility = 'DIRECTORY' then
    v := v || coalesce((select jsonb_build_object('academic', jsonb_build_object(
        'faculty_th', f.name_th, 'faculty_en', f.name_en, 'major_th', mj.name_th, 'major_en', mj.name_en,
        'year_of_study', ma.year_of_study))
      from public.member_academic ma
      left join public.faculties f on f.id = ma.faculty_id
      left join public.majors mj on mj.id = ma.major_id
      where ma.member_id = p_member), '{}'::jsonb);
  end if;
  if mp.skills_visibility = 'DIRECTORY' then
    v := v || jsonb_build_object('skills', coalesce((
      select jsonb_agg(jsonb_build_object('skill_id', s.id, 'name_th', s.name_th, 'name_en', s.name_en,
                                          'category_code', c.code, 'proficiency', ms.proficiency,
                                          'verified', ms.verification_status = 'VERIFIED')
                       order by ms.proficiency desc, s.name_en)
      from public.member_skills ms join public.skills s on s.id = ms.skill_id
      join public.skill_categories c on c.id = s.category_id
      where ms.member_id = p_member), '[]'::jsonb));
  end if;
  v := v || jsonb_build_object('contacts', coalesce((
    select jsonb_agg(jsonb_build_object('kind', c.kind, 'value', c.value, 'visibility', c.visibility) order by c.kind)
    from public.member_contacts c
    where c.member_id = p_member
      and (c.visibility = 'DIRECTORY' or (c.visibility = 'DEPARTMENT' and app.shares_department(p_member)))), '[]'::jsonb));
  if p_full and mp.identity_visibility = 'DIRECTORY' then
    v := v || jsonb_build_object('identity', jsonb_build_object(
      'about_me', mp.about_me, 'personal_motto', mp.personal_motto, 'personal_vision', mp.personal_vision,
      'club_vision', mp.club_vision, 'interests', mp.interests));
  end if;
  return v;
end;
$$;

-- Internal directory search. Filters only ever match on fields the member made visible,
-- so filtering cannot be used to infer hidden values.
create or replace function app.directory_search(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_term uuid := app.current_term_id();
  v_q text := lower(app.jt(p, 'q'));
  v_dept text := app.jt(p, 'department_code');
  v_faculty uuid := app.jt(p, 'faculty_id')::uuid;
  v_major uuid := app.jt(p, 'major_id')::uuid;
  v_year smallint := app.jt(p, 'year_of_study')::smallint;
  v_skill uuid := app.jt(p, 'skill_id')::uuid;
  v_cat text := app.jt(p, 'category_code');
  v_min smallint := coalesce(app.jt(p, 'min_proficiency')::smallint, 1);
  v_group text := app.jt(p, 'group');
  v_page integer := greatest(coalesce(app.jt(p, 'page')::integer, 1), 1);
  v_size integer := least(greatest(coalesce(app.jt(p, 'page_size')::integer, 24), 1), 100);
  v_total integer;
  v_items jsonb;
begin
  perform app.require_account();
  if not app.has_perm('directory.read') then perform app.deny(); end if;

  with base as (
    select m.id, m.first_name_th, m.last_name_th
    from public.members m
    join public.member_profiles mp on mp.member_id = m.id
    left join public.member_academic ma on ma.member_id = m.id
    where m.status = 'ACTIVE'
      and (v_q is null or m.search_text like '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and (v_group is null
           or (v_group = 'ADVISOR' and m.member_type in ('FACULTY_ADVISOR', 'ALUMNI_ADVISOR'))
           or (v_group = 'CORE' and m.member_type not in ('FACULTY_ADVISOR', 'ALUMNI_ADVISOR')))
      and (v_dept is null or exists (
            select 1 from public.member_appointments a join public.positions po on po.id = a.position_id
            join public.departments d on d.id = po.department_id
            where a.member_id = m.id and a.term_id = v_term and a.status = 'ACTIVE' and d.code = v_dept
              and app.today() >= a.starts_on and app.today() < a.ends_on))
      and ((v_faculty is null and v_major is null and v_year is null) or (
            mp.academic_visibility = 'DIRECTORY'
            and (v_faculty is null or ma.faculty_id = v_faculty)
            and (v_major is null or ma.major_id = v_major)
            and (v_year is null or ma.year_of_study = v_year)))
      and ((v_skill is null and v_cat is null) or (
            mp.skills_visibility = 'DIRECTORY' and exists (
              select 1 from public.member_skills ms join public.skills s on s.id = ms.skill_id
              join public.skill_categories c on c.id = s.category_id
              where ms.member_id = m.id and ms.proficiency >= v_min
                and (v_skill is null or s.id = v_skill) and (v_cat is null or c.code = v_cat))))
  )
  select (select count(*) from base),
         coalesce((select jsonb_agg(app.directory_card(b.id) order by b.first_name_th, b.last_name_th, b.id)
                   from (select * from base order by first_name_th, last_name_th, id
                         offset (v_page - 1) * v_size limit v_size) b), '[]'::jsonb)
  into v_total, v_items;

  return jsonb_build_object('total', v_total, 'page', v_page, 'page_size', v_size, 'items', v_items);
end;
$$;

create or replace function app.directory_profile(p_member uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_account();
  if not app.has_perm('directory.read') then perform app.deny(); end if;
  if not app.member_is_listed(p_member) then perform app.not_found(); end if;
  return app.directory_card(p_member, true);
end;
$$;

-- Organization chart for a term at a date: real appointments only. Advisors are returned as
-- a separate advisory group, never as operational supervisors.
create or replace function app.org_chart(p_term uuid, p_as_of date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_term public.academic_terms%rowtype;
  v_as_of date;
  v_can_members boolean;
begin
  perform app.require_account();
  if not app.has_perm('organization.read') then perform app.deny(); end if;
  select * into v_term from public.academic_terms where id = coalesce(p_term, app.current_term_id());
  if not found then
    return jsonb_build_object('term', null, 'nodes', '[]'::jsonb, 'vacancies', '[]'::jsonb, 'departments', '[]'::jsonb);
  end if;
  v_as_of := coalesce(p_as_of, least(greatest(app.today(), v_term.starts_on), v_term.ends_on - 1));
  v_can_members := app.has_term_perm('members.read', v_term.id);

  return jsonb_build_object(
    'term', jsonb_build_object('id', v_term.id, 'code', v_term.code, 'name_th', v_term.name_th, 'status', v_term.status,
                               'starts_on', v_term.starts_on, 'ends_on', v_term.ends_on),
    'as_of', v_as_of,
    'departments', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'code', d.code, 'name_th', d.name_th, 'name_en', d.name_en)
                                              order by d.sort_order), '[]'::jsonb)
                    from public.departments d where d.is_active),
    'nodes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'appointment_id', a.id, 'member_id', a.member_id,
        'name', m.first_name_th || ' ' || m.last_name_th, 'nickname', m.nickname,
        'has_photo', mp.photo_object_path is not null and mp.photo_visibility = 'DIRECTORY',
        'position_code', p.code, 'position_th', p.name_th, 'position_en', p.name_en, 'tier', p.tier,
        'department_code', d.code, 'is_primary', a.is_primary, 'status', a.status,
        'reports_to', a.reports_to_appointment_id, 'starts_on', a.starts_on, 'ends_on', a.ends_on)
        order by p.sort_order, m.first_name_th), '[]'::jsonb)
      from public.member_appointments a
      join public.members m on m.id = a.member_id
      join public.member_profiles mp on mp.member_id = m.id
      join public.positions p on p.id = a.position_id
      left join public.departments d on d.id = p.department_id
      where a.term_id = v_term.id and a.status in ('ACTIVE', 'CLOSED', 'PLANNED')
        and v_as_of >= a.starts_on and v_as_of < a.ends_on),
    'vacancies', (
      select coalesce(jsonb_agg(jsonb_build_object('position_code', p.code, 'position_th', p.name_th, 'tier', p.tier,
                                                   'department_code', d.code, 'open_seats', p.max_concurrent_holders - coalesce(x.n, 0))
                                order by p.sort_order), '[]'::jsonb)
      from public.positions p
      left join public.departments d on d.id = p.department_id
      left join lateral (
        select count(*) n from public.member_appointments a
        where a.position_id = p.id and a.term_id = v_term.id and a.status in ('ACTIVE', 'PLANNED', 'CLOSED')
          and v_as_of >= a.starts_on and v_as_of < a.ends_on) x on true
      where p.is_active and p.max_concurrent_holders is not null and coalesce(x.n, 0) < p.max_concurrent_holders),
    'unassigned', case when v_can_members then (
      select coalesce(jsonb_agg(jsonb_build_object('member_id', m.id, 'name', m.first_name_th || ' ' || m.last_name_th,
                                                   'nickname', m.nickname) order by m.first_name_th), '[]'::jsonb)
      from public.members m
      where m.status = 'ACTIVE' and m.member_type not in ('FACULTY_ADVISOR', 'ALUMNI_ADVISOR')
        and not exists (select 1 from public.member_appointments a where a.member_id = m.id and a.term_id = v_term.id
                        and a.status <> 'CANCELLED' and v_as_of >= a.starts_on and v_as_of < a.ends_on)) else null end
  );
end;
$$;

-- Dashboard aggregates under the caller's best dashboard scope for the term.
create or replace function app.dashboard(p_term uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_term public.academic_terms%rowtype;
  v_as_of date;
  v_scope text;
  v_depts uuid[];
  v_result jsonb;
begin
  perform app.require_account();
  select * into v_term from public.academic_terms where id = coalesce(p_term, app.current_term_id());
  if not found then
    if not app.has_perm('dashboard.read') then perform app.deny(); end if;
    return jsonb_build_object('term', null, 'scope', null);
  end if;
  v_as_of := least(greatest(app.today(), v_term.starts_on), v_term.ends_on - 1);

  if app.has_term_perm('dashboard.read', v_term.id) then
    v_scope := case when app.has_org_perm('dashboard.read') then 'ORGANIZATION' else 'TERM' end;
  elsif exists (select 1 from app.perm_scopes('dashboard.read') s where s.scope_rule = 'GRANT' and s.scope_type = 'DEPARTMENT' and s.term_id = v_term.id) then
    v_scope := 'DEPARTMENT';
    select array_agg(s.department_id) into v_depts from app.perm_scopes('dashboard.read') s
    where s.scope_rule = 'GRANT' and s.scope_type = 'DEPARTMENT' and s.term_id = v_term.id;
  elsif exists (select 1 from app.perm_scopes('dashboard.read') s where s.scope_rule = 'AGGREGATE' and (s.term_id is null or s.term_id = v_term.id)) then
    v_scope := 'AGGREGATE';
  else
    perform app.deny();
  end if;

  with seats as (
    select a.member_id, a.is_primary, p.id position_id, p.tier, p.department_id
    from public.member_appointments a join public.positions p on p.id = a.position_id
    where a.term_id = v_term.id and a.status in ('ACTIVE', 'CLOSED')
      and v_as_of >= a.starts_on and v_as_of < a.ends_on
      and (v_scope <> 'DEPARTMENT' or p.department_id = any (v_depts))
  ),
  core as (select distinct member_id from seats where tier <> 'ADVISOR'),
  advisors as (select distinct member_id from seats where tier = 'ADVISOR')
  select jsonb_build_object(
    'term', jsonb_build_object('id', v_term.id, 'code', v_term.code, 'name_th', v_term.name_th, 'status', v_term.status),
    'as_of', v_as_of,
    'scope', v_scope,
    'is_historical', v_term.status = 'CLOSED',
    'core_team_active', (select count(*) from core),
    'advisors_active', case when v_scope = 'DEPARTMENT' then null else (select count(*) from advisors) end,
    'departments_active', (select count(distinct department_id) from seats where department_id is not null),
    'departments_total', (select count(*) from public.departments where is_active),
    'positions_filled', (select count(distinct position_id) from seats),
    'position_types_total', (select count(*) from public.positions where is_active),
    'by_department', (
      select coalesce(jsonb_agg(jsonb_build_object('code', d.code, 'name_th', d.name_th,
                                                   'members', (select count(distinct s.member_id) from seats s where s.department_id = d.id),
                                                   'primary_members', (select count(distinct s.member_id) from seats s where s.department_id = d.id and s.is_primary))
                                order by d.sort_order), '[]'::jsonb)
      from public.departments d where d.is_active and (v_scope <> 'DEPARTMENT' or d.id = any (v_depts))),
    'by_faculty', (
      select coalesce(jsonb_agg(x order by (x ->> 'members')::integer desc), '[]'::jsonb) from (
        select jsonb_build_object('faculty_th', coalesce(f.name_th, 'ไม่ระบุ'), 'members', count(*)) x
        from core c left join public.member_academic ma on ma.member_id = c.member_id
        left join public.faculties f on f.id = ma.faculty_id
        group by f.name_th) t),
    'by_year', (
      select coalesce(jsonb_agg(x order by x ->> 'year'), '[]'::jsonb) from (
        select jsonb_build_object('year', coalesce(ma.year_of_study::text, 'ไม่ระบุ'), 'members', count(*)) x
        from core c left join public.member_academic ma on ma.member_id = c.member_id
        group by ma.year_of_study) t),
    'top_skills', (
      select coalesce(jsonb_agg(x order by (x ->> 'members')::integer desc, x ->> 'name_en'), '[]'::jsonb) from (
        select jsonb_build_object('name_th', s.name_th, 'name_en', s.name_en, 'members', count(distinct ms.member_id)) x
        from public.member_skills ms
        join public.skills s on s.id = ms.skill_id
        join public.member_profiles mp on mp.member_id = ms.member_id
        where ms.member_id in (select member_id from core union select member_id from advisors)
          and (v_scope <> 'AGGREGATE' or mp.skills_visibility = 'DIRECTORY')
        group by s.id, s.name_th, s.name_en
        order by count(distinct ms.member_id) desc, s.name_en limit 10) t),
    'vacancies', (
      select coalesce(jsonb_agg(jsonb_build_object('position_th', p.name_th, 'position_code', p.code) order by p.sort_order), '[]'::jsonb)
      from public.positions p
      where p.is_active and p.max_concurrent_holders is not null
        and (v_scope <> 'DEPARTMENT' or p.department_id = any (v_depts))
        and (select count(*) from public.member_appointments a where a.position_id = p.id and a.term_id = v_term.id
             and a.status in ('ACTIVE', 'CLOSED') and v_as_of >= a.starts_on and v_as_of < a.ends_on) < p.max_concurrent_holders),
    'profile_completion', case when v_scope = 'AGGREGATE' then null else (
      select jsonb_build_object('average', coalesce(round(avg(app.profile_completion(member_id))), 0),
                                'complete', count(*) filter (where app.profile_completion(member_id) = 100),
                                'members', count(*))
      from (select member_id from core union select member_id from advisors) t) end,
    'recent_activity', case when app.has_org_perm('audit.read') then (
      select coalesce(jsonb_agg(jsonb_build_object('event_at', l.event_at, 'action', l.action, 'entity_type', l.entity_type,
                                                   'outcome', l.outcome) order by l.event_at desc), '[]'::jsonb)
      from (select * from public.audit_logs order by event_at desc limit 8) l) else null end
  ) into v_result;
  return v_result;
end;
$$;
