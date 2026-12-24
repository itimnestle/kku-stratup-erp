-- Phase 1 · 017 — fixes for defects found by the DB integration suite (tests/integration).
-- Additive only: constraints/policies/functions are replaced in place; no data is changed.

-- ── D1: member_skills.evidence_url CHECK used a regex bound above PostgreSQL's limit (255),
--        so every non-null value failed with 2201B.
alter table public.member_skills drop constraint if exists member_skills_evidence_url_check;
alter table public.member_skills add constraint member_skills_evidence_url_check
  check (evidence_url ~ '^https://\S{4,}$' and char_length(evidence_url) <= 500);

-- ── D2: legacy (pre-Phase-1) tables kept Supabase's default grants for anon/authenticated,
--        including TRUNCATE (RLS never applies to TRUNCATE). The legacy app only uses the
--        server's owner connection, so clients need no privileges on them at all.
do $$
declare t text;
begin
  foreach t in array array['doc_counters', 'profiles', 'budgets', 'transactions', 'events', 'event_attendees',
                           'assets', 'loans', 'teams', 'team_members', 'tasks', 'announcements', 'documents'] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke all on table public.%I from public, anon, authenticated', t);
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end
$$;
do $$
declare s record;
begin
  for s in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'S' loop
    execute format('revoke all on sequence public.%I from public, anon, authenticated', s.relname);
  end loop;
end
$$;
-- Nothing in Phase 1 may be truncated by a client role, ever.
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('revoke truncate, references, trigger on table public.%I from public, anon, authenticated', t.relname);
  end loop;
end
$$;
-- Future tables created by the migration owner start with no client grants.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- ── D3: app.current_departments(uuid) leaked any member's department to any signed-in user.
--        Only SECURITY DEFINER helpers (shares_department) need it.
revoke execute on function app.current_departments(uuid) from public, anon, authenticated;

