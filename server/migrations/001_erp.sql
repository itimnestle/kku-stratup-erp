-- KKU Startup ERP schema.
-- Access model: the Express server connects as the postgres role (bypasses RLS) and
-- enforces every permission. RLS is enabled with NO policies so the Supabase Data API
-- (anon / authenticated keys) cannot read or write any of these tables.

create extension if not exists pgcrypto;

-- The pre-ERP website tables were never used (verified empty) and are replaced here.
drop table if exists public.activities, public.projects, public.member_tasks,
  public.club_settings, public.admins, public.announcements cascade;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Running document numbers per slip kind, e.g. FN-2569/0007.
create table public.doc_counters (
  prefix text not null,
  year_be integer not null,
  last_no integer not null default 0,
  primary key (prefix, year_be)
);

create or replace function public.next_doc_no(p_prefix text) returns text
language plpgsql as $$
declare
  y integer := extract(year from (now() at time zone 'Asia/Bangkok'))::integer + 543;
  n integer;
begin
  insert into public.doc_counters (prefix, year_be, last_no) values (p_prefix, y, 1)
  on conflict (prefix, year_be) do update set last_no = doc_counters.last_no + 1
  returning last_no into n;
  return p_prefix || '-' || y || '/' || lpad(n::text, 4, '0');
end;
$$;

