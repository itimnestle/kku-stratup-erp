-- Phase 1 · 004 — extensions, private schema, shared helpers.
--
-- Security boundary (see docs/plan/phase-1/DECISIONS.md ADR-004):
--   * Application tables live in `public` with RLS enabled and no direct write grants.
--   * Every mutation goes through SECURITY DEFINER functions in schema `app`.
--     `app` is NOT exposed through the Supabase Data API, so those functions are only
--     reachable through the Express server, which runs each request as role
--     `authenticated` with the verified JWT claims (same model as PostgREST).
--   * Helpers use `set search_path = ''` and fully qualified names.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated;

-- Deployment configuration the database needs to enforce rules on its own
-- (email-domain allowlist, invitation lifetime). Written by the server at start-up from env.
create table if not exists app.config (
  key text primary key check (key ~ '^[a-z_]{1,64}$'),
  value text not null check (char_length(value) <= 2000),
  updated_at timestamptz not null default now()
);
revoke all on app.config from public;

insert into app.config (key, value) values
  ('allowed_email_domains', ''),
  ('invitation_ttl_hours', '72')
on conflict (key) do nothing;

create or replace function app.config_value(p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select value from app.config where key = p_key
$$;

-- Business calendar date (Asia/Bangkok), used for every date-range rule.
create or replace function app.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Bangkok')::date
$$;

-- updated_at on every mutable row.
create or replace function app.tg_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Optimistic concurrency: every successful UPDATE bumps version.
create or replace function app.tg_bump_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

-- Master codes are immutable once created.
create or replace function app.tg_immutable_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.code is distinct from old.code then
    raise exception 'รหัส (code) เปลี่ยนแปลงไม่ได้หลังสร้างแล้ว' using errcode = 'KK422';
  end if;
  return new;
end;
$$;

-- Trimmed, non-empty, bounded text.
create or replace function app.is_clean_text(p text, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and p = btrim(p) and char_length(p) between 1 and p_max
$$;

-- Lower-case, single-spaced, trimmed form used for duplicate detection.
create or replace function app.normalize_name(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')))
$$;
