-- Phase 1 · 014 — function privileges.
-- PostgreSQL grants EXECUTE to PUBLIC by default. Take it back for everything in `app`,
-- then grant only (a) the predicates RLS policies evaluate as the caller and (b) the
-- audited RPC surface. Internal helpers (grants_for, audit, write_*, …) stay owner-only.

revoke execute on all functions in schema app from public, anon, authenticated;
alter default privileges in schema app revoke execute on functions from public;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array[
      -- RLS predicates (evaluated as the querying role)
      'uid', 'is_active_account', 'my_member_id', 'effective_grants', 'perm_scopes', 'has_perm',
      'has_org_perm', 'has_term_perm', 'has_dept_perm', 'member_in_scope', 'appointment_in_scope',
      'is_self', 'current_departments', 'shares_department', 'member_is_listed', 'today',
      -- members
      'create_member', 'update_member', 'update_own_profile', 'set_member_contacts', 'set_member_skill',
      'remove_member_skill', 'verify_member_skill', 'change_member_status', 'set_member_photo',
      -- organization
      'create_term', 'update_term', 'activate_term', 'close_term', 'delete_draft_term',
      'create_appointment', 'activate_appointment', 'end_appointment', 'cancel_appointment',
      'transfer_appointment', 'set_reports_to',
      -- identity and access
      'ensure_user_account', 'create_invitation', 'revoke_invitation', 'accept_invitation',
      'set_account_status', 'link_account', 'unlink_account', 'grant_role', 'revoke_role',
      -- master data, imports, access trail
      'save_faculty', 'save_major', 'save_department', 'save_position', 'save_skill_category', 'save_skill',
      'stage_import', 'commit_import', 'fail_import', 'log_access',
      -- read models
      'my_access', 'completion_for', 'current_term_id', 'directory_search', 'directory_profile', 'org_chart', 'dashboard'
    ])
  loop
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end
$$;