-- ── Members (one row per Supabase auth user) ──
create table public.profiles (
  user_id      uuid primary key,
  email        text not null unique,
  display_name text not null check (char_length(display_name) between 1 and 80),
  avatar_url   text,
  role         text not null default 'member' check (role in ('admin', 'committee', 'member')),
  status       text not null default 'pending' check (status in ('pending', 'active', 'alumni', 'inactive', 'rejected')),
  student_id   text check (char_length(student_id) <= 20),
  faculty      text check (char_length(faculty) <= 80),
  year_level   integer check (year_level between 1 and 8),
  division     text check (division in ('Tech & Dev', 'Design & Creative', 'Marketing & PR', 'Business & Pitch', 'Operations')),
  position     text check (char_length(position) <= 80),
  phone        text check (char_length(phone) <= 20),
  line_id      text check (char_length(line_id) <= 60),
  motivation   text check (char_length(motivation) <= 1000),
  approved_by  uuid references public.profiles(user_id) on delete set null,
  approved_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index profiles_status_idx on public.profiles (status, created_at desc);

-- ── Finance ──
create table public.budgets (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  term       text not null check (char_length(term) between 1 and 40),
  cap        numeric(12, 2) not null check (cap >= 0),
  note       text check (char_length(note) <= 500),
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id           uuid primary key default gen_random_uuid(),
  doc_no       text not null unique,
  kind         text not null check (kind in ('income', 'expense')),
  amount       numeric(12, 2) not null check (amount > 0),
  title        text not null check (char_length(title) between 1 and 140),
  category     text not null check (char_length(category) between 1 and 60),
  budget_id    uuid references public.budgets(id) on delete set null,
  occurred_on  date not null default (now() at time zone 'Asia/Bangkok')::date,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  receipt_url  text check (char_length(receipt_url) <= 500),
  note         text check (char_length(note) <= 500),
  requested_by uuid not null references public.profiles(user_id),
  decided_by   uuid references public.profiles(user_id),
  decided_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index transactions_status_idx on public.transactions (status, occurred_on desc);
create index transactions_budget_idx on public.transactions (budget_id);

-- ── Events + attendance ──
create table public.events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 140),
  description text not null default '' check (char_length(description) <= 2000),
  event_type  text not null check (event_type in ('เวิร์กชอป', 'แฮกกาธอน', 'Pitching', 'มีตติ้ง')),
  location    text not null check (char_length(location) between 1 and 120),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  capacity    integer check (capacity > 0),
  budget_id   uuid references public.budgets(id) on delete set null,
  created_by  uuid not null references public.profiles(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_starts_idx on public.events (starts_at desc);

create table public.event_attendees (
  event_id      uuid not null references public.events(id) on delete cascade,
  user_id       uuid not null references public.profiles(user_id) on delete cascade,
  registered_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles(user_id),
  primary key (event_id, user_id)
);

-- ── Equipment + loans ──
create table public.assets (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (char_length(code) between 1 and 30),
  name       text not null check (char_length(name) between 1 and 120),
  category   text not null check (char_length(category) between 1 and 60),
  condition  text not null default 'ดี' check (condition in ('ดี', 'พอใช้', 'ชำรุด', 'สูญหาย')),
  location   text check (char_length(location) <= 120),
  note       text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.loans (
  id           uuid primary key default gen_random_uuid(),
  doc_no       text not null unique,
  asset_id     uuid not null references public.assets(id) on delete cascade,
  borrower_id  uuid not null references public.profiles(user_id),
  purpose      text not null check (char_length(purpose) between 1 and 300),
  due_on       date not null,
  status       text not null default 'requested' check (status in ('requested', 'out', 'returned', 'rejected')),
  decided_by   uuid references public.profiles(user_id),
  decided_at   timestamptz,
  returned_at  timestamptz,
  received_by  uuid references public.profiles(user_id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index loans_status_idx on public.loans (status, due_on);
-- An asset can only be out (or pending) on one slip at a time.
create unique index loans_one_open_per_asset on public.loans (asset_id)
  where status in ('requested', 'out');

-- ── Startup teams ──
create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  tagline     text not null default '' check (char_length(tagline) <= 220),
  description text not null default '' check (char_length(description) <= 1500),
  category    text not null check (category in ('AgriTech', 'EdTech', 'Campus App', 'HealthTech', 'Business Model', 'อื่น ๆ')),
  stage       text not null default 'idea' check (stage in ('idea', 'validation', 'mvp', 'traction', 'funded')),
  demo_url    text check (char_length(demo_url) <= 500),
  milestone   text check (char_length(milestone) <= 200),
  created_by  uuid not null references public.profiles(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.team_members (
  team_id  uuid not null references public.teams(id) on delete cascade,
  user_id  uuid not null references public.profiles(user_id) on delete cascade,
  role     text check (char_length(role) <= 60),
  primary key (team_id, user_id)
);

-- ── Tasks ──
create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 140),
  details     text not null default '' check (char_length(details) <= 1000),
  division    text not null check (division in ('Tech & Dev', 'Design & Creative', 'Marketing & PR', 'Business & Pitch', 'Operations')),
  assignee_id uuid references public.profiles(user_id) on delete set null,
  due_on      date,
  priority    text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status      text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done')),
  progress    integer not null default 0 check (progress between 0 and 100),
  event_id    uuid references public.events(id) on delete set null,
  team_id     uuid references public.teams(id) on delete set null,
  created_by  uuid not null references public.profiles(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index tasks_status_idx on public.tasks (status, due_on);
create index tasks_assignee_idx on public.tasks (assignee_id);

-- ── Announcements ──
create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 1 and 140),
  body       text not null check (char_length(body) between 1 and 4000),
  category   text not null check (category in ('ทั่วไป', 'รับสมัคร', 'กิจกรรม', 'ด่วน')),
  audience   text not null default 'all' check (audience in ('all', 'committee')),
  is_pinned  boolean not null default false,
  author_id  uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index announcements_list_idx on public.announcements (is_pinned desc, created_at desc);

-- ── Document library (links) ──
create table public.documents (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 140),
  category    text not null check (category in ('แบบฟอร์ม', 'ระเบียบ', 'รายงานการประชุม', 'โครงการ', 'สื่อ', 'อื่น ๆ')),
  url         text not null check (char_length(url) between 1 and 500),
  description text check (char_length(description) <= 500),
  audience    text not null default 'all' check (audience in ('all', 'committee')),
  created_by  uuid not null references public.profiles(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── updated_at triggers + RLS lockout ──
do $$
declare t text;
begin
  foreach t in array array['profiles', 'budgets', 'transactions', 'events', 'assets', 'loans',
                           'teams', 'tasks', 'announcements', 'documents'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
  foreach t in array array['doc_counters', 'profiles', 'budgets', 'transactions', 'events', 'event_attendees',
                           'assets', 'loans', 'teams', 'team_members', 'tasks', 'announcements', 'documents'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;
