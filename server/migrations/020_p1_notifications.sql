-- Phase 1 · 020 — notifications: in-app inbox, Web Push device subscriptions, broadcasts.
--
-- Design:
--   * Every notification is a row in public.notifications owned by one account. Clients read
--     their own rows through RLS and change them only through app.mark_notifications_read.
--   * Most notifications are derived from the append-only audit log by an AFTER INSERT
--     trigger, so every audited business action can notify without touching its RPC. The
--     trigger never breaks the audited action: failures are downgraded to a WARNING.
--   * Each new row fires pg_notify('kku_notification', id). The API server LISTENs and delivers
--     it to open app windows (server-sent events) and to registered devices (Web Push). A
--     periodic sweep delivers anything missed while the server was down (push_sent_at).
--   * Push payloads are end-to-end encrypted by the Web Push protocol. Bodies still carry only
--     what the recipient may already see: no contact values, student IDs or tokens.

-- ── Permission: send broadcast notifications ──
insert into public.permissions (code, description)
values ('notifications.send', 'ส่งประกาศแจ้งเตือนถึงสมาชิกตามขอบเขต')
on conflict (code) do update set description = excluded.description;

insert into public.role_permissions (role_id, permission_id, scope_rule)
select r.id, p.id, 'GRANT'
from public.roles r, public.permissions p
where p.code = 'notifications.send' and r.code in ('SUPER_ADMIN', 'EXECUTIVE', 'MEMBER_ADMIN', 'DEPARTMENT_HEAD')
on conflict (role_id, permission_id) do update set scope_rule = excluded.scope_rule;

