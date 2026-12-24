-- Phase 1 · 024 — time-limited public link to the organisation chart.
-- Owner request (2026-12-25): "a special link to view the whole structure (/organization/chart),
-- no login, usable only this month, then delete it". Additive: one table, two functions.
--
-- The link carries a random token. While it is valid, anyone holding it sees the current term's
-- chart: names, nicknames, positions, departments and DIRECTORY-visible photos. Contacts, the
-- "no position" member list, member ids and everything else stay in the registry.
-- Expiry is enforced here on every read, and expired links are deleted on the next read.

create table public.org_share_links (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{24}$'),
  expires_at timestamptz not null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);
alter table public.org_share_links enable row level security;
revoke all on table public.org_share_links from public, anon, authenticated;

-- Valid link → true. Purges expired rows first ("then delete it").
create or replace function app.org_link_ok(p_token text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.org_share_links where expires_at <= now();
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then return false; end if;
  return exists (select 1 from public.org_share_links where token = p_token and expires_at > now());
end;
$$;
revoke execute on function app.org_link_ok(text) from public, anon, authenticated;

create or replace function app_public.org_chart(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_term public.academic_terms%rowtype;
  v_as_of date;
  v_expires timestamptz;
begin
  if not app.org_link_ok(p_token) then return null; end if;
  select expires_at into v_expires from public.org_share_links where token = p_token;
  select * into v_term from public.academic_terms where id = app.current_term_id();
  if not found then
    return jsonb_build_object('expires_at', v_expires, 'term', null, 'nodes', '[]'::jsonb, 'vacancies', '[]'::jsonb, 'departments', '[]'::jsonb);
  end if;
  v_as_of := least(greatest(app.today(), v_term.starts_on), v_term.ends_on - 1);

  return jsonb_build_object(
    'expires_at', v_expires,
    'term', jsonb_build_object('code', v_term.code, 'name_th', v_term.name_th, 'status', v_term.status,
                               'starts_on', v_term.starts_on, 'ends_on', v_term.ends_on),
    'as_of', v_as_of,
    'departments', (select coalesce(jsonb_agg(jsonb_build_object('code', d.code, 'name_th', d.name_th, 'name_en', d.name_en)
                                              order by d.sort_order), '[]'::jsonb)
                    from public.departments d where d.is_active),
    'nodes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'appointment_id', a.id,
        -- an opaque per-link key instead of the member id (only used to group one person's seats)
        'member_id', md5(a.member_id::text || p_token),
        'name', m.first_name_th || ' ' || m.last_name_th, 'nickname', m.nickname,
        'has_photo', mp.photo_object_path is not null and mp.photo_visibility = 'DIRECTORY',
        'position_code', p.code, 'position_th', p.name_th, 'position_en', p.name_en, 'tier', p.tier,
        'department_code', d.code, 'is_primary', a.is_primary, 'status', a.status,
        'reports_to', a.reports_to_appointment_id)
        order by p.sort_order, m.first_name_th), '[]'::jsonb)
      from public.member_appointments a
      join public.members m on m.id = a.member_id
      join public.member_profiles mp on mp.member_id = m.id
      join public.positions p on p.id = a.position_id
      left join public.departments d on d.id = p.department_id
      where a.term_id = v_term.id and a.status in ('ACTIVE', 'CLOSED', 'PLANNED')
        and v_as_of >= a.starts_on and v_as_of < a.ends_on
        and m.status in ('ACTIVE', 'ALUMNI')),
    'vacancies', (
      select coalesce(jsonb_agg(jsonb_build_object('position_code', p.code, 'position_th', p.name_th, 'tier', p.tier,
                                                   'department_code', d.code, 'open_seats', p.max_concurrent_holders - coalesce(x.n, 0))
                                order by p.sort_order), '[]'::jsonb)
      from public.positions p
      left join public.departments d on d.id = p.department_id
      left join lateral (
        select count(*) n from public.member_appointments a
        where a.position_id = p.id and a.term_id = v_term.id and a.status in ('ACTIVE', 'PLANNED', 'CLOSED')
          and v_as_of >= a.starts_on and v_as_of < a.ends_on) x on true
      where p.is_active and p.max_concurrent_holders is not null and coalesce(x.n, 0) < p.max_concurrent_holders),
    'unassigned', null
  );
end;
$$;

-- Photo of a seat on the shared chart: only while the link is valid, only DIRECTORY photos,
-- only for appointments that the chart above would show.
create or replace function app_public.org_photo(p_token text, p_appointment uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_term public.academic_terms%rowtype; v_as_of date; v_path text;
begin
  if not app.org_link_ok(p_token) then return null; end if;
  select * into v_term from public.academic_terms where id = app.current_term_id();
  if not found then return null; end if;
  v_as_of := least(greatest(app.today(), v_term.starts_on), v_term.ends_on - 1);
  select mp.photo_object_path into v_path
  from public.member_appointments a
  join public.members m on m.id = a.member_id
  join public.member_profiles mp on mp.member_id = a.member_id
  where a.id = p_appointment and a.term_id = v_term.id and a.status in ('ACTIVE', 'CLOSED', 'PLANNED')
    and v_as_of >= a.starts_on and v_as_of < a.ends_on
    and m.status in ('ACTIVE', 'ALUMNI') and mp.photo_visibility = 'DIRECTORY';
  return v_path;
end;
$$;

revoke execute on function app_public.org_chart(text), app_public.org_photo(text, uuid) from public;
grant execute on function app_public.org_chart(text), app_public.org_photo(text, uuid) to anon, authenticated;
