-- Phase 1 · 010 — authorization helpers and row-level security.
-- Deny by default: account state + live grant (time, revocation, term, appointment) +
-- role permission + scope rule + target record scope must all pass.
-- Helpers are SECURITY DEFINER (owner bypasses RLS, so policies never recurse) and read
-- the actor only from auth.uid(), never from arguments.

create or replace function app.uid() returns uuid
language sql stable set search_path = '' as $$
  select auth.uid()
$$;

create or replace function app.is_active_account() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_accounts ua
    left join public.members m on m.id = ua.member_id
    where ua.user_id = auth.uid()
      and ua.status = 'ACTIVE'
      and (ua.is_bootstrap_operator or m.status in ('ACTIVE', 'ALUMNI'))
  )
$$;

-- The member record linked to the caller's ACTIVE account (null otherwise).
create or replace function app.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select ua.member_id
  from public.user_accounts ua
  where ua.user_id = auth.uid() and ua.status = 'ACTIVE'
$$;

-- Grants that are in force right now for a user. Evaluated live on every call:
-- revocation, expiry, term status/dates, appointment status/dates and member status all
-- apply immediately. Internal: not executable by clients (it can inspect any user).
create or replace function app.grants_for(p_user uuid)
returns table (grant_id uuid, role_code text, scope_type text, term_id uuid, department_id uuid)
language sql stable security definer set search_path = '' as $$
  select g.id, r.code, g.scope_type, g.term_id, g.department_id
  from public.user_role_grants g
  join public.roles r on r.id = g.role_id and r.is_active
  join public.user_accounts ua on ua.user_id = g.user_id and ua.status = 'ACTIVE'
  left join public.members m on m.id = ua.member_id
  left join public.academic_terms t on t.id = g.term_id
  left join public.member_appointments a on a.id = g.appointment_id
  where g.user_id = p_user
    and g.revoked_at is null
    and g.starts_at <= now()
    and (g.expires_at is null or g.expires_at > now())
    and case
          when r.code = 'ALUMNI' then m.status = 'ALUMNI'
          when m.id is null then ua.is_bootstrap_operator and r.code = 'SUPER_ADMIN'
          else m.status = 'ACTIVE'
        end
    and (g.term_id is null or (t.status = 'CURRENT' and app.today() >= t.starts_on and app.today() < t.ends_on))
    and (g.appointment_id is null or (
          a.status = 'ACTIVE' and app.today() >= a.starts_on and app.today() < a.ends_on
          and a.member_id = ua.member_id))
$$;

-- The caller's own effective grants.
create or replace function app.effective_grants()
returns table (grant_id uuid, role_code text, scope_type text, term_id uuid, department_id uuid)
language sql stable security definer set search_path = '' as $$
  select * from app.grants_for(auth.uid())
$$;

-- Invariant: at least one ACTIVE account keeps an effective SUPER_ADMIN grant.
create or replace function app.assert_super_admin_remains() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.user_accounts ua
    where ua.status = 'ACTIVE'
      and exists (select 1 from app.grants_for(ua.user_id) g where g.role_code = 'SUPER_ADMIN')
  ) then
    raise exception 'ต้องมีผู้ดูแลระบบสูงสุด (SUPER_ADMIN) ที่ใช้งานได้อย่างน้อย 1 คน — แต่งตั้งผู้แทนก่อน'
      using errcode = 'KK409';
  end if;
end;
$$;

create or replace function app.perm_scopes(p_code text)
returns table (scope_type text, term_id uuid, department_id uuid, scope_rule text)
language sql stable security definer set search_path = '' as $$
  select e.scope_type, e.term_id, e.department_id, rp.scope_rule
  from app.effective_grants() e
  join public.roles r on r.code = e.role_code
  join public.role_permissions rp on rp.role_id = r.id
  join public.permissions p on p.id = rp.permission_id and p.code = p_code
$$;

-- Holds the permission in any form (any scope rule).
create or replace function app.has_perm(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.perm_scopes(p_code))
$$;

-- Holds the permission with organization-wide scope.
create or replace function app.has_org_perm(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.perm_scopes(p_code) s where s.scope_rule = 'GRANT' and s.scope_type = 'ORGANIZATION')
$$;