-- ── D4: privileged admin RPCs checked the actor's permission before taking the
--        super-admin-invariant lock and never re-checked it. A plpgsql statement after the lock
--        sees a fresh snapshot, so re-checking there closes the race.
create or replace function app.set_account_status(p_user uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old text; v_revoked integer := 0;
begin
  perform app.require_account();
  if not app.has_org_perm('accounts.manage') then perform app.deny(); end if;
  if p_user = auth.uid() then perform app.deny('เปลี่ยนสถานะบัญชีของตนเองไม่ได้'); end if;
  if p_status not in ('ACTIVE', 'BLOCKED', 'REVOKED') then raise exception 'สถานะไม่ถูกต้อง' using errcode = 'KK422'; end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  perform pg_advisory_xact_lock(hashtextextended('super-admin-invariant', 0));
  perform app.require_account();
  if not app.has_org_perm('accounts.manage') then perform app.deny(); end if;
  select status into v_old from public.user_accounts where user_id = p_user for update;
  if v_old is null then perform app.not_found(); end if;
  update public.user_accounts set status = p_status, status_reason = p_reason,
    verified_at = case when p_status = 'ACTIVE' then coalesce(verified_at, now()) else verified_at end
  where user_id = p_user;
  if p_status = 'REVOKED' then
    update public.user_role_grants set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left('บัญชีถูกเพิกถอน: ' || p_reason, 500)
    where user_id = p_user and revoked_at is null;
    get diagnostics v_revoked = row_count;
  end if;
  perform app.assert_super_admin_remains();
  perform app.audit('account.status', 'user_account', p_user, 'SUCCESS', p_reason,
    jsonb_build_object('from', v_old, 'to', p_status, 'grants_revoked', v_revoked));
end;
$$;

create or replace function app.unlink_account(p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid; v_revoked integer;
begin
  perform app.require_account();
  if not app.has_org_perm('accounts.manage') then perform app.deny(); end if;
  if p_user = auth.uid() then perform app.deny('ยกเลิกการเชื่อมบัญชีของตนเองไม่ได้'); end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  perform pg_advisory_xact_lock(hashtextextended('super-admin-invariant', 0));
  perform app.require_account();
  if not app.has_org_perm('accounts.manage') then perform app.deny(); end if;
  select member_id into v_member from public.user_accounts where user_id = p_user for update;
  if not found then perform app.not_found(); end if;
  update public.user_role_grants set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left('ยกเลิกการเชื่อมบัญชี: ' || p_reason, 500)
  where user_id = p_user and revoked_at is null;
  get diagnostics v_revoked = row_count;
  update public.user_accounts set member_id = null, status = 'PENDING', verified_at = null, status_reason = p_reason
  where user_id = p_user and not is_bootstrap_operator;
  if not found then raise exception 'บัญชีผู้ดูแลเริ่มต้น (bootstrap) ยกเลิกผ่านคำสั่ง operator เท่านั้น' using errcode = 'KK422'; end if;
  perform app.assert_super_admin_remains();
  perform app.audit('account.unlink', 'user_account', p_user, 'SUCCESS', p_reason,
    jsonb_build_object('member_id', v_member, 'grants_revoked', v_revoked));
end;
$$;

create or replace function app.grant_role(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := app.jt(p, 'user_id')::uuid;
  v_role public.roles%rowtype;
  v_reason text := app.jt(p, 'reason');
  v_id uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('roles.grant') then perform app.deny(); end if;
  if v_user = auth.uid() then perform app.deny('มอบสิทธิ์ให้ตนเองไม่ได้'); end if;
  select * into v_role from public.roles where code = app.jt(p, 'role_code') and is_active;
  if not found then raise exception 'ไม่พบบทบาท' using errcode = 'KK422'; end if;
  if not app.is_clean_text(v_reason, 500) or char_length(v_reason) < (case when v_role.code = 'SUPER_ADMIN' then 10 else 5 end) then
    raise exception 'กรุณาระบุเหตุผลให้ชัดเจน' using errcode = 'KK400';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('super-admin-invariant', 0));
  perform app.require_account();
  if not app.has_org_perm('roles.grant') then perform app.deny(); end if;
  if not exists (select 1 from public.user_accounts where user_id = v_user and status = 'ACTIVE') then
    raise exception 'มอบสิทธิ์ได้เฉพาะบัญชีที่ ACTIVE' using errcode = 'KK422';
  end if;
  insert into public.user_role_grants (user_id, role_id, scope_type, term_id, department_id, appointment_id, expires_at, granted_by, reason)
  values (v_user, v_role.id, app.jt(p, 'scope_type'), app.jt(p, 'term_id')::uuid, app.jt(p, 'department_id')::uuid,
          app.jt(p, 'appointment_id')::uuid, app.jt(p, 'expires_at')::timestamptz, auth.uid(), v_reason)
  returning id into v_id;
  perform app.audit('role.grant', 'user_role_grant', v_id, 'SUCCESS', v_reason,
    jsonb_build_object('user_id', v_user, 'role', v_role.code, 'scope_type', app.jt(p, 'scope_type')),
    app.jt(p, 'term_id')::uuid, app.jt(p, 'department_id')::uuid);
  return v_id;
end;
$$;

create or replace function app.revoke_role(p_grant uuid, p_version bigint, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.user_role_grants%rowtype;
begin
  perform app.require_account();
  if not app.has_org_perm('roles.grant') then perform app.deny(); end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  perform pg_advisory_xact_lock(hashtextextended('super-admin-invariant', 0));
  perform app.require_account();
  if not app.has_org_perm('roles.grant') then perform app.deny(); end if;
  select * into v_row from public.user_role_grants where id = p_grant for update;
  if not found then perform app.not_found(); end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  if v_row.revoked_at is not null then raise exception 'สิทธิ์นี้ถูกเพิกถอนแล้ว' using errcode = 'KK409'; end if;
  update public.user_role_grants set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = p_reason where id = p_grant;
  perform app.assert_super_admin_remains();
  perform app.audit('role.revoke', 'user_role_grant', p_grant, 'SUCCESS', p_reason,
    jsonb_build_object('user_id', v_row.user_id), v_row.term_id, v_row.department_id);
end;
$$;

-- ── D5: organization master data was readable by every active account, including ALUMNI
--        (6.2: organization.read "–"). Faculties, majors and the skill catalog stay readable
--        by active accounts because self-service profile forms need them. Departments,
--        positions and terms need an organizational permission, except rows referenced by
--        the caller's own appointment history. The role catalog needs a roles/accounts permission.
create or replace function app.in_my_history(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_member_id() is not null and exists (
    select 1 from public.member_appointments a
    join public.positions p on p.id = a.position_id
    where a.member_id = app.my_member_id() and a.status <> 'CANCELLED'
      and case p_kind when 'term' then a.term_id = p_id
                      when 'position' then a.position_id = p_id
                      when 'department' then p.department_id = p_id
                      else false end)
$$;

-- SELF-scoped permissions (e.g. ALUMNI appointments.read on their own rows) do not count.
create or replace function app.can_read_org() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from unnest(array['organization.read', 'members.read', 'appointments.read', 'roles.grant']) c(code)
    cross join lateral app.perm_scopes(c.code) s
    where s.scope_rule <> 'SELF')
$$;

create or replace function app.can_read_roles() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_perm('roles.read') or app.has_perm('roles.grant') or app.has_perm('accounts.manage')
$$;

drop policy if exists departments_read on public.departments;
create policy departments_read on public.departments for select to authenticated
  using (app.can_read_org() or app.in_my_history('department', id));
drop policy if exists positions_read on public.positions;
create policy positions_read on public.positions for select to authenticated
  using (app.can_read_org() or app.in_my_history('position', id));
drop policy if exists academic_terms_read on public.academic_terms;
create policy academic_terms_read on public.academic_terms for select to authenticated
  using (app.can_read_org() or app.in_my_history('term', id));
drop policy if exists roles_read on public.roles;
create policy roles_read on public.roles for select to authenticated using (app.can_read_roles());
drop policy if exists permissions_read on public.permissions;
create policy permissions_read on public.permissions for select to authenticated using (app.can_read_roles());
drop policy if exists role_permissions_read on public.role_permissions;
create policy role_permissions_read on public.role_permissions for select to authenticated using (app.can_read_roles());

revoke execute on function app.in_my_history(text, uuid), app.can_read_org(), app.can_read_roles() from public, anon;
grant execute on function app.in_my_history(text, uuid), app.can_read_org(), app.can_read_roles() to authenticated;

-- ── Scope: a department head's view of a member follows the member's live appointment in the
--        department (PLANNED or ACTIVE). A member transferred out is no longer in that scope.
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
              where a.member_id = p_member and a.term_id = s.term_id and a.status in ('PLANNED', 'ACTIVE')
                and (a.status = 'PLANNED' or app.today() < a.ends_on)
                and p.department_id = s.department_id))
      )
  )
