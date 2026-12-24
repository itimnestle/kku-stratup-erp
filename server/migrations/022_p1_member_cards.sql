-- Phase 1 · 022 — public member card (owner request: "scan to see a member's card, no login").
-- Additive: one new table and new functions only.
--
-- A QR on the member's card links to /c/<token>. Anyone who scans it sees a small public card:
-- name, nickname, member code, current position and whether the membership is valid right now.
-- Contacts, academics, skills, student ID and identity text never leave the registry this way.
--
-- The link carries a random token, never the member id or member code, so cards cannot be
-- enumerated (codes are sequential). The holder, or an admin with members.update in scope,
-- can issue a new token at any time; the old QR then stops working at once.

-- Anon never gets USAGE on schema app. The two scan-time reads live in their own schema,
-- the only thing anon can reach; they run as the owner and return the public subset only.
create schema if not exists app_public;
revoke all on schema app_public from public;
grant usage on schema app_public to anon, authenticated;

create table public.member_cards (
  member_id uuid primary key references public.members (id) on delete restrict,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{24}$'),
  issued_at timestamptz not null default now(),
  issued_by uuid references auth.users (id) on delete set null
);
-- Owner-only: clients reach it solely through the functions below.
alter table public.member_cards enable row level security;
revoke all on table public.member_cards from public, anon, authenticated;

-- 24 url-safe characters from two v4 UUIDs (≈ 140 random bits).
create or replace function app.new_card_token() returns text
language sql volatile set search_path = '' as $$
  select left(translate(encode(decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex'),
                               'base64'), '+/=', '-_'), 24)
$$;

-- The card QR for a member: the holder, or an admin who may update that member.
-- p_rotate issues a new token and voids the old one.
create or replace function app.card_token(p_member uuid, p_rotate boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_row public.member_cards%rowtype;
  v_status text;
begin
  perform app.require_account();
  if not (app.is_self(p_member) or app.member_in_scope('members.update', p_member)) then perform app.deny(); end if;
  select status into v_status from public.members where id = p_member;
  if v_status is null then perform app.not_found(); end if;
  if v_status not in ('ACTIVE', 'ALUMNI') then
    raise exception 'ออกบัตรได้เฉพาะสมาชิกสถานะ ACTIVE หรือ ALUMNI' using errcode = 'KK422';
  end if;

  select * into v_row from public.member_cards where member_id = p_member for update;
  if not found then
    insert into public.member_cards (member_id, token, issued_by) values (p_member, app.new_card_token(), auth.uid())
    returning * into v_row;
    perform app.audit('member_card.issue', 'member', p_member, 'SUCCESS');
  elsif p_rotate then
    update public.member_cards set token = app.new_card_token(), issued_at = now(), issued_by = auth.uid()
    where member_id = p_member returning * into v_row;
    perform app.audit('member_card.rotate', 'member', p_member, 'SUCCESS');
  end if;
  return jsonb_build_object('token', v_row.token, 'issued_at', v_row.issued_at);
end;
$$;

-- What a scan shows. Unknown or replaced tokens return null (the API answers 404).
-- INACTIVE / RESIGNED / ARCHIVED members: only "not valid", no personal details.
create or replace function app_public.card(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.member_cards%rowtype;
  m public.members%rowtype;
  mp public.member_profiles%rowtype;
  t public.academic_terms%rowtype;
  v_pos record;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then return null; end if;
  select * into c from public.member_cards where token = p_token;
  if not found then return null; end if;
  select * into m from public.members where id = c.member_id;
  if m.status not in ('ACTIVE', 'ALUMNI') then
    return jsonb_build_object('state', 'VOID', 'checked_at', now());
  end if;
  select * into mp from public.member_profiles where member_id = m.id;
  select * into t from public.academic_terms where status = 'CURRENT';
  -- Always assigned (no row → nulls); alumni and a missing term simply have no position.
  select * into v_pos from app.primary_appointment(m.id, t.id, app.today()) where m.status = 'ACTIVE';
  return jsonb_build_object(
    'state', case when m.status = 'ALUMNI' then 'ALUMNI' else 'ACTIVE' end,
    'checked_at', now(),
    'issued_at', c.issued_at,
    'member_code', m.member_code,
    'honorific', m.honorific,
    'first_name_th', m.first_name_th, 'last_name_th', m.last_name_th,
    'first_name_en', m.first_name_en, 'last_name_en', m.last_name_en,
    'nickname', m.nickname,
    'member_type', m.member_type,
    'has_photo', mp.photo_object_path is not null and mp.photo_visibility = 'DIRECTORY',
    'term', case when t.id is null then null else jsonb_build_object('name_th', t.name_th, 'name_en', t.name_en, 'ends_on', t.ends_on) end,
    'position', case when v_pos.appointment_id is null then null else jsonb_build_object(
        'name_th', v_pos.position_th, 'name_en', v_pos.position_en, 'tier', v_pos.tier, 'department_th', v_pos.department_th) end
  );
end;
$$;

-- Photo for a scanned card: only while the card is valid and the member shows the photo in the directory.
create or replace function app_public.card_photo(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select mp.photo_object_path
  from public.member_cards c
  join public.members m on m.id = c.member_id and m.status in ('ACTIVE', 'ALUMNI')
  join public.member_profiles mp on mp.member_id = m.id and mp.photo_visibility = 'DIRECTORY'
  where p_token ~ '^[A-Za-z0-9_-]{24}$' and c.token = p_token
$$;

revoke execute on function app.new_card_token() from public, anon, authenticated;
revoke execute on function app.card_token(uuid, boolean) from public, anon;
grant execute on function app.card_token(uuid, boolean) to authenticated;
revoke execute on function app_public.card(text), app_public.card_photo(text) from public;
grant execute on function app_public.card(text), app_public.card_photo(text) to anon, authenticated;
alter default privileges in schema app_public revoke execute on functions from public;
