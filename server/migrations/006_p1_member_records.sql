-- Phase 1 · 006 — member records.
-- `members` holds identity and directory-safe attributes only. Personal texts, academic
-- data, restricted identifiers, contacts and skills live in their own tables so RLS can
-- filter them independently (RLS filters rows, it does not mask columns).

create sequence public.member_code_seq as bigint start 1 no cycle;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  -- Sequence-based, race-safe; never MAX()+1. Not an authorization secret.
  member_code text not null unique
    default ('KKUS-' || lpad(nextval('public.member_code_seq')::text, 6, '0'))
    check (member_code ~ '^KKUS-[0-9]{6,}$'),
  first_name_th text not null check (app.is_clean_text(first_name_th, 100)),
  last_name_th text not null check (app.is_clean_text(last_name_th, 100)),
  first_name_en text check (first_name_en is null or app.is_clean_text(first_name_en, 100)),
  last_name_en text check (last_name_en is null or app.is_clean_text(last_name_en, 100)),
  nickname text check (nickname is null or app.is_clean_text(nickname, 100)),
  honorific text check (honorific is null or app.is_clean_text(honorific, 50)),
  member_type text not null check (member_type in ('STUDENT', 'FACULTY_ADVISOR', 'ALUMNI_ADVISOR', 'ALUMNI', 'OTHER')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'INACTIVE', 'ALUMNI', 'RESIGNED', 'ARCHIVED')),
  joined_on date,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_text text generated always as (
    lower(member_code || ' ' || first_name_th || ' ' || last_name_th || ' ' || coalesce(first_name_en, '') || ' ' ||
          coalesce(last_name_en, '') || ' ' || coalesce(nickname, ''))
  ) stored,
  constraint chk_member_archived check ((status = 'ARCHIVED') = (archived_at is not null))
);
alter sequence public.member_code_seq owned by public.members.member_code;
create index members_status_type_idx on public.members (status, member_type);
create index members_name_idx on public.members (first_name_th, last_name_th, id);
create index members_search_idx on public.members (search_text);