-- Holds the permission for a given term (organization scope covers every term).
create or replace function app.has_term_perm(p_code text, p_term uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.perm_scopes(p_code) s
    where s.scope_rule = 'GRANT'
      and (s.scope_type = 'ORGANIZATION' or (s.scope_type = 'TERM' and s.term_id = p_term))
  )
$$;

-- Holds the permission for a department in a term (organization ⊇ term ⊇ department).
create or replace function app.has_dept_perm(p_code text, p_term uuid, p_department uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.perm_scopes(p_code) s
    where s.scope_rule = 'GRANT'
      and (s.scope_type = 'ORGANIZATION'
           or (s.scope_type = 'TERM' and s.term_id = p_term)
           or (s.scope_type = 'DEPARTMENT' and s.term_id = p_term and s.department_id = p_department))
  )
$$;

-- Is the target member inside the actor's scope for this permission? The scope is derived
-- from the target's own appointments, never from a client-supplied term/department.
create or replace function app.member_in_scope(p_code text, p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.perm_scopes(p_code) s
    where s.scope_rule = 'GRANT'
      and (
        s.scope_type = 'ORGANIZATION'
        or (s.scope_type = 'TERM' and exists (
              select 1 from public.member_appointments a
              where a.member_id = p_member and a.term_id = s.term_id and a.status <> 'CANCELLED'))
        or (s.scope_type = 'DEPARTMENT' and exists (
              select 1 from public.member_appointments a
              join public.positions p on p.id = a.position_id
              where a.member_id = p_member and a.term_id = s.term_id and a.status <> 'CANCELLED'
                and p.department_id = s.department_id))
      )
  )
$$;

create or replace function app.appointment_in_scope(p_code text, p_appointment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.member_appointments a
    join public.positions p on p.id = a.position_id
    join app.perm_scopes(p_code) s on s.scope_rule = 'GRANT'
    where a.id = p_appointment
      and (s.scope_type = 'ORGANIZATION'
           or (s.scope_type = 'TERM' and s.term_id = a.term_id)
           or (s.scope_type = 'DEPARTMENT' and s.term_id = a.term_id and s.department_id = p.department_id))
  )
$$;