$$;

-- ── Closing a term early ends its window at the closing date, so the next term can be
--        activated without waiting for the original end date (half-open [starts_on, ends_on)).
create or replace function app.close_term(p_term uuid, p_version bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.academic_terms%rowtype;
  v_closed integer; v_cancelled integer; v_revoked integer;
  v_end date;
begin
  perform app.require_account();
  if not app.has_org_perm('terms.manage') then perform app.deny(); end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  perform pg_advisory_xact_lock(hashtextextended('terms', 0));
  perform pg_advisory_xact_lock(hashtextextended('appointments:' || p_term::text, 0));
  select * into v_row from public.academic_terms where id = p_term for update;
  if not found then perform app.not_found(); end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  if v_row.status <> 'CURRENT' then raise exception 'ปิดได้เฉพาะวาระปัจจุบัน' using errcode = 'KK422'; end if;
  v_end := greatest(v_row.starts_on + 1, least(v_row.ends_on, app.today() + 1));

  update public.member_appointments set status = 'CANCELLED', ended_reason = left('ปิดวาระ: ' || p_reason, 500)
  where term_id = p_term and status = 'PLANNED';
  get diagnostics v_cancelled = row_count;
  update public.member_appointments
    set status = 'CLOSED', ended_reason = left('ปิดวาระ: ' || p_reason, 500),
        ends_on = greatest(starts_on + 1, least(ends_on, v_end))
  where term_id = p_term and status = 'ACTIVE';
  get diagnostics v_closed = row_count;
  update public.user_role_grants
    set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left('ปิดวาระ: ' || p_reason, 500)
  where term_id = p_term and revoked_at is null;
  get diagnostics v_revoked = row_count;
  update public.academic_terms set status = 'CLOSED', closed_at = now(), ends_on = v_end where id = p_term;

  perform app.audit('term.close', 'academic_term', p_term, 'SUCCESS', p_reason,
    jsonb_build_object('appointments_closed', v_closed, 'appointments_cancelled', v_cancelled, 'grants_revoked', v_revoked,
                       'original_ends_on', v_row.ends_on, 'ends_on', v_end), p_term);
  return jsonb_build_object('appointments_closed', v_closed, 'appointments_cancelled', v_cancelled, 'grants_revoked', v_revoked,
                            'ends_on', v_end);
end;
$$;
