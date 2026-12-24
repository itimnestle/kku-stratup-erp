-- Phase 1 · 019 — RLS performance (QA-08). Additive; same access semantics as 010/017.
--
-- The member-data policies called app.is_self(id) and app.member_in_scope(code, id) per row,
-- and each call re-evaluated the caller's effective grants. A 25-row registry page over 2,000
-- members took seconds. The row-independent parts are now evaluated once per statement as
-- initPlans `(select …)`:
--   · organization-wide GRANT        → (select app.has_org_perm(code))
--   · TERM / DEPARTMENT scope        → id = any((select app.members_in_scope(code)))
--   · self                           → id = (select app.my_member_id()) and (select app.has_perm('profile.self.read'))
-- app.members_in_scope() returns exactly the members for which the TERM/DEPARTMENT branches of
-- app.member_in_scope() (017) are true; the RLS/access-matrix suites verify equivalence.

create or replace function app.members_in_scope(p_code text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.member_id), '{}'::uuid[])
  from app.perm_scopes(p_code) s
  join public.member_appointments a on a.term_id = s.term_id
  left join public.positions p on p.id = a.position_id
  where s.scope_rule = 'GRANT'
    and (
      (s.scope_type = 'TERM' and a.status <> 'CANCELLED')
      or (s.scope_type = 'DEPARTMENT' and a.status in ('PLANNED', 'ACTIVE')
          and (a.status = 'PLANNED' or app.today() < a.ends_on)
          and p.department_id = s.department_id)
    )
$$;
revoke execute on function app.members_in_scope(text) from public, anon;
grant execute on function app.members_in_scope(text) to authenticated;

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated
  using (
    (select app.has_org_perm('members.read'))
    or (id = (select app.my_member_id()) and (select app.has_perm('profile.self.read')))
    or id = any ((select app.members_in_scope('members.read'))::uuid[])
  );

drop policy if exists member_profiles_read on public.member_profiles;
create policy member_profiles_read on public.member_profiles for select to authenticated
  using (
    (select app.has_org_perm('members.read'))
    or (member_id = (select app.my_member_id()) and (select app.has_perm('profile.self.read')))
    or member_id = any ((select app.members_in_scope('members.read'))::uuid[])
  );

drop policy if exists member_academic_read on public.member_academic;
create policy member_academic_read on public.member_academic for select to authenticated
  using (
    (select app.has_org_perm('members.read'))
    or (member_id = (select app.my_member_id()) and (select app.has_perm('profile.self.read')))
    or member_id = any ((select app.members_in_scope('members.read'))::uuid[])
  );

drop policy if exists member_private_read on public.member_private;
create policy member_private_read on public.member_private for select to authenticated
  using (
    (select app.has_org_perm('members.private.read'))
    or (member_id = (select app.my_member_id()) and (select app.has_perm('profile.self.read')))
    or member_id = any ((select app.members_in_scope('members.private.read'))::uuid[])
  );

drop policy if exists member_skills_read on public.member_skills;
create policy member_skills_read on public.member_skills for select to authenticated
  using (
    (select app.has_org_perm('members.read'))
    or (member_id = (select app.my_member_id()) and (select app.has_perm('profile.self.read')))
    or member_id = any ((select app.members_in_scope('members.read'))::uuid[])
  );
