-- Phase 1 · 008 — application identity and RBAC.
-- auth.users belongs to Supabase Auth and is never recreated here.

create table public.user_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  member_id uuid unique references public.members (id) on delete restrict,
  email_normalized text check (email_normalized = lower(btrim(email_normalized)) and char_length(email_normalized) <= 320),
  status text not null default 'PENDING' check (status in ('PENDING', 'ACTIVE', 'BLOCKED', 'REVOKED')),
  verified_at timestamptz,
  is_bootstrap_operator boolean not null default false,
  status_reason text check (char_length(status_reason) <= 500),
  last_seen_at timestamptz,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_account_active_linked check (
    status <> 'ACTIVE' or is_bootstrap_operator or (member_id is not null and verified_at is not null)
  )
);
create index user_accounts_status_idx on public.user_accounts (status);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z_]{3,40}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  description text check (char_length(description) <= 1000),
  is_system boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z]+(\.[a-z]+){1,3}$'),
  description text not null check (char_length(description) between 1 and 500),
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete restrict,
  permission_id uuid not null references public.permissions (id) on delete restrict,
  -- How the grant's scope applies to this capability (ADR-006):
  --   GRANT     use the grant's own scope (ORGANIZATION / TERM / DEPARTMENT)
  --   SELF      only the actor's own member record
  --   INTERNAL  internal safe projection (directory, org chart) — not full records
  --   AGGREGATE safe aggregates only (dashboard counts), never row-level data
  scope_rule text not null default 'GRANT' check (scope_rule in ('GRANT', 'SELF', 'INTERNAL', 'AGGREGATE')),
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

create table public.user_role_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_accounts (user_id) on delete restrict,
  role_id uuid not null references public.roles (id) on delete restrict,
  scope_type text not null check (scope_type in ('ORGANIZATION', 'TERM', 'DEPARTMENT')),
  term_id uuid references public.academic_terms (id) on delete restrict,
  department_id uuid references public.departments (id) on delete restrict,
  appointment_id uuid references public.member_appointments (id) on delete restrict,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  granted_by uuid references auth.users (id) on delete set null,
  revoked_by uuid references auth.users (id) on delete set null,
  reason text not null check (app.is_clean_text(reason, 500)),
  revoke_reason text check (char_length(revoke_reason) <= 500),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_role_grant_scope check (
    (scope_type = 'ORGANIZATION' and term_id is null and department_id is null) or
    (scope_type = 'TERM' and term_id is not null and department_id is null) or
    (scope_type = 'DEPARTMENT' and term_id is not null and department_id is not null)
  ),
  constraint chk_grant_expiry check (expires_at is null or starts_at < expires_at)
);
create index user_role_grants_user_idx on public.user_role_grants (user_id, revoked_at, starts_at, expires_at);
create index user_role_grants_term_idx on public.user_role_grants (term_id);
create index user_role_grants_department_idx on public.user_role_grants (department_id);
create index user_role_grants_appointment_idx on public.user_role_grants (appointment_id);
-- One live grant per (user, role, scope). Null-safe via coalesce.
create unique index uq_user_role_grants_live on public.user_role_grants (
  user_id, role_id, scope_type,
  coalesce(term_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid)
) where revoked_at is null;

create trigger user_accounts_touch before update on public.user_accounts
  for each row execute function app.tg_touch_updated_at();
create trigger user_accounts_version before update on public.user_accounts
  for each row execute function app.tg_bump_version();
create trigger roles_touch before update on public.roles
  for each row execute function app.tg_touch_updated_at();
create trigger roles_code before update of code on public.roles
  for each row execute function app.tg_immutable_code();
create trigger user_role_grants_touch before update on public.user_role_grants
  for each row execute function app.tg_touch_updated_at();
create trigger user_role_grants_version before update on public.user_role_grants
  for each row execute function app.tg_bump_version();

-- Role ↔ scope compatibility and appointment binding, enforced for every writer.
create or replace function app.tg_grant_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_role text;
  v_member uuid;
  v_appt public.member_appointments%rowtype;
  v_tier text;
  v_dept uuid;
