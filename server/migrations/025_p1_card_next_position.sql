-- Phase 1 · 025 — the scanned card also shows a seat already decided for the next term
-- (owner request 2026-12-25: show a president-elect). Function body only.
-- next_position = the member's primary PLANNED appointment in a DRAFT term that has not started yet.
-- Position and term names only; nothing else about the upcoming term is exposed.

create or replace function app_public.card(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.member_cards%rowtype;
  m public.members%rowtype;
  mp public.member_profiles%rowtype;
  t public.academic_terms%rowtype;
  v_pos record;
  v_next record;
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
  -- 025: the seat already decided for an upcoming term (PLANNED, primary), e.g. a president-elect.
  select p.name_th, p.name_en, p.tier, d.name_th as department_th, nt.name_th as term_th, nt.name_en as term_en, a.starts_on
    into v_next
  from public.member_appointments a
  join public.academic_terms nt on nt.id = a.term_id and nt.status = 'DRAFT' and nt.starts_on > app.today()
  join public.positions p on p.id = a.position_id
  left join public.departments d on d.id = p.department_id
  where a.member_id = m.id and m.status = 'ACTIVE' and a.status = 'PLANNED' and a.is_primary
  order by a.starts_on, p.sort_order
  limit 1;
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
        'name_th', v_pos.position_th, 'name_en', v_pos.position_en, 'tier', v_pos.tier, 'department_th', v_pos.department_th) end,
    'next_position', case when v_next.name_th is null then null else jsonb_build_object(
        'name_th', v_next.name_th, 'name_en', v_next.name_en, 'tier', v_next.tier, 'department_th', v_next.department_th,
        'term_th', v_next.term_th, 'term_en', v_next.term_en, 'starts_on', v_next.starts_on) end,
    -- 023: every channel the member shows to the club (DIRECTORY). DEPARTMENT and PRIVATE stay hidden.
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object('kind', ct.kind, 'value', ct.value) order by ct.is_primary desc, ct.kind)
      from public.member_contacts ct
      where ct.member_id = m.id and ct.visibility = 'DIRECTORY'), '[]'::jsonb)
  );
end;
$$;

revoke execute on function app_public.card(text) from public;
grant execute on function app_public.card(text) to anon, authenticated;
