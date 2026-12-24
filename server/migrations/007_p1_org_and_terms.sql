-- Phase 1 · 007 — academic terms and appointments.
-- Date ranges are half-open: [starts_on, ends_on). ends_on is the first day NOT covered.

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9_-]{2,30}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'CURRENT', 'CLOSED')),
  closed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_term_dates check (starts_on < ends_on),
  constraint chk_term_closed check ((status = 'CLOSED') = (closed_at is not null)),
  -- Default policy: term windows never overlap, whatever their status.
  constraint ex_term_overlap exclude using gist (daterange(starts_on, ends_on, '[)') with &&)
);
create unique index uq_academic_terms_current on public.academic_terms (status) where status = 'CURRENT';

create table public.member_appointments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  term_id uuid not null references public.academic_terms (id) on delete restrict,
  position_id uuid not null references public.positions (id) on delete restrict,
  reports_to_appointment_id uuid,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'PLANNED' check (status in ('PLANNED', 'ACTIVE', 'CLOSED', 'CANCELLED')),
  is_primary boolean not null default true,
  appointment_note text check (char_length(appointment_note) <= 1000),
  appointed_by uuid references auth.users (id) on delete set null,
  activated_at timestamptz,
  ended_reason text check (char_length(ended_reason) <= 500),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_appointment_term unique (id, term_id),
  constraint fk_reports_to_same_term foreign key (reports_to_appointment_id, term_id)
    references public.member_appointments (id, term_id) on delete restrict,
  constraint chk_reports_not_self check (reports_to_appointment_id is distinct from id),
  constraint chk_appointment_dates check (starts_on < ends_on),
  constraint chk_appointment_activated check (status not in ('ACTIVE', 'CLOSED') or activated_at is not null),
  constraint ex_member_position_period exclude using gist (
    member_id with =, term_id with =, position_id with =,
    daterange(starts_on, ends_on, '[)') with &&
  ) where (status <> 'CANCELLED'),
  constraint ex_member_primary_period exclude using gist (
    member_id with =, term_id with =,
    daterange(starts_on, ends_on, '[)') with &&
  ) where (is_primary and status <> 'CANCELLED')
);
create index member_appointments_term_position_idx on public.member_appointments (term_id, position_id, status);
create index member_appointments_member_idx on public.member_appointments (member_id, term_id, starts_on, ends_on);
create index member_appointments_reports_idx on public.member_appointments (reports_to_appointment_id);

create trigger academic_terms_touch before update on public.academic_terms
  for each row execute function app.tg_touch_updated_at();
create trigger academic_terms_version before update on public.academic_terms
  for each row execute function app.tg_bump_version();
create trigger member_appointments_touch before update on public.member_appointments
  for each row execute function app.tg_touch_updated_at();
create trigger member_appointments_version before update on public.member_appointments
  for each row execute function app.tg_bump_version();