-- In-app links are internal paths only: never "//host" or a scheme (no open redirect).
create or replace function app.is_internal_link(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is null or (p ~ '^/[A-Za-z0-9/_.?=&%-]*$' and char_length(p) <= 300 and p !~ '^//')
$$;

create or replace function app.is_message_text(p text, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  -- Printable text plus line breaks/tabs; no other control characters.
  select p is not null and p = btrim(p) and char_length(p) between 1 and p_max
     and p !~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]'
$$;

-- ── Tables ──
create table public.notification_broadcasts (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid not null references auth.users (id) on delete restrict,
  audience text not null check (audience in ('ALL', 'DEPARTMENT')),
  term_id uuid references public.academic_terms (id) on delete restrict,
  department_id uuid references public.departments (id) on delete restrict,
  priority text not null default 'NORMAL' check (priority in ('NORMAL', 'HIGH')),
  title text not null check (app.is_message_text(title, 120)),
  body text not null check (app.is_message_text(body, 1000)),
  link text check (app.is_internal_link(link)),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  created_at timestamptz not null default now(),
  constraint chk_broadcast_department check ((audience = 'DEPARTMENT') = (department_id is not null))
);
create index notification_broadcasts_sender_idx on public.notification_broadcasts (sender_user_id, created_at desc);
create index notification_broadcasts_created_idx on public.notification_broadcasts (created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_accounts (user_id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_]+(\.[a-z_]+){0,3}$'),
  priority text not null default 'NORMAL' check (priority in ('NORMAL', 'HIGH')),
  title text not null check (app.is_message_text(title, 120)),
  body text check (body is null or app.is_message_text(body, 1000)),
  link text check (app.is_internal_link(link)),
  entity_type text check (entity_type ~ '^[a-z_]{2,40}$'),
  entity_id uuid,
  source_audit_id uuid references public.audit_logs (id) on delete set null,
  broadcast_id uuid references public.notification_broadcasts (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- Server-side delivery bookkeeping (never exposed to clients).
  push_sent_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_undelivered_idx on public.notifications (created_at) where push_sent_at is null;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_accounts (user_id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://[^\s]+$' and char_length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{40,200}={0,2}$'),
  auth_secret text not null check (auth_secret ~ '^[A-Za-z0-9_-]{10,100}={0,2}$'),
  user_agent text check (char_length(user_agent) <= 300),
  failure_count integer not null default 0 check (failure_count >= 0),
  last_success_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, updated_at desc);

do $$
declare t text;
begin
  foreach t in array array['notifications', 'notification_broadcasts', 'push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end
$$;

-- ── Predicates ──
-- Accounts that can hold an inbox: ACTIVE, and PENDING (so "your account is ready" reaches
-- someone still waiting). BLOCKED and REVOKED accounts read nothing.
create or replace function app.can_receive_notifications() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_accounts
    where user_id = auth.uid() and status in ('ACTIVE', 'PENDING')
  )
$$;

create policy notifications_read_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select app.can_receive_notifications()));
grant select (id, user_id, kind, priority, title, body, link, entity_type, entity_id, broadcast_id, created_at, read_at)
  on public.notifications to authenticated;

create policy notification_broadcasts_read on public.notification_broadcasts for select to authenticated
  using ((select app.is_active_account())
         and (sender_user_id = (select auth.uid()) or (select app.has_org_perm('notifications.send'))));
grant select on public.notification_broadcasts to authenticated;
-- push_subscriptions: no client access at all; the RPCs below and the server use it.

-- ── Internal helpers (owner only) ──
create or replace function app.member_name(p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  select btrim(m.first_name_th || ' ' || m.last_name_th) || coalesce(' (' || nullif(btrim(m.nickname), '') || ')', '')
  from public.members m where m.id = p_member
$$;

create or replace function app.notify(
  p_user uuid, p_kind text, p_priority text, p_title text, p_body text, p_link text,
  p_entity_type text default null, p_entity_id uuid default null,
  p_audit uuid default null, p_broadcast uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_user is null then return null; end if;
  if not exists (select 1 from public.user_accounts where user_id = p_user and status in ('ACTIVE', 'PENDING')) then
    return null;
  end if;
  insert into public.notifications (user_id, kind, priority, title, body, link, entity_type, entity_id, source_audit_id, broadcast_id)
  values (p_user, p_kind, coalesce(p_priority, 'NORMAL'), btrim(left(p_title, 120)), nullif(btrim(left(p_body, 1000)), ''),
          p_link, p_entity_type, p_entity_id, p_audit, p_broadcast)
  returning id into v_id;
  -- Delivered to LISTENers only when the surrounding transaction commits.
  perform pg_notify('kku_notification', v_id::text);
  return v_id;
end;
$$;

-- Users who hold a permission through a grant that is in force right now.
create or replace function app.users_with_perm(p_code text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct g.user_id
  from public.user_role_grants g
  join public.role_permissions rp on rp.role_id = g.role_id
  join public.permissions pm on pm.id = rp.permission_id and pm.code = p_code
  where g.revoked_at is null
    and exists (select 1 from app.grants_for(g.user_id) e where e.grant_id = g.id)
$$;

-- ── Audit → notification fan-out ──
create or replace function app.tg_audit_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_user uuid;
  v_status text;
  v_label text;
  v_term text;
  v_dept uuid;
  v_text text;
  r record;
begin
  if new.outcome <> 'SUCCESS' then return null; end if;
  begin
    case
    when new.action in ('appointment.create', 'appointment.activate', 'appointment.end',
                        'appointment.cancel', 'appointment.transfer') then
      select a.member_id, a.status, p.name_th || coalesce(' · ' || d.name_th, ''), t.name_th, p.department_id
        into v_member, v_status, v_label, v_term, v_dept
      from public.member_appointments a
      join public.positions p on p.id = a.position_id
      left join public.departments d on d.id = p.department_id
      join public.academic_terms t on t.id = a.term_id
      where a.id = new.entity_id;
      if v_member is null then return null; end if;

      select ua.user_id into v_user from public.user_accounts ua where ua.member_id = v_member;
      if v_user is distinct from new.actor_user_id then
        perform app.notify(v_user, new.action, 'HIGH',
          case new.action
            when 'appointment.create' then
              case when v_status = 'ACTIVE' then 'คุณได้รับการแต่งตั้งตำแหน่งใหม่' else 'คุณได้รับการแต่งตั้ง (รอเริ่มมีผล)' end
            when 'appointment.activate' then 'ตำแหน่งของคุณเริ่มมีผลแล้ว'
            when 'appointment.end' then 'ตำแหน่งของคุณสิ้นสุดลง'
            when 'appointment.cancel' then 'การแต่งตั้งของคุณถูกยกเลิก'
            else 'คุณถูกย้ายไปยังตำแหน่งใหม่'
          end,
          v_label || ' · ' || v_term, '/my-profile', 'member_appointment', new.entity_id, new.id);
      end if;

      -- Department heads and deputies hear about newcomers to their department.
      if new.action in ('appointment.create', 'appointment.transfer') and v_dept is not null then
        for r in
          select distinct ua.user_id
          from public.member_appointments ha
          join public.positions hp on hp.id = ha.position_id
          join public.academic_terms ht on ht.id = ha.term_id and ht.status = 'CURRENT'
          join public.user_accounts ua on ua.member_id = ha.member_id and ua.status = 'ACTIVE'
          where hp.department_id = v_dept and hp.tier in ('HEAD', 'DEPUTY_HEAD')
            and ha.status = 'ACTIVE' and app.today() >= ha.starts_on and app.today() < ha.ends_on
            and ha.member_id <> v_member
            and ua.user_id is distinct from new.actor_user_id
        loop
          perform app.notify(r.user_id, 'department.member_joined', 'NORMAL', 'สมาชิกใหม่เข้าฝ่ายของคุณ',
            app.member_name(v_member) || ' · ' || v_label, '/directory/' || v_member,
            'member_appointment', new.entity_id, new.id);
        end loop;
      end if;

    when new.action = 'role.grant' then
      v_user := (new.metadata ->> 'user_id')::uuid;
      if v_user is distinct from new.actor_user_id then
        select r2.name_th into v_text from public.roles r2 where r2.code = new.metadata ->> 'role';
        perform app.notify(v_user, 'role.grant', 'HIGH', 'คุณได้รับสิทธิ์ใหม่: ' || coalesce(v_text, 'บทบาทใหม่'),
          'สิทธิ์มีผลทันที เมนูที่ใช้ได้จะปรากฏเมื่อเปิดแอปครั้งถัดไป', '/dashboard', 'user_role_grant', new.entity_id, new.id);
      end if;

    when new.action = 'role.revoke' then
      v_user := (new.metadata ->> 'user_id')::uuid;
      if v_user is distinct from new.actor_user_id then
        select r2.name_th into v_text
        from public.user_role_grants g join public.roles r2 on r2.id = g.role_id where g.id = new.entity_id;
        perform app.notify(v_user, 'role.revoke', 'NORMAL', 'สิทธิ์ ' || coalesce(v_text, 'บางส่วน') || ' ของคุณถูกเพิกถอน',
          'หากคิดว่าไม่ถูกต้อง ติดต่อผู้ดูแลระบบของชมรม', '/dashboard', 'user_role_grant', new.entity_id, new.id);
      end if;

    when new.action = 'account.status' then
      if new.metadata ->> 'to' = 'ACTIVE' and new.entity_id is distinct from new.actor_user_id then
        perform app.notify(new.entity_id, 'account.active', 'HIGH', 'บัญชีของคุณพร้อมใช้งานแล้ว',
          'เข้าสู่ระบบเพื่อเริ่มใช้งานระบบบริหารชมรม', '/dashboard', 'user_account', new.entity_id, new.id);
      end if;

    when new.action = 'account.link' then
      if new.entity_id is distinct from new.actor_user_id then
        perform app.notify(new.entity_id, 'account.link', 'HIGH', 'บัญชีของคุณเชื่อมกับทะเบียนสมาชิกแล้ว',
          'เปิดแอปเพื่อดูโปรไฟล์และข้อมูลของชมรม', '/my-profile', 'user_account', new.entity_id, new.id);
      end if;

    when new.action = 'invitation.accept' then
      v_member := (new.metadata ->> 'member_id')::uuid;
      select i.created_by into v_user from public.invitations i where i.id = new.entity_id;
      if v_user is distinct from new.actor_user_id then
        perform app.notify(v_user, 'invitation.accept', 'NORMAL', 'ตอบรับคำเชิญแล้ว',
          coalesce(app.member_name(v_member), 'สมาชิก') || ' เข้าใช้งานระบบได้แล้ว',
          '/core-team/' || v_member, 'invitation', new.entity_id, new.id);
      end if;

    when new.action = 'account.create_pending' then
      -- Skip people who arrive with a live invitation: they are linked on acceptance.
      if not exists (
        select 1 from public.user_accounts ua
        join public.invitations i on i.invited_email_normalized = ua.email_normalized and i.status = 'PENDING'
        where ua.user_id = new.entity_id
      ) then
        for r in select u from app.users_with_perm('accounts.manage') u where u <> new.entity_id loop
          perform app.notify(r.u, 'account.pending', 'HIGH', 'มีผู้ใช้ใหม่รอเชื่อมบัญชี',
            'ตรวจสอบและเชื่อมกับทะเบียนสมาชิกได้ที่หน้าบัญชีผู้ใช้', '/admin/users', 'user_account', new.entity_id, new.id);
        end loop;
      end if;

    when new.action = 'member.update' then
      select ua.user_id into v_user from public.user_accounts ua where ua.member_id = new.entity_id;
      if v_user is distinct from new.actor_user_id then
        perform app.notify(v_user, 'member.update', 'NORMAL', 'ข้อมูลทะเบียนของคุณได้รับการแก้ไข',
          'ผู้ดูแลทะเบียนปรับปรุงข้อมูลของคุณ ตรวจสอบได้ที่โปรไฟล์', '/my-profile', 'member', new.entity_id, new.id);
      end if;

    when new.action = 'member.status.change' then
      select ua.user_id into v_user from public.user_accounts ua where ua.member_id = new.entity_id;
      if v_user is distinct from new.actor_user_id then
        v_text := case new.metadata ->> 'to'
          when 'ACTIVE' then 'ใช้งาน' when 'INACTIVE' then 'พักการใช้งาน' when 'ALUMNI' then 'ศิษย์เก่า'
          when 'RESIGNED' then 'ลาออก' when 'ARCHIVED' then 'เก็บประวัติ' else new.metadata ->> 'to' end;
        perform app.notify(v_user, 'member.status', 'HIGH', 'สถานะสมาชิกของคุณเปลี่ยนเป็น "' || v_text || '"',
          null, '/my-profile', 'member', new.entity_id, new.id);
      end if;

    when new.action = 'member.skill.verify' then
      select ua.user_id into v_user from public.user_accounts ua where ua.member_id = new.entity_id;
      if v_user is distinct from new.actor_user_id then
        select s.name_th into v_text from public.skills s where s.id = (new.metadata ->> 'skill_id')::uuid;
        perform app.notify(v_user, 'member.skill.verify', 'NORMAL', 'ทักษะของคุณได้รับการยืนยัน',
          coalesce(v_text, 'ทักษะ') || ' · ยืนยันโดยหัวหน้าฝ่ายหรือผู้ดูแล', '/my-profile', 'member', new.entity_id, new.id);
      end if;

    when new.action = 'term.activate' then
      select t.name_th into v_text from public.academic_terms t where t.id = new.entity_id;
      for r in
        select ua.user_id from public.user_accounts ua join public.members m on m.id = ua.member_id
        where ua.status = 'ACTIVE' and m.status = 'ACTIVE' and ua.user_id is distinct from new.actor_user_id
      loop
        perform app.notify(r.user_id, 'term.activate', 'NORMAL', 'เริ่มวาระใหม่: ' || coalesce(v_text, ''),
          'ดูโครงสร้างองค์กรและตำแหน่งของวาระนี้ได้แล้ว', '/organization/chart', 'academic_term', new.entity_id, new.id);
      end loop;

    else
      null;
    end case;
  exception when others then
    -- A notification must never undo the business action it describes.
    raise warning 'notification fan-out failed for %: %', new.action, sqlerrm;
  end;
  return null;
end;
$$;

create trigger audit_logs_notify after insert on public.audit_logs
  for each row execute function app.tg_audit_notify();

-- ── Client RPCs ──
create or replace function app.mark_notifications_read(p_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not app.can_receive_notifications() then perform app.deny(); end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function app.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.can_receive_notifications() then perform app.deny(); end if;
  -- A browser endpoint belongs to whoever signed in on that device most recently.
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update set
    user_id = excluded.user_id, p256dh = excluded.p256dh, auth_secret = excluded.auth_secret,
    user_agent = excluded.user_agent, failure_count = 0, updated_at = now()
  returning id into v_id;
  -- At most 10 devices per account; the oldest drop off.
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions where user_id = auth.uid()
    order by updated_at desc offset 10
  );
  perform app.audit('push.subscribe', 'push_subscription', v_id, 'SUCCESS');
  return v_id;
end;
$$;

create or replace function app.delete_push_subscription(p_endpoint text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then perform app.deny(); end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() returning id into v_id;
  if v_id is not null then perform app.audit('push.unsubscribe', 'push_subscription', v_id, 'SUCCESS'); end if;
  return v_id is not null;
end;
$$;

create or replace function app.my_push_device_count() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.push_subscriptions where user_id = auth.uid()
$$;

create or replace function app.send_test_notification() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not app.can_receive_notifications() then perform app.deny(); end if;
  if (select count(*) from public.notifications
      where user_id = auth.uid() and kind = 'system.test' and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'ส่งการแจ้งเตือนทดสอบบ่อยเกินไป ลองใหม่ในอีกไม่กี่นาที' using errcode = 'KK422';
  end if;
  return app.notify(auth.uid(), 'system.test', 'HIGH', 'ทดสอบการแจ้งเตือน',
    'ถ้าเห็นข้อความนี้ แปลว่าอุปกรณ์นี้รับการแจ้งเตือนจาก KKU STARTUP ได้แล้ว', '/notifications');
end;
$$;

-- Where the caller may send broadcasts: everyone (organization or current-term scope) and/or
-- specific departments (department scope in the current term).
create or replace function app.broadcast_targets() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid := app.current_term_id();
begin
  if not app.is_active_account() then perform app.deny(); end if;
  return jsonb_build_object(
    'all', app.has_org_perm('notifications.send')
           or (v_term is not null and app.has_term_perm('notifications.send', v_term)),
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'code', d.code, 'nameTh', d.name_th) order by d.sort_order)
      from public.departments d
      where d.is_active and v_term is not null and app.has_dept_perm('notifications.send', v_term, d.id)
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function app.send_broadcast(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_term uuid := app.current_term_id();
  v_audience text := p ->> 'audience';
  v_dept uuid;
  v_priority text := coalesce(p ->> 'priority', 'NORMAL');
  v_title text := btrim(p ->> 'title');
  v_body text := btrim(p ->> 'body');
  v_link text := nullif(btrim(p ->> 'link'), '');
  v_id uuid;
  v_count integer := 0;
  r record;
begin
  if not app.is_active_account() then perform app.deny(); end if;
  if v_audience = 'ALL' then
    if not (app.has_org_perm('notifications.send')
            or (v_term is not null and app.has_term_perm('notifications.send', v_term))) then
      perform app.deny('คุณไม่มีสิทธิ์ส่งประกาศถึงสมาชิกทุกคน');
    end if;
  elsif v_audience = 'DEPARTMENT' then
    v_dept := nullif(p ->> 'department_id', '')::uuid;
    if v_dept is null then
      raise exception 'กรุณาเลือกฝ่ายที่จะส่งถึง' using errcode = 'KK400';
    end if;
    if v_term is null or not app.has_dept_perm('notifications.send', v_term, v_dept) then
      perform app.deny('คุณไม่มีสิทธิ์ส่งประกาศถึงฝ่ายนี้');
    end if;
  else
    raise exception 'กลุ่มผู้รับไม่ถูกต้อง' using errcode = 'KK400';
  end if;
  if v_priority not in ('NORMAL', 'HIGH') then
    raise exception 'ระดับความสำคัญไม่ถูกต้อง' using errcode = 'KK400';
  end if;
  if (select count(*) from public.notification_broadcasts
      where sender_user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'ส่งประกาศครบ 20 ครั้งใน 24 ชั่วโมงแล้ว ลองใหม่ภายหลัง' using errcode = 'KK422';
  end if;

  insert into public.notification_broadcasts (sender_user_id, audience, term_id, department_id, priority, title, body, link)
  values (auth.uid(), v_audience, v_term, v_dept, v_priority, v_title, v_body, v_link)
  returning id into v_id;

  for r in
    select ua.user_id
    from public.user_accounts ua
    join public.members m on m.id = ua.member_id
    where ua.status = 'ACTIVE' and m.status = 'ACTIVE' and ua.user_id <> auth.uid()
      and (v_audience = 'ALL' or exists (
        select 1 from public.member_appointments a
        join public.positions po on po.id = a.position_id
        where a.member_id = m.id and a.term_id = v_term and po.department_id = v_dept
          and a.status = 'ACTIVE' and app.today() >= a.starts_on and app.today() < a.ends_on))
  loop
    perform app.notify(r.user_id, 'broadcast', v_priority, v_title, v_body, coalesce(v_link, '/notifications'),
      'notification_broadcast', v_id, null, v_id);
    v_count := v_count + 1;
  end loop;

  update public.notification_broadcasts set recipient_count = v_count where id = v_id;
  perform app.audit('notification.broadcast', 'notification_broadcast', v_id, 'SUCCESS', null,
    jsonb_build_object('audience', v_audience, 'recipients', v_count, 'priority', v_priority), v_term, v_dept);
  return jsonb_build_object('id', v_id, 'recipients', v_count);
end;
$$;

-- Broadcast history for senders: their own, or everyone's with organization scope.
-- Sender names come from here (members RLS would hide them from department-scoped senders).
create or replace function app.broadcast_history(p_limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org boolean;
begin
  if not app.is_active_account() or not app.has_perm('notifications.send') then
    perform app.deny('คุณไม่มีสิทธิ์ส่งประกาศแจ้งเตือน');
  end if;
  v_org := app.has_org_perm('notifications.send');
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc)
    from (
      select b.id, b.audience, b.priority, b.title, b.body, b.link, b.recipient_count, b.created_at,
             d.name_th as department_name,
             (b.sender_user_id = auth.uid()) as mine,
             coalesce(app.member_name(ua.member_id), 'ผู้ดูแลระบบ') as sender_name
      from public.notification_broadcasts b
      left join public.departments d on d.id = b.department_id
      left join public.user_accounts ua on ua.user_id = b.sender_user_id
      where v_org or b.sender_user_id = auth.uid()
      order by b.created_at desc
      limit least(greatest(coalesce(p_limit, 30), 1), 100)
    ) x
  ), '[]'::jsonb);
end;
$$;

-- Operations: delete read notifications older than N days (default 180). Owner only.
create or replace function app.purge_notifications(p_keep_days integer default 180) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  delete from public.notifications
  where created_at < now() - make_interval(days => greatest(p_keep_days, 30)) and read_at is not null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ── Function privileges (014 pattern: owner-only unless listed) ──
revoke execute on function
  app.is_internal_link(text), app.is_message_text(text, integer), app.can_receive_notifications(),
  app.member_name(uuid), app.notify(uuid, text, text, text, text, text, text, uuid, uuid, uuid),
  app.users_with_perm(text), app.tg_audit_notify(), app.mark_notifications_read(uuid[]),
  app.save_push_subscription(text, text, text, text), app.delete_push_subscription(text),
  app.my_push_device_count(), app.send_test_notification(), app.broadcast_targets(), app.send_broadcast(jsonb),
  app.broadcast_history(integer), app.purge_notifications(integer)
from public, anon, authenticated;

grant execute on function
  app.can_receive_notifications(), app.mark_notifications_read(uuid[]),
  app.save_push_subscription(text, text, text, text), app.delete_push_subscription(text),
  app.my_push_device_count(), app.send_test_notification(), app.broadcast_targets(), app.send_broadcast(jsonb),
  app.broadcast_history(integer)
to authenticated;
-- Table CHECK constraints call these as the inserting role.
grant execute on function app.is_internal_link(text), app.is_message_text(text, integer) to authenticated;