create table public.member_profiles (
  member_id uuid primary key references public.members (id) on delete restrict,
  -- Server-generated private storage key, never a public URL.
  photo_object_path text check (photo_object_path ~ '^member-avatars/[0-9a-f-]{36}/[0-9a-f]{32}\.webp$'),
  about_me text check (char_length(about_me) <= 2000),
  personal_motto text check (char_length(personal_motto) <= 300),
  personal_vision text check (char_length(personal_vision) <= 2000),
  club_vision text check (char_length(club_vision) <= 2000),
  interests text check (char_length(interests) <= 2000),
  experience text check (char_length(experience) <= 3000),
  achievements text check (char_length(achievements) <= 3000),
  development_goals text check (char_length(development_goals) <= 2000),
  working_preferences text check (char_length(working_preferences) <= 1000),
  identity_visibility text not null default 'DIRECTORY' check (identity_visibility in ('PRIVATE', 'DIRECTORY')),
  photo_visibility text not null default 'DIRECTORY' check (photo_visibility in ('PRIVATE', 'DIRECTORY')),
  skills_visibility text not null default 'DIRECTORY' check (skills_visibility in ('PRIVATE', 'DIRECTORY')),
  academic_visibility text not null default 'DIRECTORY' check (academic_visibility in ('PRIVATE', 'DIRECTORY')),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.member_academic (
  member_id uuid primary key references public.members (id) on delete restrict,
  faculty_id uuid references public.faculties (id) on delete restrict,
  major_id uuid,
  degree_level text check (degree_level in ('BACHELOR', 'MASTER', 'DOCTORATE', 'OTHER')),
  year_of_study smallint check (year_of_study between 1 and 10),
  -- Gregorian year. The UI may show B.E. but never stores it.
  admission_year smallint check (admission_year between 1950 and 2100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_member_academic_major_faculty
    foreign key (major_id, faculty_id) references public.majors (id, faculty_id) on delete restrict,
  constraint chk_major_requires_faculty check (major_id is null or faculty_id is not null)
);
create index member_academic_faculty_idx on public.member_academic (faculty_id, major_id, year_of_study);

create table public.member_private (
  member_id uuid primary key references public.members (id) on delete restrict,
  -- Text keeps leading zeros. Single-institution assumption (KKU), see DECISIONS.md.
  student_id text check (student_id ~ '^[0-9A-Za-z-]{1,50}$'),
  internal_note text check (char_length(internal_note) <= 2000),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index uq_member_private_student_id
  on public.member_private (upper(student_id)) where student_id is not null;

-- Per-channel format rules. Links are https-only and limited to the expected host.
create or replace function app.valid_contact(p_kind text, p_value text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v text := p_value;
begin
  if v is null or v <> btrim(v) or char_length(v) not between 1 and 500 or v ~ '\s' then
    return false;
  end if;
  case p_kind
    when 'KKU_EMAIL' then
      return v ~* '^[a-z0-9._%+_-]+@([a-z0-9-]+\.)*(kku\.ac\.th|kkumail\.com)$';
    when 'PERSONAL_EMAIL' then
      return v ~* '^[a-z0-9._%+_-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$';
    when 'PHONE' then
      return v ~ '^\+?[0-9][0-9-]{5,19}$';
    when 'LINE' then
      return v ~ '^@?[A-Za-z0-9._-]{1,50}$' or v ~ '^https://line\.me/[A-Za-z0-9/._~?=%-]+$';
    when 'INSTAGRAM' then
      return v ~ '^@?[A-Za-z0-9._]{1,30}$' or v ~ '^https://(www\.)?instagram\.com/[A-Za-z0-9._]{1,30}/?$';
    when 'FACEBOOK' then
      return v ~ '^[A-Za-z0-9.]{3,50}$' or v ~ '^https://(www\.|m\.)?facebook\.com/[A-Za-z0-9./?=_%-]+$';
    when 'DISCORD' then
      return v ~ '^[A-Za-z0-9_.]{2,32}(#[0-9]{4})?$';
    when 'LINKEDIN' then
      return v ~ '^https://([a-z]{2,3}\.)?linkedin\.com/(in|company)/[A-Za-z0-9_%-]+/?$';
    when 'GITHUB' then
      return v ~ '^[A-Za-z0-9-]{1,39}$' or v ~ '^https://github\.com/[A-Za-z0-9-]{1,39}/?$';
    when 'PORTFOLIO' then
      return v ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[A-Za-z0-9/._~?#=&%+-]*)?$';
    else
      return false;
  end case;
end;
$$;

create table public.member_contacts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  kind text not null check (kind in ('KKU_EMAIL', 'PERSONAL_EMAIL', 'PHONE', 'LINE', 'INSTAGRAM', 'FACEBOOK', 'DISCORD', 'LINKEDIN', 'GITHUB', 'PORTFOLIO')),
  value text not null,
  visibility text not null default 'PRIVATE' check (visibility in ('PRIVATE', 'DEPARTMENT', 'DIRECTORY')),
  is_primary boolean not null default false,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_member_contact_kind unique (member_id, kind),
  constraint chk_contact_format check (app.valid_contact(kind, value))
);
create unique index uq_member_contact_primary on public.member_contacts (member_id) where is_primary;
create index member_contacts_visibility_idx on public.member_contacts (member_id, visibility);

create table public.member_skills (
  member_id uuid not null references public.members (id) on delete restrict,
  skill_id uuid not null references public.skills (id) on delete restrict,
  proficiency smallint not null check (proficiency between 1 and 5),
  evidence_url text check (evidence_url ~ '^https://[^\s]{4,490}$'),
  years_experience numeric(4, 1) check (years_experience >= 0 and years_experience <= 80),
  note text check (char_length(note) <= 1000),
  verification_status text not null default 'SELF_REPORTED' check (verification_status in ('SELF_REPORTED', 'VERIFIED')),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (member_id, skill_id),
  constraint chk_skill_verified check ((verification_status = 'VERIFIED') = (verified_at is not null))
);
create index member_skills_skill_idx on public.member_skills (skill_id, proficiency, verification_status);

-- Editing what was verified resets the verification, atomically, whoever edits it.
create or replace function app.tg_member_skill_reset() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.proficiency, new.evidence_url, new.years_experience, new.note)
     is distinct from (old.proficiency, old.evidence_url, old.years_experience, old.note) then
    new.verification_status := 'SELF_REPORTED';
    new.verified_by := null;
    new.verified_at := null;
  end if;
  return new;
end;
$$;
create trigger member_skills_reset before update on public.member_skills
  for each row execute function app.tg_member_skill_reset();

do $$
declare t text;
begin
  foreach t in array array['members', 'member_profiles', 'member_academic', 'member_private', 'member_contacts', 'member_skills'] loop
    execute format('create trigger %I before update on public.%I for each row execute function app.tg_touch_updated_at()', t || '_touch', t);
  end loop;
  foreach t in array array['members', 'member_profiles', 'member_contacts'] loop
    execute format('create trigger %I before update on public.%I for each row execute function app.tg_bump_version()', t || '_version', t);
  end loop;
end
$$;

-- member_code is immutable.
create or replace function app.tg_member_code_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.member_code is distinct from old.member_code then
    raise exception 'member_code เปลี่ยนแปลงไม่ได้' using errcode = 'KK422';
  end if;
  return new;
end;
$$;
create trigger members_code_immutable before update of member_code on public.members
  for each row execute function app.tg_member_code_immutable();