-- Cross-row invariants that CHECK/EXCLUDE cannot express. All appointment writes in a term
-- take the same advisory lock first, so capacity and cycle checks cannot race.
create or replace function app.tg_appointment_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_term public.academic_terms%rowtype;
  v_pos public.positions%rowtype;
  v_member_status text;
  v_taken integer;
  v_sup public.member_appointments%rowtype;
  v_cycle boolean;
  v_core_changed boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('appointments:' || new.term_id::text, 0));

  select * into v_term from public.academic_terms where id = new.term_id;
  select * into v_pos from public.positions where id = new.position_id;

  v_core_changed := tg_op = 'INSERT'
    or new.member_id is distinct from old.member_id
    or new.term_id is distinct from old.term_id
    or new.position_id is distinct from old.position_id
    or new.starts_on is distinct from old.starts_on
    or new.ends_on is distinct from old.ends_on
    or (new.status <> 'CANCELLED' and old.status = 'CANCELLED');

  if v_core_changed then
    if new.starts_on < v_term.starts_on or new.ends_on > v_term.ends_on then
      raise exception 'ช่วงวันที่ของตำแหน่งต้องอยู่ภายในวาระ % (% ถึงก่อน %)',
        v_term.code, v_term.starts_on, v_term.ends_on using errcode = 'KK422';
    end if;
    if v_term.status = 'CLOSED' and tg_op = 'INSERT' then
      raise exception 'วาระนี้ปิดแล้ว เพิ่มตำแหน่งไม่ได้' using errcode = 'KK422';
    end if;
  end if;

  if tg_op = 'INSERT' then
    if not v_pos.is_active then
      raise exception 'ตำแหน่งนี้ถูกปิดใช้งานแล้ว' using errcode = 'KK422';
    end if;
    select status into v_member_status from public.members where id = new.member_id;
    if v_member_status is distinct from 'ACTIVE' then
      raise exception 'แต่งตั้งได้เฉพาะสมาชิกที่สถานะ ACTIVE' using errcode = 'KK422';
    end if;
  end if;

  -- Seat capacity (singletons: President, department heads).
  if v_pos.max_concurrent_holders is not null and new.status <> 'CANCELLED' and v_core_changed then
    select count(*) into v_taken
    from public.member_appointments a
    where a.term_id = new.term_id
      and a.position_id = new.position_id
      and a.status <> 'CANCELLED'
      and a.id <> new.id
      and daterange(a.starts_on, a.ends_on, '[)') && daterange(new.starts_on, new.ends_on, '[)');
    if v_taken >= v_pos.max_concurrent_holders then
      raise exception 'ตำแหน่ง % มีผู้ดำรงตำแหน่งครบ % คนในช่วงเวลานี้แล้ว', v_pos.name_th, v_pos.max_concurrent_holders
        using errcode = 'KK409';
    end if;
  end if;

  -- Reporting line: same term (FK), not self (CHECK), live supervisor, overlapping period,
  -- no advisor as operational supervisor, no cycles.
  if new.reports_to_appointment_id is not null
     and (tg_op = 'INSERT' or new.reports_to_appointment_id is distinct from old.reports_to_appointment_id or v_core_changed) then
    select * into v_sup from public.member_appointments where id = new.reports_to_appointment_id;
    if v_sup.status = 'CANCELLED' then
      raise exception 'หัวหน้าสายรายงานถูกยกเลิกตำแหน่งแล้ว' using errcode = 'KK422';
    end if;
    if not (daterange(v_sup.starts_on, v_sup.ends_on, '[)') && daterange(new.starts_on, new.ends_on, '[)')) then
      raise exception 'ช่วงเวลาของหัวหน้าสายรายงานไม่ซ้อนทับกับตำแหน่งนี้' using errcode = 'KK422';
    end if;
    if (select tier from public.positions where id = v_sup.position_id) = 'ADVISOR' then
      raise exception 'ที่ปรึกษาไม่ใช่หัวหน้าสายปฏิบัติงาน (ใช้กลุ่มที่ปรึกษาแยก)' using errcode = 'KK422';
    end if;
    if v_sup.member_id = new.member_id then
      raise exception 'รายงานต่อตนเองไม่ได้' using errcode = 'KK422';
    end if;
    with recursive chain(id, depth) as (
      select v_sup.id, 1
      union all
      select a.reports_to_appointment_id, c.depth + 1
      from chain c join public.member_appointments a on a.id = c.id
      where a.reports_to_appointment_id is not null and c.depth < 200
    )
    select exists (select 1 from chain where id = new.id) into v_cycle;
    if v_cycle then
      raise exception 'สายรายงานนี้ทำให้เกิดวงวน (cycle)' using errcode = 'KK422';
    end if;
  end if;

  if new.status = 'ACTIVE' and new.activated_at is null then
    new.activated_at := now();
  end if;
  return new;
end;
$$;

create trigger member_appointments_rules before insert or update on public.member_appointments
  for each row execute function app.tg_appointment_rules();

-- Positions with appointment history keep department and tier.
create or replace function app.tg_position_history_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.department_id is distinct from old.department_id or new.tier is distinct from old.tier)
     and exists (select 1 from public.member_appointments where position_id = old.id) then
    raise exception 'ตำแหน่งนี้มีประวัติการแต่งตั้งแล้ว เปลี่ยนฝ่าย/ระดับไม่ได้ ให้สร้างตำแหน่งใหม่แทน'
      using errcode = 'KK422';
  end if;
  return new;
end;
$$;
create trigger positions_history_guard before update on public.positions
  for each row execute function app.tg_position_history_guard();
