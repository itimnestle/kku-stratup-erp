-- Phase 1 · 023 — the scanned card shows contacts (owner decision, 2026-12-25: "show everything").
-- Function body only. A scan now lists every channel the member set to DIRECTORY (visible to
-- club members). DEPARTMENT and PRIVATE channels stay hidden; VOID cards still show nothing.
-- Note: anyone holding the QR sees these values, phone numbers included. The member (or an
-- admin) controls this per channel through its visibility, and can void the QR by issuing a new one.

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
        'name_th', v_pos.position_th, 'name_en', v_pos.position_en, 'tier', v_pos.tier, 'department_th', v_pos.department_th) end,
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
