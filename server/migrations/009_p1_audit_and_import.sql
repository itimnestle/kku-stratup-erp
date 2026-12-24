-- Phase 1 · 009 — invitations, append-only audit log, import jobs.

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  invited_email_normalized text not null
    check (invited_email_normalized = lower(btrim(invited_email_normalized))
           and invited_email_normalized ~ '^[a-z0-9._%+_-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  -- SHA-256 of the one-time token. The token itself is shown once and never stored.
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  created_by uuid not null references auth.users (id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_invitation_accepted check ((status = 'ACCEPTED') = (accepted_at is not null)),
  constraint chk_invitation_revoked check ((status = 'REVOKED') = (revoked_at is not null))
);
-- At most one live invitation per member.
create unique index uq_invitations_live on public.invitations (member_id) where status = 'PENDING';
create index invitations_email_idx on public.invitations (invited_email_normalized, status);
create trigger invitations_touch before update on public.invitations
  for each row execute function app.tg_touch_updated_at();

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  event_at timestamptz not null default now(),
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+){1,3}$'),
  entity_type text not null check (entity_type ~ '^[a-z_]{2,40}$'),
  entity_id uuid,
  term_id uuid,
  department_id uuid,
  outcome text not null check (outcome in ('SUCCESS', 'DENIED', 'FAILED')),
  request_id text not null check (char_length(request_id) between 1 and 100),
  reason text check (char_length(reason) <= 500),
  -- Field names, ids and counts only. Never contact values, student IDs, tokens, raw rows.
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 4096)
);
create index audit_logs_event_idx on public.audit_logs (event_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id, action, entity_type);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_request_idx on public.audit_logs (request_id);

-- Append-only, even for the table owner's functions.
create or replace function app.tg_audit_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_logs เป็นแบบเพิ่มได้อย่างเดียว (append-only)' using errcode = '42501';
end;
$$;
create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function app.tg_audit_append_only();

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  initiated_by uuid not null references auth.users (id) on delete restrict,
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9_-]{8,100}$'),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  mode text not null check (mode in ('CREATE_ONLY', 'UPDATE')),
  status text not null check (status in ('VALIDATED', 'COMMITTING', 'COMPLETED', 'FAILED', 'EXPIRED')),
  row_count integer not null default 0 check (row_count >= 0),
  valid_count integer not null default 0 check (valid_count >= 0),
  error_count integer not null default 0 check (error_count >= 0),
  -- Redacted counts and error codes only.
  summary jsonb not null default '{}'::jsonb check (pg_column_size(summary) <= 65536),
  -- Validated, normalised rows waiting for confirmation (ADR-009). Cleared on completion,
  -- failure or expiry; never readable by clients (no column grant).
  staged_rows jsonb,
  expires_at timestamptz not null,
  committed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_import_idempotency unique (initiated_by, idempotency_key)
);
create trigger import_jobs_touch before update on public.import_jobs
  for each row execute function app.tg_touch_updated_at();
