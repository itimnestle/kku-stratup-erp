-- Phase 1 · 011 — member transactions (SECURITY DEFINER, audited, version-checked).
-- Inputs arrive as jsonb already normalised by the server; every rule is re-checked here
-- by constraints and explicit guards, so a direct call cannot bypass them.

-- Trimmed text or null.
create or replace function app.jt(p jsonb, k text) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(p ->> k), '')
$$;

-- Keys present in an object, for redacted audit metadata (names only, never values).
create or replace function app.jkeys(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
  from jsonb_object_keys(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) k
$$;

create or replace function app.stale() returns void
language plpgsql volatile set search_path = '' as $$
begin
  raise exception 'ข้อมูลถูกแก้ไขโดยผู้อื่นระหว่างนี้ กรุณาโหลดใหม่แล้วลองอีกครั้ง' using errcode = 'KK409';
end;
$$;

create or replace function app.not_found() returns void
language plpgsql volatile set search_path = '' as $$
begin
  raise exception 'ไม่พบรายการ' using errcode = 'KK404';
end;
$$;

-- Profile / academic / private / contacts / skills writers shared by create and update.
create or replace function app.write_profile(p_member uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then return; end if;
  update public.member_profiles set
    about_me = case when p ? 'about_me' then app.jt(p, 'about_me') else about_me end,
    personal_motto = case when p ? 'personal_motto' then app.jt(p, 'personal_motto') else personal_motto end,
    personal_vision = case when p ? 'personal_vision' then app.jt(p, 'personal_vision') else personal_vision end,
    club_vision = case when p ? 'club_vision' then app.jt(p, 'club_vision') else club_vision end,
    interests = case when p ? 'interests' then app.jt(p, 'interests') else interests end,
    experience = case when p ? 'experience' then app.jt(p, 'experience') else experience end,
    achievements = case when p ? 'achievements' then app.jt(p, 'achievements') else achievements end,
    development_goals = case when p ? 'development_goals' then app.jt(p, 'development_goals') else development_goals end,
    working_preferences = case when p ? 'working_preferences' then app.jt(p, 'working_preferences') else working_preferences end,
    identity_visibility = case when p ? 'identity_visibility' then app.jt(p, 'identity_visibility') else identity_visibility end,
    photo_visibility = case when p ? 'photo_visibility' then app.jt(p, 'photo_visibility') else photo_visibility end,
    skills_visibility = case when p ? 'skills_visibility' then app.jt(p, 'skills_visibility') else skills_visibility end,
    academic_visibility = case when p ? 'academic_visibility' then app.jt(p, 'academic_visibility') else academic_visibility end
  where member_id = p_member;
end;
$$;

create or replace function app.write_academic(p_member uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then return; end if;
  insert into public.member_academic (member_id) values (p_member) on conflict (member_id) do nothing;
  update public.member_academic set
    faculty_id = case when p ? 'faculty_id' then app.jt(p, 'faculty_id')::uuid else faculty_id end,
    major_id = case when p ? 'major_id' then app.jt(p, 'major_id')::uuid else major_id end,
    degree_level = case when p ? 'degree_level' then app.jt(p, 'degree_level') else degree_level end,
    year_of_study = case when p ? 'year_of_study' then app.jt(p, 'year_of_study')::smallint else year_of_study end,
    admission_year = case when p ? 'admission_year' then app.jt(p, 'admission_year')::smallint else admission_year end
  where member_id = p_member;
  -- New academic data must reference active master rows; history may keep inactive ones.
  if (p ? 'faculty_id' and exists (select 1 from public.faculties f where f.id = app.jt(p, 'faculty_id')::uuid and not f.is_active))
     or (p ? 'major_id' and exists (select 1 from public.majors m where m.id = app.jt(p, 'major_id')::uuid and not m.is_active)) then
    raise exception 'คณะหรือสาขานี้ถูกปิดใช้งานแล้ว' using errcode = 'KK422';
  end if;
end;
$$;

create or replace function app.write_private(p_member uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then return; end if;
  insert into public.member_private (member_id) values (p_member) on conflict (member_id) do nothing;
  update public.member_private set
    student_id = case when p ? 'student_id' then app.jt(p, 'student_id') else student_id end,
    internal_note = case when p ? 'internal_note' then app.jt(p, 'internal_note') else internal_note end,
    updated_by = auth.uid()
  where member_id = p_member;
end;
$$;

create or replace function app.write_contacts(p_member uuid, p_contacts jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c jsonb;
  v_kinds text[] := '{}';
begin
  if p_contacts is null or jsonb_typeof(p_contacts) <> 'array' then
    raise exception 'contacts ต้องเป็นรายการ' using errcode = 'KK400';
  end if;
  if jsonb_array_length(p_contacts) > 10 then
    raise exception 'ช่องทางติดต่อมากเกินไป' using errcode = 'KK400';
  end if;
  for c in select * from jsonb_array_elements(p_contacts) loop
    v_kinds := v_kinds || app.jt(c, 'kind');
  end loop;
  delete from public.member_contacts where member_id = p_member and not (kind = any (v_kinds));
  -- Clear primaries first so the partial unique index never sees two at once.
  update public.member_contacts set is_primary = false where member_id = p_member and is_primary;
  for c in select * from jsonb_array_elements(p_contacts) loop
    insert into public.member_contacts (member_id, kind, value, visibility, is_primary)
    values (p_member, app.jt(c, 'kind'), app.jt(c, 'value'),
            coalesce(app.jt(c, 'visibility'), 'PRIVATE'), coalesce((c ->> 'is_primary')::boolean, false))
    on conflict (member_id, kind) do update
      set value = excluded.value, visibility = excluded.visibility, is_primary = excluded.is_primary
      where (public.member_contacts.value, public.member_contacts.visibility, public.member_contacts.is_primary)
            is distinct from (excluded.value, excluded.visibility, excluded.is_primary);
  end loop;
  return to_jsonb(v_kinds);
end;
$$;

create or replace function app.write_skill(p_member uuid, s jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_skill uuid := app.jt(s, 'skill_id')::uuid;
begin
  if not exists (select 1 from public.skills where id = v_skill and is_active) then
    raise exception 'ไม่พบทักษะนี้ในรายการที่เปิดใช้งาน' using errcode = 'KK422';
  end if;
  insert into public.member_skills (member_id, skill_id, proficiency, evidence_url, years_experience, note)
  values (p_member, v_skill, (s ->> 'proficiency')::smallint, app.jt(s, 'evidence_url'),
          app.jt(s, 'years_experience')::numeric, app.jt(s, 'note'))
  on conflict (member_id, skill_id) do update
    set proficiency = excluded.proficiency, evidence_url = excluded.evidence_url,
        years_experience = excluded.years_experience, note = excluded.note;
end;
$$;

-- ── create_member ──
create or replace function app.create_member(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := app.require_account();
  v_id uuid;
  s jsonb;
  v_status text := coalesce(app.jt(p, 'status'), 'ACTIVE');
begin
  if not app.has_org_perm('members.create') then perform app.deny(); end if;
  if v_status not in ('ACTIVE', 'INACTIVE', 'ALUMNI') then
    raise exception 'สถานะเริ่มต้นต้องเป็น ACTIVE, INACTIVE หรือ ALUMNI' using errcode = 'KK422';
  end if;
  if p ? 'private' and not app.has_org_perm('members.private.read') then perform app.deny(); end if;

  insert into public.members (first_name_th, last_name_th, first_name_en, last_name_en, nickname, honorific,
                              member_type, status, joined_on, created_by)
  values (app.jt(p, 'first_name_th'), app.jt(p, 'last_name_th'), app.jt(p, 'first_name_en'), app.jt(p, 'last_name_en'),
          app.jt(p, 'nickname'), app.jt(p, 'honorific'), app.jt(p, 'member_type'), v_status,
          app.jt(p, 'joined_on')::date, v_actor)
  returning id into v_id;

  insert into public.member_profiles (member_id) values (v_id);
  perform app.write_profile(v_id, p -> 'profile');
  perform app.write_academic(v_id, p -> 'academic');
  perform app.write_private(v_id, p -> 'private');
  if p ? 'contacts' then perform app.write_contacts(v_id, p -> 'contacts'); end if;
  if jsonb_typeof(p -> 'skills') = 'array' then
    for s in select * from jsonb_array_elements(p -> 'skills') loop
      perform app.write_skill(v_id, s);
    end loop;
  end if;

  perform app.audit('member.create', 'member', v_id, 'SUCCESS', null,
    jsonb_build_object('sections', app.jkeys(p)));
  return v_id;
end;
$$;

-- ── update_member (admin) ──
create or replace function app.update_member(p_member uuid, p_version bigint, p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.members%rowtype;
  v_version bigint;
begin
  perform app.require_account();
  select * into v_row from public.members where id = p_member for update;
  if not found then perform app.not_found(); end if;
  if not app.member_in_scope('members.update', p_member) then perform app.deny(); end if;
  if p ? 'private' and not app.member_in_scope('members.private.read', p_member) then perform app.deny(); end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  if p ? 'status' or p ? 'member_code' then
    raise exception 'เปลี่ยนสถานะผ่านขั้นตอนเปลี่ยนสถานะเท่านั้น และ member_code แก้ไขไม่ได้' using errcode = 'KK422';
  end if;

  update public.members set
    first_name_th = case when p ? 'first_name_th' then app.jt(p, 'first_name_th') else first_name_th end,
    last_name_th = case when p ? 'last_name_th' then app.jt(p, 'last_name_th') else last_name_th end,
    first_name_en = case when p ? 'first_name_en' then app.jt(p, 'first_name_en') else first_name_en end,
    last_name_en = case when p ? 'last_name_en' then app.jt(p, 'last_name_en') else last_name_en end,
    nickname = case when p ? 'nickname' then app.jt(p, 'nickname') else nickname end,
    honorific = case when p ? 'honorific' then app.jt(p, 'honorific') else honorific end,
    member_type = case when p ? 'member_type' then app.jt(p, 'member_type') else member_type end,
    joined_on = case when p ? 'joined_on' then app.jt(p, 'joined_on')::date else joined_on end
  where id = p_member
  returning version into v_version;

  perform app.write_profile(p_member, p -> 'profile');
  perform app.write_academic(p_member, p -> 'academic');
  perform app.write_private(p_member, p -> 'private');
  if p ? 'contacts' then perform app.write_contacts(p_member, p -> 'contacts'); end if;

  perform app.audit('member.update', 'member', p_member, 'SUCCESS', null,
    jsonb_build_object('fields', app.jkeys(p - 'profile' - 'academic' - 'private' - 'contacts'),
                       'profile', app.jkeys(p -> 'profile'), 'academic', app.jkeys(p -> 'academic'),
                       'private', app.jkeys(p -> 'private'), 'contacts', p ? 'contacts'));
  return v_version;
end;
$$;

-- ── update_own_profile ──
create or replace function app.update_own_profile(p_version bigint, p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_row public.members%rowtype;
  v_version bigint;
  v_allowed text[] := array['nickname', 'profile'];
  v_profile_allowed text[] := array['about_me', 'personal_motto', 'personal_vision', 'club_vision', 'interests',
    'experience', 'achievements', 'development_goals', 'working_preferences',
    'identity_visibility', 'photo_visibility', 'skills_visibility', 'academic_visibility'];
  k text;
begin
  perform app.require_account();
  v_member := app.my_member_id();
  if v_member is null or not app.has_perm('profile.self.update') then perform app.deny(); end if;
  for k in select jsonb_object_keys(p) loop
    if not (k = any (v_allowed)) then
      raise exception 'แก้ไขช่อง % เองไม่ได้ (ติดต่อผู้ดูแลทะเบียน)', k using errcode = '42501';
    end if;
  end loop;
  if jsonb_typeof(p -> 'profile') = 'object' then
    for k in select jsonb_object_keys(p -> 'profile') loop
      if not (k = any (v_profile_allowed)) then
        raise exception 'แก้ไขช่อง % เองไม่ได้', k using errcode = '42501';
      end if;
    end loop;
  end if;

  select * into v_row from public.members where id = v_member for update;
  if v_row.version <> p_version then perform app.stale(); end if;
  update public.members set
    nickname = case when p ? 'nickname' then app.jt(p, 'nickname') else nickname end
  where id = v_member
  returning version into v_version;
  perform app.write_profile(v_member, p -> 'profile');

  perform app.audit('profile.self.update', 'member', v_member, 'SUCCESS', null,
    jsonb_build_object('fields', app.jkeys(p - 'profile'), 'profile', app.jkeys(p -> 'profile')));
  return v_version;
end;
$$;

-- Self (profile.self.update) or an admin with members.update in scope.
create or replace function app.can_edit_member(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_member = app.my_member_id() and app.has_perm('profile.self.update'))
      or app.member_in_scope('members.update', p_member)
$$;

create or replace function app.set_member_contacts(p_member uuid, p_contacts jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_kinds jsonb;
begin
  perform app.require_account();
  if not exists (select 1 from public.members where id = p_member) then perform app.not_found(); end if;
  if not app.can_edit_member(p_member) then perform app.deny(); end if;
  perform 1 from public.members where id = p_member for update;
  v_kinds := app.write_contacts(p_member, p_contacts);
  perform app.audit('member.contacts.update', 'member', p_member, 'SUCCESS', null, jsonb_build_object('kinds', v_kinds));
end;
$$;

create or replace function app.set_member_skill(p_member uuid, p_skill jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_account();
  if not exists (select 1 from public.members where id = p_member) then perform app.not_found(); end if;
  if not app.can_edit_member(p_member) then perform app.deny(); end if;
  perform app.write_skill(p_member, p_skill);
  perform app.audit('member.skill.update', 'member', p_member, 'SUCCESS', null,
    jsonb_build_object('skill_id', app.jt(p_skill, 'skill_id')));
end;
$$;

create or replace function app.remove_member_skill(p_member uuid, p_skill uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_account();
  if not app.can_edit_member(p_member) then perform app.deny(); end if;
  delete from public.member_skills where member_id = p_member and skill_id = p_skill;
  if not found then perform app.not_found(); end if;
  perform app.audit('member.skill.remove', 'member', p_member, 'SUCCESS', null, jsonb_build_object('skill_id', p_skill));
end;
$$;

-- Verification: skills.verify in the member's scope; never your own skills.
create or replace function app.verify_member_skill(p_member uuid, p_skill uuid, p_expected_updated_at timestamptz, p_verified boolean)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.member_skills%rowtype;
  v_at timestamptz;
begin
  perform app.require_account();
  select * into v_row from public.member_skills where member_id = p_member and skill_id = p_skill for update;
  if not found then perform app.not_found(); end if;
  if not app.member_in_scope('skills.verify', p_member) then perform app.deny(); end if;
  if p_member = app.my_member_id() then perform app.deny('ยืนยันทักษะของตนเองไม่ได้'); end if;
  if date_trunc('milliseconds', v_row.updated_at) <> date_trunc('milliseconds', p_expected_updated_at) then
    perform app.stale();
  end if;
  update public.member_skills set
    verification_status = case when p_verified then 'VERIFIED' else 'SELF_REPORTED' end,
    verified_by = case when p_verified then auth.uid() else null end,
    verified_at = case when p_verified then now() else null end
  where member_id = p_member and skill_id = p_skill
  returning updated_at into v_at;
  perform app.audit(case when p_verified then 'member.skill.verify' else 'member.skill.unverify' end,
    'member', p_member, 'SUCCESS', null, jsonb_build_object('skill_id', p_skill));
  return v_at;
end;
$$;

-- ── Status lifecycle (archive / resign / alumni / inactive / reactivate) ──
create or replace function app.change_member_status(
  p_member uuid, p_version bigint, p_status text, p_reason text, p_effective_on date default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.members%rowtype;
  v_eff date := coalesce(p_effective_on, app.today());
  v_user uuid;
  v_version bigint;
  v_closed integer := 0;
  v_cancelled integer := 0;
  v_revoked integer := 0;
begin
  perform app.require_account();
  perform pg_advisory_xact_lock(hashtextextended('super-admin-invariant', 0));
  select * into v_row from public.members where id = p_member for update;
  if not found then perform app.not_found(); end if;
  if not app.member_in_scope('members.archive', p_member) then perform app.deny(); end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  if p_status not in ('ACTIVE', 'INACTIVE', 'ALUMNI', 'RESIGNED', 'ARCHIVED') or p_status = v_row.status then
    raise exception 'สถานะใหม่ไม่ถูกต้อง' using errcode = 'KK422';
  end if;
  if not app.is_clean_text(p_reason, 500) then
    raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400';
  end if;

  select user_id into v_user from public.user_accounts where member_id = p_member;

  if p_status <> 'ACTIVE' then
    -- Planned seats are cancelled; active seats end on the effective date (history kept).
    update public.member_appointments set status = 'CANCELLED', ended_reason = left('สถานะสมาชิก: ' || p_reason, 500)
    where member_id = p_member and status = 'PLANNED';
    get diagnostics v_cancelled = row_count;
    update public.member_appointments
      set status = 'CLOSED', ended_reason = left('สถานะสมาชิก: ' || p_reason, 500),
          ends_on = greatest(starts_on + 1, least(ends_on, v_eff))
    where member_id = p_member and status = 'ACTIVE';
    get diagnostics v_closed = row_count;

    if v_user is not null then
      update public.user_role_grants
        set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left('สถานะสมาชิก ' || p_status || ': ' || p_reason, 500)
      where user_id = v_user and revoked_at is null
        and not (p_status = 'ALUMNI' and role_id = (select id from public.roles where code = 'ALUMNI'));
      get diagnostics v_revoked = row_count;
      if p_status in ('RESIGNED', 'ARCHIVED') then
        update public.user_accounts set status = 'REVOKED', status_reason = left('สถานะสมาชิก ' || p_status, 500)
        where user_id = v_user and status in ('ACTIVE', 'PENDING');
      end if;
    end if;
  end if;

  update public.members set
    status = p_status,
    archived_at = case when p_status = 'ARCHIVED' then now() else null end
  where id = p_member
  returning version into v_version;

  perform app.assert_super_admin_remains();
  perform app.audit('member.status.change', 'member', p_member, 'SUCCESS', p_reason,
    jsonb_build_object('from', v_row.status, 'to', p_status, 'effective_on', v_eff,
                       'appointments_closed', v_closed, 'appointments_cancelled', v_cancelled, 'grants_revoked', v_revoked));
  return v_version;
end;
$$;

-- ── Photo pointer (the server stores the validated file first, then calls this) ──
create or replace function app.set_member_photo(p_member uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform app.require_account();
  if not exists (select 1 from public.members where id = p_member) then perform app.not_found(); end if;
  if not app.can_edit_member(p_member) then perform app.deny(); end if;
  if p_path is not null and p_path !~ ('^member-avatars/' || p_member::text || '/[0-9a-f]{32}\.webp$') then
    raise exception 'ตำแหน่งไฟล์รูปไม่ถูกต้อง' using errcode = 'KK400';
  end if;
  select photo_object_path into v_old from public.member_profiles where member_id = p_member for update;
  update public.member_profiles set photo_object_path = p_path where member_id = p_member;
  perform app.audit(case when p_path is null then 'member.photo.remove' else 'member.photo.update' end,
    'member', p_member, 'SUCCESS');
  return v_old;
end;
$$;