-- The caller's own member record, and they hold the self permission.
create or replace function app.is_self(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_member is not null and p_member = app.my_member_id() and app.has_perm('profile.self.read')
$$;

-- Departments in which a member holds an effective ACTIVE appointment in the CURRENT term.
create or replace function app.current_departments(p_member uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct p.department_id
  from public.member_appointments a
  join public.positions p on p.id = a.position_id
  join public.academic_terms t on t.id = a.term_id and t.status = 'CURRENT'
  where a.member_id = p_member and a.status = 'ACTIVE' and p.department_id is not null
    and app.today() >= a.starts_on and app.today() < a.ends_on
$$;

-- DEPARTMENT-visibility contacts: the viewer currently serves in the same department.
create or replace function app.shares_department(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_perm('directory.read') and exists (
    select 1 from app.current_departments(app.my_member_id()) d
    where d in (select app.current_departments(p_member))
  )
$$;

-- Directory lists ACTIVE members only.
create or replace function app.member_is_listed(p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = p_member and status = 'ACTIVE')
$$;

-- ── Guards used by the RPCs ──
create or replace function app.require_account() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app.is_active_account() then
    raise exception 'บัญชีนี้ยังไม่ได้รับอนุญาตให้ใช้งานระบบ' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

create or replace function app.deny(p_message text default 'คุณไม่มีสิทธิ์ทำรายการนี้') returns void
language plpgsql volatile set search_path = '' as $$
begin
  raise exception '%', p_message using errcode = '42501';
end;
$$;

-- Audit writer (internal). Request id comes from the server per request.
create or replace function app.audit(
  p_action text, p_entity_type text, p_entity_id uuid,
  p_outcome text default 'SUCCESS', p_reason text default null,
  p_metadata jsonb default '{}'::jsonb, p_term uuid default null, p_department uuid default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, term_id, department_id, outcome, request_id, reason, metadata)
  values (
    auth.uid(), p_action, p_entity_type, p_entity_id, p_term, p_department, p_outcome,
    coalesce(nullif(current_setting('app.request_id', true), ''), 'db-' || gen_random_uuid()::text),
    left(p_reason, 500), coalesce(p_metadata, '{}'::jsonb)
  )
$$;

-- ── Row-level security ──
do $$
declare t text;
begin
  foreach t in array array[
    'faculties', 'majors', 'departments', 'positions', 'skill_categories', 'skills',
    'members', 'member_profiles', 'member_academic', 'member_private', 'member_contacts', 'member_skills',
    'academic_terms', 'member_appointments',
    'user_accounts', 'roles', 'permissions', 'role_permissions', 'user_role_grants',
    'invitations', 'audit_logs', 'import_jobs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    -- Supabase grants new public tables to anon/authenticated by default. Take it all back.
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end
$$;
revoke all on sequence public.member_code_seq from public, anon, authenticated;

-- Master data and the role catalog: any active internal account (no anon).
do $$
declare t text;
begin
  foreach t in array array['faculties', 'majors', 'departments', 'positions', 'skill_categories', 'skills',
                           'academic_terms', 'roles', 'permissions', 'role_permissions'] loop
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (app.is_active_account())', t || '_read', t);
  end loop;
end
$$;

grant select on public.members, public.member_profiles, public.member_academic, public.member_private,
  public.member_contacts, public.member_skills, public.member_appointments,
  public.user_accounts, public.user_role_grants, public.audit_logs to authenticated;

create policy members_read on public.members for select to authenticated
  using (app.is_self(id) or app.member_in_scope('members.read', id));
create policy member_profiles_read on public.member_profiles for select to authenticated
  using (app.is_self(member_id) or app.member_in_scope('members.read', member_id));
create policy member_academic_read on public.member_academic for select to authenticated
  using (app.is_self(member_id) or app.member_in_scope('members.read', member_id));
create policy member_private_read on public.member_private for select to authenticated
  using (app.is_self(member_id) or app.member_in_scope('members.private.read', member_id));
create policy member_skills_read on public.member_skills for select to authenticated
  using (app.is_self(member_id) or app.member_in_scope('members.read', member_id));
create policy member_contacts_read on public.member_contacts for select to authenticated
  using (
    app.is_self(member_id)
    or app.member_in_scope('contacts.private.read', member_id)
    or (visibility in ('DEPARTMENT', 'DIRECTORY') and app.member_in_scope('members.read', member_id))
    or (visibility = 'DEPARTMENT' and app.shares_department(member_id))
    or (visibility = 'DIRECTORY' and app.has_perm('directory.read') and app.member_is_listed(member_id))
  );
create policy member_appointments_read on public.member_appointments for select to authenticated
  using (
    app.appointment_in_scope('appointments.read', id)
    or (member_id = app.my_member_id() and app.has_perm('appointments.read'))
  );
create policy user_accounts_read on public.user_accounts for select to authenticated
  using (user_id = auth.uid() or app.has_org_perm('accounts.manage') or app.has_org_perm('invitations.manage'));
create policy user_role_grants_read on public.user_role_grants for select to authenticated
  using (user_id = auth.uid() or app.has_org_perm('roles.read'));
create policy audit_logs_read on public.audit_logs for select to authenticated
  using (app.has_org_perm('audit.read'));

-- Column grants: token hashes and staged import rows are never readable by clients.
grant select (id, member_id, invited_email_normalized, status, expires_at, accepted_at, accepted_by,
              created_by, revoked_at, created_at, updated_at) on public.invitations to authenticated;
create policy invitations_read on public.invitations for select to authenticated
  using (app.has_org_perm('invitations.manage'));

grant select (id, initiated_by, idempotency_key, file_sha256, mode, status, row_count, valid_count,
              error_count, summary, expires_at, committed_at, created_at, updated_at) on public.import_jobs to authenticated;
create policy import_jobs_read on public.import_jobs for select to authenticated
  using (initiated_by = auth.uid() and app.has_org_perm('imports.manage'));

-- No INSERT/UPDATE/DELETE grants exist for anon or authenticated on any Phase 1 table:
-- all writes go through the audited SECURITY DEFINER functions in 011–013.
