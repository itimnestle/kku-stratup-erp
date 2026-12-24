-- Phase 1 · 012 — terms, appointments, invitations, accounts, role grants, master data,
-- imports. Every function: actor from auth.uid(), explicit permission check, row locks in a
-- fixed order (advisory term lock → rows), audit in the same transaction.

-- ── Shared: grant lifecycle tied to appointments ──
create or replace function app.revoke_appointment_grants(p_appointment uuid, p_reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.user_role_grants
    set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left(p_reason, 500)
  where appointment_id = p_appointment and revoked_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Baseline CORE_MEMBER / ADVISOR grant for a linked member's ACTIVE primary appointment.
-- Never an elevated role; EXECUTIVE / DEPARTMENT_HEAD / admin roles need an explicit grant.
create or replace function app.ensure_baseline_grant(p_appointment uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.member_appointments%rowtype;
  v_user uuid;
  v_tier text;
  v_role uuid;
  v_id uuid;
begin
  select * into v_appt from public.member_appointments where id = p_appointment;
  if v_appt.status <> 'ACTIVE' or not v_appt.is_primary then return null; end if;
  select user_id into v_user from public.user_accounts where member_id = v_appt.member_id and status = 'ACTIVE';
  if v_user is null then return null; end if;
  select tier into v_tier from public.positions where id = v_appt.position_id;
  select id into v_role from public.roles
    where code = case when v_tier = 'ADVISOR' then 'ADVISOR' else 'CORE_MEMBER' end;
  insert into public.user_role_grants (user_id, role_id, scope_type, term_id, appointment_id, granted_by, reason)
  values (v_user, v_role, 'TERM', v_appt.term_id, v_appt.id, auth.uid(), 'สิทธิ์พื้นฐานจากการแต่งตั้งตำแหน่งหลัก')
  on conflict do nothing
  returning id into v_id;
  if v_id is not null then
    perform app.audit('role.grant.baseline', 'user_role_grant', v_id, 'SUCCESS', null,
      jsonb_build_object('user_id', v_user, 'appointment_id', v_appt.id), v_appt.term_id);
  end if;
  return v_id;
end;
$$;

-- ── Terms ──
create or replace function app.create_term(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('terms.manage') then perform app.deny(); end if;
  insert into public.academic_terms (code, name_th, name_en, starts_on, ends_on, created_by)
  values (app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'),
          app.jt(p, 'starts_on')::date, app.jt(p, 'ends_on')::date, auth.uid())
  returning id into v_id;
  perform app.audit('term.create', 'academic_term', v_id, 'SUCCESS', null, '{}'::jsonb, v_id);
  return v_id;
end;
$$;

create or replace function app.update_term(p_term uuid, p_version bigint, p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_row public.academic_terms%rowtype; v_version bigint;
begin
  perform app.require_account();
  if not app.has_org_perm('terms.manage') then perform app.deny(); end if;
  select * into v_row from public.academic_terms where id = p_term for update;
  if not found then perform app.not_found(); end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  if (p ? 'starts_on' or p ? 'ends_on') and v_row.status <> 'DRAFT' then
    raise exception 'แก้ช่วงวันที่ได้เฉพาะวาระสถานะ DRAFT' using errcode = 'KK422';
  end if;
  update public.academic_terms set
    name_th = case when p ? 'name_th' then app.jt(p, 'name_th') else name_th end,
    name_en = case when p ? 'name_en' then app.jt(p, 'name_en') else name_en end,
    starts_on = case when p ? 'starts_on' then app.jt(p, 'starts_on')::date else starts_on end,
    ends_on = case when p ? 'ends_on' then app.jt(p, 'ends_on')::date else ends_on end
  where id = p_term returning version into v_version;
  if exists (select 1 from public.member_appointments a join public.academic_terms t on t.id = a.term_id
             where a.term_id = p_term and (a.starts_on < t.starts_on or a.ends_on > t.ends_on)) then
    raise exception 'มีการแต่งตั้งที่อยู่นอกช่วงวันที่ใหม่' using errcode = 'KK422';
  end if;
  perform app.audit('term.update', 'academic_term', p_term, 'SUCCESS', null, jsonb_build_object('fields', app.jkeys(p)), p_term);
  return v_version;
end;
$$;

create or replace function app.activate_term(p_term uuid, p_version bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_row public.academic_terms%rowtype; v_version bigint;
begin
  perform app.require_account();
  if not app.has_org_perm('terms.manage') then perform app.deny(); end if;
  perform pg_advisory_xact_lock(hashtextextended('terms', 0));
  select * into v_row from public.academic_terms where id = p_term for update;
  if not found then perform app.not_found(); end if;
  if v_row.version <> p_version then perform app.stale(); end if;
  if v_row.status <> 'DRAFT' then
    raise exception 'เปิดใช้ได้เฉพาะวาระสถานะ DRAFT' using errcode = 'KK422';
  end if;
  if exists (select 1 from public.academic_terms where status = 'CURRENT') then
    raise exception 'มีวาระปัจจุบันอยู่แล้ว ปิดวาระเดิมก่อน' using errcode = 'KK409';
  end if;
  if not (app.today() >= v_row.starts_on and app.today() < v_row.ends_on) then
    raise exception 'วันนี้ไม่อยู่ในช่วงของวาระนี้ จึงตั้งเป็นวาระปัจจุบันไม่ได้' using errcode = 'KK422';
  end if;
  update public.academic_terms set status = 'CURRENT' where id = p_term returning version into v_version;
  perform app.audit('term.activate', 'academic_term', p_term, 'SUCCESS', null, '{}'::jsonb, p_term);
  return v_version;
end;
$$;

create or replace function app.close_term(p_term uuid, p_version bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.academic_terms%rowtype;
  v_closed integer; v_cancelled integer; v_revoked integer;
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

  update public.member_appointments set status = 'CANCELLED', ended_reason = left('ปิดวาระ: ' || p_reason, 500)
  where term_id = p_term and status = 'PLANNED';
  get diagnostics v_cancelled = row_count;
  update public.member_appointments
    set status = 'CLOSED', ended_reason = left('ปิดวาระ: ' || p_reason, 500),
        ends_on = greatest(starts_on + 1, least(ends_on, app.today() + 1))
  where term_id = p_term and status = 'ACTIVE';
  get diagnostics v_closed = row_count;
  update public.user_role_grants
    set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left('ปิดวาระ: ' || p_reason, 500)
  where term_id = p_term and revoked_at is null;
  get diagnostics v_revoked = row_count;
  update public.academic_terms set status = 'CLOSED', closed_at = now() where id = p_term;

  perform app.audit('term.close', 'academic_term', p_term, 'SUCCESS', p_reason,
    jsonb_build_object('appointments_closed', v_closed, 'appointments_cancelled', v_cancelled, 'grants_revoked', v_revoked), p_term);
  return jsonb_build_object('appointments_closed', v_closed, 'appointments_cancelled', v_cancelled, 'grants_revoked', v_revoked);
end;
$$;

-- A DRAFT term with no history may be withdrawn (explicit cancellation policy).
create or replace function app.delete_draft_term(p_term uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_account();
  if not app.has_org_perm('terms.manage') then perform app.deny(); end if;
  if exists (select 1 from public.member_appointments where term_id = p_term)
     or exists (select 1 from public.user_role_grants where term_id = p_term) then
    raise exception 'วาระนี้มีประวัติแล้ว ลบไม่ได้' using errcode = 'KK409';
  end if;
  delete from public.academic_terms where id = p_term and status = 'DRAFT';
  if not found then raise exception 'ลบได้เฉพาะวาระสถานะ DRAFT' using errcode = 'KK422'; end if;
  perform app.audit('term.delete_draft', 'academic_term', p_term, 'SUCCESS');
end;
$$;

-- ── Appointments ──
create or replace function app.appointment_guard(p_appointment uuid, p_version bigint)
returns public.member_appointments
language plpgsql security definer set search_path = '' as $$
declare v_row public.member_appointments%rowtype; v_term uuid;
begin
  perform app.require_account();
  select term_id into v_term from public.member_appointments where id = p_appointment;
  if v_term is null then perform app.not_found(); end if;
  perform pg_advisory_xact_lock(hashtextextended('appointments:' || v_term::text, 0));
  select * into v_row from public.member_appointments where id = p_appointment for update;
  if not app.has_term_perm('appointments.manage', v_row.term_id) then perform app.deny(); end if;
  if p_version is not null and v_row.version <> p_version then perform app.stale(); end if;
  return v_row;
end;
$$;

create or replace function app.create_appointment(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_term uuid := app.jt(p, 'term_id')::uuid;
  v_status text;
  v_activate boolean := coalesce((p ->> 'activate')::boolean, false);
  v_id uuid;
  v_dept uuid;
begin
  perform app.require_account();
  if v_term is null or not exists (select 1 from public.academic_terms where id = v_term) then perform app.not_found(); end if;
  if not app.has_term_perm('appointments.manage', v_term) then perform app.deny(); end if;
  if v_activate and (select status from public.academic_terms where id = v_term) <> 'CURRENT' then
    raise exception 'อนุมัติให้มีผล (ACTIVE) ได้เฉพาะวาระปัจจุบัน — บันทึกเป็น PLANNED แทน' using errcode = 'KK422';
  end if;
  v_status := case when v_activate then 'ACTIVE' else 'PLANNED' end;
  insert into public.member_appointments (member_id, term_id, position_id, reports_to_appointment_id, starts_on, ends_on,
                                          status, is_primary, appointment_note, appointed_by)
  values (app.jt(p, 'member_id')::uuid, v_term, app.jt(p, 'position_id')::uuid, app.jt(p, 'reports_to_appointment_id')::uuid,
          app.jt(p, 'starts_on')::date, app.jt(p, 'ends_on')::date, v_status,
          coalesce((p ->> 'is_primary')::boolean, true), app.jt(p, 'appointment_note'), auth.uid())
  returning id into v_id;
  select department_id into v_dept from public.positions where id = app.jt(p, 'position_id')::uuid;
  perform app.audit('appointment.create', 'member_appointment', v_id, 'SUCCESS', null,
    jsonb_build_object('member_id', app.jt(p, 'member_id'), 'position_id', app.jt(p, 'position_id'), 'status', v_status), v_term, v_dept);
  if v_activate then perform app.ensure_baseline_grant(v_id); end if;
  return v_id;
end;
$$;

create or replace function app.activate_appointment(p_appointment uuid, p_version bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_row public.member_appointments%rowtype; v_version bigint;
begin
  v_row := app.appointment_guard(p_appointment, p_version);
  if v_row.status <> 'PLANNED' then raise exception 'อนุมัติได้เฉพาะรายการสถานะ PLANNED' using errcode = 'KK422'; end if;
  if (select status from public.academic_terms where id = v_row.term_id) <> 'CURRENT' then
    raise exception 'อนุมัติได้เมื่อวาระนี้เป็นวาระปัจจุบันแล้ว' using errcode = 'KK422';
  end if;
  update public.member_appointments set status = 'ACTIVE' where id = p_appointment returning version into v_version;
  perform app.audit('appointment.activate', 'member_appointment', p_appointment, 'SUCCESS', null, '{}'::jsonb, v_row.term_id);
  perform app.ensure_baseline_grant(p_appointment);
  return v_version;
end;
$$;

create or replace function app.end_appointment(p_appointment uuid, p_version bigint, p_ends_on date, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row public.member_appointments%rowtype; v_revoked integer;
begin
  v_row := app.appointment_guard(p_appointment, p_version);
  if v_row.status <> 'ACTIVE' then raise exception 'สิ้นสุดได้เฉพาะตำแหน่งที่มีผลอยู่ (ACTIVE)' using errcode = 'KK422'; end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  if p_ends_on is null or p_ends_on <= v_row.starts_on or p_ends_on > v_row.ends_on then
    raise exception 'วันสิ้นสุดต้องอยู่หลังวันเริ่มและไม่เกินวันสิ้นสุดเดิม' using errcode = 'KK422';
  end if;
  update public.member_appointments set status = 'CLOSED', ends_on = p_ends_on, ended_reason = p_reason where id = p_appointment;
  v_revoked := app.revoke_appointment_grants(p_appointment, 'สิ้นสุดตำแหน่ง: ' || p_reason);
  perform app.audit('appointment.end', 'member_appointment', p_appointment, 'SUCCESS', p_reason,
    jsonb_build_object('ends_on', p_ends_on, 'grants_revoked', v_revoked), v_row.term_id);
  return jsonb_build_object('grants_revoked', v_revoked);
end;
$$;

create or replace function app.cancel_appointment(p_appointment uuid, p_version bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row public.member_appointments%rowtype; v_revoked integer; v_detached integer;
begin
  v_row := app.appointment_guard(p_appointment, p_version);
  if v_row.status not in ('PLANNED', 'ACTIVE') then raise exception 'ยกเลิกได้เฉพาะรายการ PLANNED หรือ ACTIVE' using errcode = 'KK422'; end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  update public.member_appointments set reports_to_appointment_id = null
  where reports_to_appointment_id = p_appointment;
  get diagnostics v_detached = row_count;
  update public.member_appointments set status = 'CANCELLED', ended_reason = p_reason where id = p_appointment;
  v_revoked := app.revoke_appointment_grants(p_appointment, 'ยกเลิกตำแหน่ง: ' || p_reason);
  perform app.audit('appointment.cancel', 'member_appointment', p_appointment, 'SUCCESS', p_reason,
    jsonb_build_object('grants_revoked', v_revoked, 'reports_detached', v_detached), v_row.term_id);
  return jsonb_build_object('grants_revoked', v_revoked, 'reports_detached', v_detached);
end;
$$;

-- Transfer / promote: close the old seat at the effective date and open the new one, atomically.
create or replace function app.transfer_appointment(p_appointment uuid, p_version bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.member_appointments%rowtype;
  v_eff date := app.jt(p, 'effective_on')::date;
  v_reason text := app.jt(p, 'reason');
  v_new uuid;
  v_revoked integer;
  v_affected integer;
  v_dept uuid;
begin
  v_row := app.appointment_guard(p_appointment, p_version);
  if v_row.status <> 'ACTIVE' then raise exception 'ย้าย/เลื่อนได้เฉพาะตำแหน่งที่มีผลอยู่ (ACTIVE)' using errcode = 'KK422'; end if;
  if not app.is_clean_text(v_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  if v_eff is null or v_eff <= v_row.starts_on or v_eff >= v_row.ends_on then
    raise exception 'วันที่มีผลต้องอยู่ระหว่างวันเริ่มและวันสิ้นสุดของตำแหน่งเดิม' using errcode = 'KK422';
  end if;
  if app.jt(p, 'position_id')::uuid = v_row.position_id then
    raise exception 'ตำแหน่งใหม่ต้องต่างจากตำแหน่งเดิม' using errcode = 'KK422';
  end if;

  update public.member_appointments set status = 'CLOSED', ends_on = v_eff, ended_reason = left('ย้าย/เลื่อนตำแหน่ง: ' || v_reason, 500)
  where id = p_appointment;
  v_revoked := app.revoke_appointment_grants(p_appointment, 'ย้าย/เลื่อนตำแหน่ง: ' || v_reason);

  insert into public.member_appointments (member_id, term_id, position_id, reports_to_appointment_id, starts_on, ends_on,
                                          status, is_primary, appointment_note, appointed_by)
  values (v_row.member_id, v_row.term_id, app.jt(p, 'position_id')::uuid, app.jt(p, 'reports_to_appointment_id')::uuid,
          v_eff, v_row.ends_on, 'ACTIVE', v_row.is_primary, left('ย้ายจากตำแหน่งเดิม: ' || v_reason, 1000), auth.uid())
  returning id into v_new;

  select count(*) into v_affected from public.member_appointments
  where reports_to_appointment_id = p_appointment and status in ('PLANNED', 'ACTIVE') and ends_on > v_eff;

  select department_id into v_dept from public.positions where id = app.jt(p, 'position_id')::uuid;
  perform app.audit('appointment.transfer', 'member_appointment', v_new, 'SUCCESS', v_reason,
    jsonb_build_object('from_appointment', p_appointment, 'effective_on', v_eff, 'grants_revoked', v_revoked,
                       'subordinates_to_review', v_affected), v_row.term_id, v_dept);
  perform app.ensure_baseline_grant(v_new);
  return jsonb_build_object('old_id', p_appointment, 'new_id', v_new, 'grants_revoked', v_revoked, 'subordinates_to_review', v_affected);
end;
$$;

create or replace function app.set_reports_to(p_appointment uuid, p_version bigint, p_reports_to uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_row public.member_appointments%rowtype; v_version bigint;
begin
  v_row := app.appointment_guard(p_appointment, p_version);
  if v_row.status not in ('PLANNED', 'ACTIVE') then raise exception 'แก้สายรายงานได้เฉพาะตำแหน่งที่ยังไม่สิ้นสุด' using errcode = 'KK422'; end if;
  update public.member_appointments set reports_to_appointment_id = p_reports_to where id = p_appointment
  returning version into v_version;
  perform app.audit('appointment.reports_to', 'member_appointment', p_appointment, 'SUCCESS', null,
    jsonb_build_object('reports_to', p_reports_to), v_row.term_id);
  return v_version;
end;
$$;

-- ── Accounts and invitations ──
create or replace function app.jwt_email() returns text
language sql stable set search_path = '' as $$
  select lower(btrim(auth.jwt() ->> 'email'))
$$;

create or replace function app.jwt_email_verified() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'email_verified')::boolean,
                  (auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean, false)
$$;

-- Called at sign-in. Creates a PENDING account only for a verified email on the allowlisted
-- domains or with a live invitation. Never links a member and never grants anything.
create or replace function app.ensure_user_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text := app.jwt_email();
  v_row public.user_accounts%rowtype;
  v_domains text[];
  v_allowed boolean;
begin
  if v_uid is null then perform app.deny('ต้องเข้าสู่ระบบ'); end if;
  select * into v_row from public.user_accounts where user_id = v_uid;
  if found then
    update public.user_accounts set last_seen_at = now() where user_id = v_uid
      and (last_seen_at is null or last_seen_at < now() - interval '5 minutes');
    return jsonb_build_object('status', v_row.status, 'linked', v_row.member_id is not null);
  end if;
  if v_email is null or not app.jwt_email_verified() then
    return jsonb_build_object('status', 'DENIED', 'reason', 'EMAIL_NOT_VERIFIED');
  end if;
  v_domains := string_to_array(replace(lower(coalesce(app.config_value('allowed_email_domains'), '')), ' ', ''), ',');
  v_allowed := split_part(v_email, '@', 2) = any (v_domains)
    or exists (select 1 from public.invitations where invited_email_normalized = v_email and status = 'PENDING' and expires_at > now());
  if not v_allowed then
    return jsonb_build_object('status', 'DENIED', 'reason', 'NOT_INVITED');
  end if;
  insert into public.user_accounts (user_id, email_normalized, status) values (v_uid, v_email, 'PENDING')
  on conflict (user_id) do nothing;
  perform app.audit('account.create_pending', 'user_account', v_uid, 'SUCCESS');
  return jsonb_build_object('status', 'PENDING', 'linked', false);
end;
$$;

create or replace function app.create_invitation(p_member uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_token text;
  v_id uuid;
  v_expires timestamptz;
  v_status text;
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

  update public.invitations set status = 'REVOKED', revoked_at = now()
  where member_id = p_member and status = 'PENDING';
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

create or replace function app.revoke_invitation(p_invitation uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_account();
  if not app.has_org_perm('invitations.manage') then perform app.deny(); end if;
  update public.invitations set status = 'REVOKED', revoked_at = now()
  where id = p_invitation and status = 'PENDING';
  if not found then raise exception 'ยกเลิกได้เฉพาะคำเชิญที่ยังรอตอบรับ' using errcode = 'KK422'; end if;
  perform app.audit('invitation.revoke', 'invitation', p_invitation, 'SUCCESS', p_reason);
end;
$$;

create or replace function app.accept_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text := app.jwt_email();
  v_inv public.invitations%rowtype;
  v_member public.members%rowtype;
  v_acct public.user_accounts%rowtype;
  a record;
begin
  if v_uid is null then perform app.deny('ต้องเข้าสู่ระบบ'); end if;
  if v_email is null or not app.jwt_email_verified() then perform app.deny('ต้องใช้อีเมลที่ยืนยันแล้ว'); end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'คำเชิญไม่ถูกต้องหรือหมดอายุ' using errcode = 'KK404';
  end if;

  select * into v_inv from public.invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found or v_inv.status <> 'PENDING' or v_inv.expires_at <= now() then
    raise exception 'คำเชิญไม่ถูกต้อง ถูกใช้แล้ว หรือหมดอายุ' using errcode = 'KK404';
  end if;
  if v_inv.invited_email_normalized <> v_email then
    raise exception 'คำเชิญนี้ออกให้อีเมลอื่น กรุณาเข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ' using errcode = '42501';
  end if;

  select * into v_member from public.members where id = v_inv.member_id for update;
  if v_member.status not in ('ACTIVE', 'ALUMNI') then
    raise exception 'สถานะสมาชิกไม่อนุญาตให้เปิดบัญชี' using errcode = 'KK422';
  end if;
  if exists (select 1 from public.user_accounts where member_id = v_member.id and user_id <> v_uid) then
    raise exception 'สมาชิกนี้เชื่อมกับบัญชีอื่นแล้ว' using errcode = 'KK409';
  end if;

  select * into v_acct from public.user_accounts where user_id = v_uid for update;
  if found then
    if v_acct.status in ('BLOCKED', 'REVOKED') then perform app.deny('บัญชีนี้ถูกระงับ'); end if;
    if v_acct.member_id is not null and v_acct.member_id <> v_member.id then
      raise exception 'บัญชีนี้เชื่อมกับสมาชิกคนอื่นแล้ว' using errcode = 'KK409';
    end if;
    update public.user_accounts
      set member_id = v_member.id, email_normalized = v_email, status = 'ACTIVE', verified_at = now(), status_reason = null
    where user_id = v_uid;
  else
    insert into public.user_accounts (user_id, member_id, email_normalized, status, verified_at)
    values (v_uid, v_member.id, v_email, 'ACTIVE', now());
  end if;

  update public.invitations set status = 'ACCEPTED', accepted_at = now(), accepted_by = v_uid where id = v_inv.id;

  -- Baseline only: CORE_MEMBER / ADVISOR from an ACTIVE primary seat, or ALUMNI by status.
  for a in select ma.id from public.member_appointments ma
           join public.academic_terms t on t.id = ma.term_id and t.status = 'CURRENT'
           where ma.member_id = v_member.id and ma.status = 'ACTIVE' and ma.is_primary loop
    perform app.ensure_baseline_grant(a.id);
  end loop;
  if v_member.status = 'ALUMNI' then
    insert into public.user_role_grants (user_id, role_id, scope_type, granted_by, reason)
    select v_uid, r.id, 'ORGANIZATION', null, 'สิทธิ์ศิษย์เก่า (เฉพาะข้อมูลตนเอง) จากคำเชิญ'
    from public.roles r where r.code = 'ALUMNI'
    on conflict do nothing;
  end if;

  perform app.audit('invitation.accept', 'invitation', v_inv.id, 'SUCCESS', null, jsonb_build_object('member_id', v_member.id));
  return jsonb_build_object('member_id', v_member.id, 'status', 'ACTIVE');
end;
$$;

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

-- Controlled manual link (e.g. invitation email differs). Admin verifies identity offline.
create or replace function app.link_account(p_user uuid, p_member uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_acct public.user_accounts%rowtype; a record;
begin
  perform app.require_account();
  if not app.has_org_perm('accounts.manage') then perform app.deny(); end if;
  if p_user = auth.uid() then perform app.deny('เชื่อมบัญชีของตนเองไม่ได้'); end if;
  if not app.is_clean_text(p_reason, 500) then raise exception 'กรุณาระบุเหตุผล' using errcode = 'KK400'; end if;
  select * into v_acct from public.user_accounts where user_id = p_user for update;
  if not found then perform app.not_found(); end if;
  if v_acct.member_id is not null then raise exception 'บัญชีนี้เชื่อมกับสมาชิกแล้ว' using errcode = 'KK409'; end if;
  if v_acct.status in ('BLOCKED', 'REVOKED') then raise exception 'บัญชีนี้ถูกระงับอยู่' using errcode = 'KK422'; end if;
  perform 1 from public.members where id = p_member and status in ('ACTIVE', 'ALUMNI') for update;
  if not found then raise exception 'ไม่พบสมาชิก หรือสถานะไม่อนุญาต' using errcode = 'KK422'; end if;
  if exists (select 1 from public.user_accounts where member_id = p_member) then
    raise exception 'สมาชิกนี้เชื่อมกับบัญชีอื่นแล้ว' using errcode = 'KK409';
  end if;
  update public.user_accounts set member_id = p_member, status = 'ACTIVE', verified_at = now(), status_reason = p_reason
  where user_id = p_user;
  for a in select ma.id from public.member_appointments ma
           join public.academic_terms t on t.id = ma.term_id and t.status = 'CURRENT'
           where ma.member_id = p_member and ma.status = 'ACTIVE' and ma.is_primary loop
    perform app.ensure_baseline_grant(a.id);
  end loop;
  perform app.audit('account.link', 'user_account', p_user, 'SUCCESS', p_reason, jsonb_build_object('member_id', p_member));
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

-- ── Role grants ──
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

-- ── Master data ──
create or replace function app.save_faculty(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.jt(p, 'id')::uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('academics.manage') then perform app.deny(); end if;
  if v_id is null then
    insert into public.faculties (code, name_th, name_en, sort_order, is_active)
    values (app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'), coalesce(app.jt(p, 'sort_order')::integer, 0),
            coalesce((p ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.faculties set name_th = app.jt(p, 'name_th'), name_en = app.jt(p, 'name_en'),
      sort_order = coalesce(app.jt(p, 'sort_order')::integer, sort_order), is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_id;
    if not found then perform app.not_found(); end if;
  end if;
  perform app.audit('masterdata.save', 'faculty', v_id, 'SUCCESS');
  return v_id;
end;
$$;

create or replace function app.save_major(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.jt(p, 'id')::uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('academics.manage') then perform app.deny(); end if;
  if v_id is null then
    insert into public.majors (faculty_id, code, name_th, name_en, degree_level, sort_order, is_active)
    values (app.jt(p, 'faculty_id')::uuid, app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'), app.jt(p, 'degree_level'),
            coalesce(app.jt(p, 'sort_order')::integer, 0), coalesce((p ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.majors set name_th = app.jt(p, 'name_th'), name_en = app.jt(p, 'name_en'), degree_level = app.jt(p, 'degree_level'),
      sort_order = coalesce(app.jt(p, 'sort_order')::integer, sort_order), is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_id;
    if not found then perform app.not_found(); end if;
  end if;
  perform app.audit('masterdata.save', 'major', v_id, 'SUCCESS');
  return v_id;
end;
$$;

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
      description_th = app.jt(p, 'description_th'), description_en = app.jt(p, 'description_en'),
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
      description_th = app.jt(p, 'description_th'), description_en = app.jt(p, 'description_en'),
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

create or replace function app.save_skill_category(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.jt(p, 'id')::uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('skills.catalog.manage') then perform app.deny(); end if;
  if v_id is null then
    insert into public.skill_categories (code, name_th, name_en, sort_order, is_active)
    values (app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'), coalesce(app.jt(p, 'sort_order')::integer, 0),
            coalesce((p ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.skill_categories set name_th = app.jt(p, 'name_th'), name_en = app.jt(p, 'name_en'),
      sort_order = coalesce(app.jt(p, 'sort_order')::integer, sort_order), is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_id;
    if not found then perform app.not_found(); end if;
  end if;
  perform app.audit('masterdata.save', 'skill_category', v_id, 'SUCCESS');
  return v_id;
end;
$$;

create or replace function app.save_skill(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.jt(p, 'id')::uuid;
begin
  perform app.require_account();
  if not app.has_org_perm('skills.catalog.manage') then perform app.deny(); end if;
  if v_id is null then
    insert into public.skills (category_id, code, name_th, name_en, description, is_active)
    values (app.jt(p, 'category_id')::uuid, app.jt(p, 'code'), app.jt(p, 'name_th'), app.jt(p, 'name_en'), app.jt(p, 'description'),
            coalesce((p ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.skills set category_id = coalesce(app.jt(p, 'category_id')::uuid, category_id),
      name_th = app.jt(p, 'name_th'), name_en = app.jt(p, 'name_en'), description = app.jt(p, 'description'),
      is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_id;
    if not found then perform app.not_found(); end if;
  end if;
  perform app.audit('masterdata.save', 'skill', v_id, 'SUCCESS');
  return v_id;
end;
$$;

-- ── Imports ──
create or replace function app.stage_import(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_job public.import_jobs%rowtype;
begin
  perform app.require_account();
  if not app.has_org_perm('imports.manage') then perform app.deny(); end if;
  -- Expired staging data never lingers.
  update public.import_jobs set status = 'EXPIRED', staged_rows = null
  where status in ('VALIDATED', 'COMMITTING') and expires_at <= now();

  select * into v_job from public.import_jobs
  where initiated_by = auth.uid() and idempotency_key = app.jt(p, 'idempotency_key');
  if found then
    if v_job.file_sha256 <> app.jt(p, 'file_sha256') then
      raise exception 'idempotency key นี้ใช้กับไฟล์อื่นไปแล้ว' using errcode = 'KK409';
    end if;
    return jsonb_build_object('id', v_job.id, 'status', v_job.status, 'reused', true);
  end if;
  if jsonb_typeof(p -> 'rows') <> 'array' or jsonb_array_length(p -> 'rows') > 1000 then
    raise exception 'ข้อมูลนำเข้าไม่ถูกต้องหรือเกิน 1,000 แถว' using errcode = 'KK400';
  end if;
  insert into public.import_jobs (initiated_by, idempotency_key, file_sha256, mode, status, row_count, valid_count, error_count,
                                  summary, staged_rows, expires_at)
  values (auth.uid(), app.jt(p, 'idempotency_key'), app.jt(p, 'file_sha256'), app.jt(p, 'mode'), 'VALIDATED',
          (p ->> 'row_count')::integer, (p ->> 'valid_count')::integer, (p ->> 'error_count')::integer,
          coalesce(p -> 'summary', '{}'::jsonb), case when (p ->> 'error_count')::integer = 0 then p -> 'rows' end,
          now() + interval '30 minutes')
  returning * into v_job;
  perform app.audit('import.preview', 'import_job', v_job.id, 'SUCCESS', null,
    jsonb_build_object('mode', v_job.mode, 'rows', v_job.row_count, 'errors', v_job.error_count));
  return jsonb_build_object('id', v_job.id, 'status', v_job.status, 'reused', false);
end;
$$;

create or replace function app.commit_import(p_job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_job public.import_jobs%rowtype;
  r jsonb;
  v_member uuid;
  v_version bigint;
  v_created integer := 0;
  v_updated integer := 0;
begin
  perform app.require_account();
  if not app.has_org_perm('imports.manage') then perform app.deny(); end if;
  select * into v_job from public.import_jobs where id = p_job for update;
  if not found or v_job.initiated_by <> auth.uid() then perform app.not_found(); end if;
  if v_job.status = 'COMPLETED' then
    return jsonb_build_object('status', 'COMPLETED', 'repeated', true) || v_job.summary;
  end if;
  if v_job.status <> 'VALIDATED' then
    raise exception 'งานนำเข้านี้อยู่ในสถานะ % ยืนยันซ้ำไม่ได้', v_job.status using errcode = 'KK409';
  end if;
  if v_job.expires_at <= now() then
    raise exception 'ตัวอย่างข้อมูลหมดอายุแล้ว กรุณาอัปโหลดไฟล์ใหม่' using errcode = 'KK409';
  end if;
  if v_job.error_count > 0 or v_job.staged_rows is null then
    raise exception 'ไฟล์ยังมีข้อผิดพลาด แก้ไขก่อนยืนยัน' using errcode = 'KK422';
  end if;

  update public.import_jobs set status = 'COMMITTING' where id = p_job;
  for r in select * from jsonb_array_elements(v_job.staged_rows) loop
    if v_job.mode = 'CREATE_ONLY' then
      perform app.create_member(r);
      v_created := v_created + 1;
    else
      select id, version into v_member, v_version from public.members where member_code = app.jt(r, 'member_code');
      if v_member is null then
        raise exception 'ไม่พบ member_code ในโหมดปรับปรุง' using errcode = 'KK422';
      end if;
      if v_version <> (r ->> 'expected_version')::bigint then perform app.stale(); end if;
      perform app.update_member(v_member, v_version, r - 'member_code' - 'expected_version');
      v_updated := v_updated + 1;
    end if;
  end loop;

  update public.import_jobs set status = 'COMPLETED', committed_at = now(), staged_rows = null,
    summary = summary || jsonb_build_object('created', v_created, 'updated', v_updated)
  where id = p_job;
  perform app.audit('import.commit', 'import_job', p_job, 'SUCCESS', null,
    jsonb_build_object('mode', v_job.mode, 'created', v_created, 'updated', v_updated));
  return jsonb_build_object('status', 'COMPLETED', 'created', v_created, 'updated', v_updated, 'repeated', false);
end;
$$;

-- Called in a separate transaction after a failed commit (the failed one rolled back fully).
create or replace function app.fail_import(p_job uuid, p_error_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_account();
  update public.import_jobs
    set status = 'FAILED', staged_rows = null,
        summary = summary || jsonb_build_object('error_code', left(coalesce(p_error_code, 'UNKNOWN'), 40))
  where id = p_job and initiated_by = auth.uid() and status in ('VALIDATED', 'COMMITTING');
  perform app.audit('import.commit', 'import_job', p_job, 'FAILED', null, jsonb_build_object('error_code', left(p_error_code, 40)));
end;
$$;

-- Access to restricted data that is read (not written) still leaves a trail.
create or replace function app.log_access(p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_account();
  if p_action not in ('member.private.view', 'export.basic', 'export.sensitive', 'audit.export') then
    raise exception 'action ไม่อยู่ในรายการที่อนุญาต' using errcode = 'KK400';
  end if;
  perform app.audit(p_action, p_entity_type, p_entity_id, 'SUCCESS', null, coalesce(p_metadata, '{}'::jsonb));
end;
$$;
