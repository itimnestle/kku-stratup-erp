-- Phase 1 · 005 — master data: faculties, majors, departments, positions, skills.
-- Enum-like columns use text + CHECK (ADR-005): adding a value is a reviewed migration,
-- and the values read the same in SQL, JSON and CSV.

create table public.faculties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_]{2,20}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.majors (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null references public.faculties (id) on delete restrict,
  code text not null check (code ~ '^[A-Z0-9_]{2,30}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  degree_level text check (degree_level in ('BACHELOR', 'MASTER', 'DOCTORATE', 'OTHER')),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_major_code unique (faculty_id, code),
  constraint uq_major_faculty unique (id, faculty_id)
);
create index majors_faculty_active_idx on public.majors (faculty_id, is_active);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{2,10}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  description_th text check (char_length(description_th) <= 2000),
  description_en text check (char_length(description_en) <= 2000),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references public.departments (id) on delete restrict,
  code text not null unique check (code ~ '^[A-Z_]{3,30}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  tier text not null check (tier in ('ADVISOR', 'EXECUTIVE', 'HEAD', 'DEPUTY_HEAD', 'SENIOR_ASSOCIATE', 'ASSOCIATE')),
  description_th text check (char_length(description_th) <= 2000),
  description_en text check (char_length(description_en) <= 2000),
  max_concurrent_holders smallint check (max_concurrent_holders > 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Advisors and executives are position groups, not a 7th/8th department.
  constraint chk_position_department check (
    (tier in ('ADVISOR', 'EXECUTIVE') and department_id is null) or
    (tier not in ('ADVISOR', 'EXECUTIVE') and department_id is not null)
  )
);
create index positions_department_idx on public.positions (department_id, tier);

create table public.skill_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z_]{2,30}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.skill_categories (id) on delete restrict,
  code text not null unique check (code ~ '^[A-Z0-9_]{2,40}$'),
  name_th text not null check (app.is_clean_text(name_th, 200)),
  name_en text not null check (app.is_clean_text(name_en, 200)),
  normalized_name text generated always as (app.normalize_name(name_en)) stored,
  description text check (char_length(description) <= 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_skill_category_name unique (category_id, normalized_name)
);
create index skills_category_idx on public.skills (category_id, is_active);
create index skills_name_idx on public.skills (normalized_name);

-- Triggers: updated_at everywhere, immutable codes.
do $$
declare t text;
begin
  foreach t in array array['faculties', 'majors', 'departments', 'positions', 'skill_categories', 'skills'] loop
    execute format('create trigger %I before update on public.%I for each row execute function app.tg_touch_updated_at()', t || '_touch', t);
    execute format('create trigger %I before update of code on public.%I for each row execute function app.tg_immutable_code()', t || '_code', t);
  end loop;
end
$$;

-- A position that already has appointment history keeps its department and tier;
-- reorganisations create a new position instead (history stays truthful).
-- The check needs member_appointments, so the trigger is attached in 007.
