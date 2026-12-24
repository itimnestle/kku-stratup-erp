-- Phase 1 · 016 — authorized photo lookup.
-- Photos are served through the API (authorize → stream), not long-lived public/signed URLs,
-- so a revoked or blocked viewer loses access immediately (ADR-010).
create or replace function app.photo_path_for(p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  select mp.photo_object_path
  from public.member_profiles mp
  where mp.member_id = p_member
    and app.is_active_account()
    and (
      app.is_self(p_member)
      or app.member_in_scope('members.read', p_member)
      or (mp.photo_visibility = 'DIRECTORY' and app.has_perm('directory.read') and app.member_is_listed(p_member))
      or (mp.photo_visibility = 'DIRECTORY' and app.has_perm('organization.read') and exists (
            select 1 from public.member_appointments a
            join public.academic_terms t on t.id = a.term_id and t.status = 'CURRENT'
            where a.member_id = p_member and a.status <> 'CANCELLED'))
    )
$$;

revoke execute on function app.photo_path_for(uuid) from public, anon;
grant execute on function app.photo_path_for(uuid) to authenticated;
