-- Phase 1 · 018 — behaviour fixes found during UI integration. Additive: functions replaced in place
-- (existing EXECUTE grants are kept by CREATE OR REPLACE); no data is changed.

-- ── E1: editing a department/position without description fields must keep the stored text
--        (previously an omitted key wrote NULL).
create or replace function app.save_department(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.jt(p, 'id')::uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('departments.manage') then perform app.deny(); end if;
  if v_id is null then
    insert into public.departments (code, name_th, name_en, description_th, description_en, sort_order, is_active)
    values (app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'), app.jt(p, 'description_th'), app.jt(p, 'description_en'),
            coalesce(app.jt(p, 'sort_order')::integer, 0), coalesce((p ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.departments set name_th = app.jt(p, 'name_th'), name_en = app.jt(p, 'name_en'),
      description_th = case when p ? 'description_th' then app.jt(p, 'description_th') else description_th end, description_en = case when p ? 'description_en' then app.jt(p, 'description_en') else description_en end,
      sort_order = coalesce(app.jt(p, 'sort_order')::integer, sort_order), is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_id;
    if not found then perform app.not_found(); end if;
  end if;
  perform app.audit('masterdata.save', 'department', v_id, 'SUCCESS');
  return v_id;
end;
$$;

create or replace function app.save_position(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.jt(p, 'id')::uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('positions.manage') then perform app.deny(); end if;
  if v_id is null then
    insert into public.positions (department_id, code, name_th, name_en, tier, description_th, description_en,
                                  max_concurrent_holders, sort_order, is_active)
    values (app.jt(p, 'department_id')::uuid, app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'), app.jt(p, 'tier'),
            app.jt(p, 'description_th'), app.jt(p, 'description_en'), app.jt(p, 'max_concurrent_holders')::smallint,
            coalesce(app.jt(p, 'sort_order')::integer, 0), coalesce((p ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.positions set name_th = app.jt(p, 'name_th'), name_en = app.jt(p, 'name_en'),
      description_th = case when p ? 'description_th' then app.jt(p, 'description_th') else description_th end, description_en = case when p ? 'description_en' then app.jt(p, 'description_en') else description_en end,
      max_concurrent_holders = case when p ? 'max_concurrent_holders' then app.jt(p, 'max_concurrent_holders')::smallint else max_concurrent_holders end,
      department_id = case when p ? 'department_id' then app.jt(p, 'department_id')::uuid else department_id end,
      tier = coalesce(app.jt(p, 'tier'), tier),
      sort_order = coalesce(app.jt(p, 'sort_order')::integer, sort_order), is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_id;
    if not found then perform app.not_found(); end if;
  end if;
  perform app.audit('masterdata.save', 'position', v_id, 'SUCCESS');
  return v_id;
end;
$$;

-- ── E2: creating an invitation silently revoked the member's earlier pending invitation;
--        every superseded invitation now leaves an audit entry.
create or replace function app.create_invitation(p_member uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_token text;
  v_id uuid;
  v_expires timestamptz;
  v_status text;
  v_old uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('invitations.manage') then perform app.deny(); end if;
  select status into v_status from public.members where id = p_member for update;
  if v_status is null then perform app.not_found(); end if;
  if v_status not in ('ACTIVE', 'ALUMNI') then
    raise exception 'เชิญได้เฉพาะสมาชิกสถานะ ACTIVE หรือ ALUMNI' using errcode = 'KK422';
  end if;
  if exists (select 1 from public.user_accounts where member_id = p_member) then
    raise exception 'สมาชิกนี้เชื่อมกับบัญชีแล้ว' using errcode = 'KK409';
  end if;
  if exists (select 1 from public.user_accounts where email_normalized = v_email and member_id is not null and member_id <> p_member) then
    raise exception 'อีเมลนี้เชื่อมกับสมาชิกคนอื่นอยู่แล้ว' using errcode = 'KK409';
  end if;

  -- A new invitation supersedes any pending one; each superseded row is audited.
  for v_old in update public.invitations set status = 'REVOKED', revoked_at = now()
               where member_id = p_member and status = 'PENDING' and expires_at > now() returning id loop
    perform app.audit('invitation.revoke', 'invitation', v_old, 'SUCCESS', 'แทนที่ด้วยคำเชิญใหม่',
      jsonb_build_object('member_id', p_member, 'superseded', true));
  end loop;
  update public.invitations set status = 'EXPIRED'
  where status = 'PENDING' and expires_at <= now();

  -- 2 × UUIDv4 ≈ 244 random bits. Only the SHA-256 is stored.
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_expires := now() + make_interval(hours => coalesce(nullif(app.config_value('invitation_ttl_hours'), '')::integer, 72));
  insert into public.invitations (member_id, invited_email_normalized, token_hash, expires_at, created_by)
  values (p_member, v_email, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_expires, auth.uid())
  returning id into v_id;
  perform app.audit('invitation.create', 'invitation', v_id, 'SUCCESS', null, jsonb_build_object('member_id', p_member));
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_expires);
end;
$$;

-- ── E3: revoking an already-revoked grant reported a stale version (the revoke bumped it);
--        report "already revoked" first.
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
  if v_row.revoked_at is not null then raise exception 'สิทธิ์นี้ถูกเพิกถอนแล้ว' using errcode = 'KK409'; end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  update public.user_role_grants set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = p_reason where id = p_grant;
  perform app.assert_super_admin_remains();
  perform app.audit('role.revoke', 'user_role_grant', p_grant, 'SUCCESS', p_reason,
    jsonb_build_object('user_id', v_row.user_id), v_row.term_id, v_row.department_id);
end;
$$;