begin
  if tg_op = 'UPDATE' then
    if old.revoked_at is not null then
      raise exception 'สิทธิ์ที่ถูกเพิกถอนแล้วแก้ไขหรือเปิดใช้ใหม่ไม่ได้ ให้สร้างรายการใหม่' using errcode = 'KK422';
    end if;
    if (new.user_id, new.role_id, new.scope_type, new.term_id, new.department_id, new.appointment_id, new.starts_at, new.granted_by, new.reason)
       is distinct from
       (old.user_id, old.role_id, old.scope_type, old.term_id, old.department_id, old.appointment_id, old.starts_at, old.granted_by, old.reason) then
      raise exception 'แก้ไขขอบเขตสิทธิ์โดยตรงไม่ได้ ให้เพิกถอนแล้วสร้างใหม่' using errcode = 'KK422';
    end if;
    return new;
  end if;

  select code into v_role from public.roles where id = new.role_id and is_active;
  if v_role is null then
    raise exception 'ไม่พบบทบาทที่เปิดใช้งาน' using errcode = 'KK422';
  end if;

  if v_role in ('SUPER_ADMIN', 'MEMBER_ADMIN', 'ALUMNI') then
    if new.scope_type <> 'ORGANIZATION' or new.appointment_id is not null then
      raise exception 'บทบาท % ต้องเป็นขอบเขตองค์กร (ORGANIZATION) และไม่ผูกตำแหน่ง', v_role using errcode = 'KK422';
    end if;
    return new;
  end if;

  if v_role = 'DEPARTMENT_HEAD' and new.scope_type <> 'DEPARTMENT' then
    raise exception 'DEPARTMENT_HEAD ต้องเป็นขอบเขตฝ่าย (DEPARTMENT)' using errcode = 'KK422';
  end if;
  if v_role in ('EXECUTIVE', 'CORE_MEMBER', 'ADVISOR') and new.scope_type <> 'TERM' then
    raise exception 'บทบาท % ต้องเป็นขอบเขตวาระ (TERM)', v_role using errcode = 'KK422';
  end if;
  if new.appointment_id is null then
    raise exception 'บทบาท % ต้องผูกกับตำแหน่ง (appointment) ที่ได้รับการแต่งตั้ง', v_role using errcode = 'KK422';
  end if;

  select member_id into v_member from public.user_accounts where user_id = new.user_id;
  select * into v_appt from public.member_appointments where id = new.appointment_id;
  select tier, department_id into v_tier, v_dept from public.positions where id = v_appt.position_id;

  if v_member is null or v_appt.member_id is distinct from v_member then
    raise exception 'ตำแหน่งที่ผูกไม่ใช่ของสมาชิกที่เชื่อมกับบัญชีนี้' using errcode = 'KK422';
  end if;
  if v_appt.term_id is distinct from new.term_id then
    raise exception 'ตำแหน่งที่ผูกต้องอยู่ในวาระเดียวกับขอบเขตสิทธิ์' using errcode = 'KK422';
  end if;
  if v_appt.status not in ('PLANNED', 'ACTIVE') then
    raise exception 'ตำแหน่งที่ผูกสิ้นสุดหรือถูกยกเลิกแล้ว' using errcode = 'KK422';
  end if;
  if (v_role = 'EXECUTIVE' and v_tier <> 'EXECUTIVE')
     or (v_role = 'DEPARTMENT_HEAD' and (v_tier <> 'HEAD' or v_dept is distinct from new.department_id))
     or (v_role = 'ADVISOR' and v_tier <> 'ADVISOR')
     or (v_role = 'CORE_MEMBER' and v_tier not in ('EXECUTIVE', 'HEAD', 'DEPUTY_HEAD', 'SENIOR_ASSOCIATE', 'ASSOCIATE')) then
    raise exception 'ระดับตำแหน่ง (%) ไม่มีสิทธิ์รับบทบาท %', v_tier, v_role using errcode = 'KK422';
  end if;
  return new;
end;
$$;
create trigger user_role_grants_rules before insert or update on public.user_role_grants
  for each row execute function app.tg_grant_rules();
