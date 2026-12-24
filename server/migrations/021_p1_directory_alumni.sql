-- Phase 1 · 021 — directory lists alumni (owner request after Phase 1). Additive: function bodies only.
--
-- The internal directory now shows members with status ALUMNI next to ACTIVE members, with a new
-- group = 'ALUMNI' filter. Everything else is unchanged: alumni accounts still have no
-- directory.read, and each field still follows the member's own visibility settings (academic,
-- skills, identity, photo, contacts). INACTIVE, RESIGNED and ARCHIVED members stay unlisted.
--
-- app.member_is_listed() also gates directory photos (016) and DIRECTORY-visible contacts (010),
-- so an alumnus's photo and DIRECTORY contacts become visible to directory readers, exactly as
-- for active members. The card gains status so the client can draw the alumni badge.

create or replace function app.member_is_listed(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = p_member and status in ('ACTIVE', 'ALUMNI'))
$$;

-- Directory-safe card for one member, as seen by the caller (adds status).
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
    'nickname', m.nickname, 'honorific', m.honorific, 'member_type', m.member_type, 'status', m.status,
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

-- Internal directory search: ACTIVE and ALUMNI members; groups CORE / ADVISOR / ALUMNI.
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
    where (m.status = 'ACTIVE' or m.status = 'ALUMNI')
      and (v_q is null or m.search_text like '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and (v_group is null
           or (v_group = 'ADVISOR' and m.status = 'ACTIVE' and m.member_type in ('FACULTY_ADVISOR', 'ALUMNI_ADVISOR'))
           or (v_group = 'CORE' and m.status = 'ACTIVE' and m.member_type not in ('FACULTY_ADVISOR', 'ALUMNI_ADVISOR', 'ALUMNI'))
           or (v_group = 'ALUMNI' and (m.status = 'ALUMNI' or m.member_type = 'ALUMNI')))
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
