import type {
  Announcement,
  Asset,
  Budget,
  EventItem,
  FinanceSummary,
  Loan,
  Profile,
  Task,
  Team,
  Transaction,
} from '../src/shared/erp';
import type { AuthUser } from './auth';
import { sql } from './db';

// Dates come back as text (YYYY-MM-DD) and money as float8 so JSON stays exact and timezone-free.

export function profiles(where = sql``) {
  return sql<Profile[]>`
    select p.user_id, p.email, p.display_name, p.avatar_url, p.role, p.status, p.student_id,
           p.faculty, p.year_level, p.division, p.position, p.phone, p.line_id, p.motivation,
           a.display_name as approved_by_name, p.approved_at, p.created_at
    from profiles p
    left join profiles a on a.user_id = p.approved_by
    ${where}`;
}

export async function profileById(userId: string): Promise<Profile | undefined> {
  const [row] = await profiles(sql`where p.user_id = ${userId}`);
  return row;
}

export function transactions(where = sql``, tail = sql`order by t.occurred_on desc, t.created_at desc limit 300`) {
  return sql<Transaction[]>`
    select t.id, t.doc_no, t.kind, t.amount::float8 as amount, t.title, t.category, t.budget_id,
           b.name as budget_name, t.occurred_on::text as occurred_on, t.status, t.receipt_url, t.note,
           t.requested_by, r.display_name as requester_name, d.display_name as decided_by_name,
           t.decided_at, t.created_at
    from transactions t
    join profiles r on r.user_id = t.requested_by
    left join profiles d on d.user_id = t.decided_by
    left join budgets b on b.id = t.budget_id
    ${where}
    ${tail}`;
}

export async function financeSummary(): Promise<FinanceSummary> {
  const [totals] = await sql<{ income: number; expense: number; pendingExpense: number }[]>`
    select
      coalesce(sum(amount) filter (where kind = 'income' and status = 'approved'), 0)::float8 as income,
      coalesce(sum(amount) filter (where kind = 'expense' and status = 'approved'), 0)::float8 as expense,
      coalesce(sum(amount) filter (where kind = 'expense' and status = 'pending'), 0)::float8 as pending_expense
    from transactions`;
  const budgets = await sql<Budget[]>`
    select b.id, b.name, b.term, b.cap::float8 as cap, b.note,
      coalesce(sum(t.amount) filter (where t.kind = 'expense' and t.status = 'approved'), 0)::float8 as spent,
      coalesce(sum(t.amount) filter (where t.kind = 'expense' and t.status = 'pending'), 0)::float8 as pending
    from budgets b
    left join transactions t on t.budget_id = b.id
    group by b.id
    order by b.created_at desc`;
  return {
    balance: Math.round((totals.income - totals.expense) * 100) / 100,
    income: totals.income,
    expense: totals.expense,
    pendingExpense: totals.pendingExpense,
    budgets,
  };
}

export function events(user: AuthUser, where = sql``, tail = sql`order by e.starts_at desc limit 200`) {
  return sql<EventItem[]>`
    select e.id, e.title, e.description, e.event_type, e.location, e.starts_at, e.ends_at,
           e.capacity, e.budget_id,
           (select count(*)::int from event_attendees x where x.event_id = e.id) as registered_count,
           (select count(*)::int from event_attendees x where x.event_id = e.id and x.checked_in_at is not null) as checked_in_count,
           me.registered_at as my_registered_at, me.checked_in_at as my_checked_in_at
    from events e
    left join event_attendees me on me.event_id = e.id and me.user_id = ${user.id}
    ${where}
    ${tail}`;
}

export function assets(where = sql``) {
  return sql<Asset[]>`
    select a.id, a.code, a.name, a.category, a.condition, a.location, a.note,
           l.id as open_loan_id, l.status as open_loan_status,
           p.display_name as open_loan_borrower, l.due_on::text as open_loan_due_on
    from assets a
    left join loans l on l.asset_id = a.id and l.status in ('requested', 'out')
    left join profiles p on p.user_id = l.borrower_id
    ${where}
    order by a.code`;
}

export function loans(where = sql``, tail = sql`order by l.created_at desc limit 300`) {
  return sql<Loan[]>`
    select l.id, l.doc_no, l.asset_id, a.code as asset_code, a.name as asset_name,
           l.borrower_id, b.display_name as borrower_name, l.purpose, l.due_on::text as due_on,
           l.status, d.display_name as decided_by_name, l.decided_at, l.returned_at,
           r.display_name as received_by_name, l.created_at
    from loans l
    join assets a on a.id = l.asset_id
    join profiles b on b.user_id = l.borrower_id
    left join profiles d on d.user_id = l.decided_by
    left join profiles r on r.user_id = l.received_by
    ${where}
    ${tail}`;
}

export function tasks(where = sql``, tail = sql`order by t.created_at desc limit 400`) {
  return sql<Task[]>`
    select t.id, t.doc_no, t.title, t.details, t.division, t.assignee_id, p.display_name as assignee_name,
           t.due_on::text as due_on, t.priority, t.status, t.progress, t.created_by, t.created_at,
           c.display_name as completed_by_name, t.completed_at
    from tasks t
    left join profiles p on p.user_id = t.assignee_id
    left join profiles c on c.user_id = t.completed_by
    ${where}
    ${tail}`;
}

export function announcements(user: AuthUser, tail = sql`limit 100`) {
  const audience = user.isCommittee ? sql`` : sql`where n.audience = 'all'`;
  return sql<Announcement[]>`
    select n.id, n.title, n.body, n.category, n.audience, n.is_pinned, n.author_id,
           p.display_name as author_name, n.created_at
    from announcements n
    join profiles p on p.user_id = n.author_id
    ${audience}
    order by n.is_pinned desc, n.created_at desc
    ${tail}`;
}

export async function teams(where = sql``): Promise<Team[]> {
  return sql<Team[]>`
    select t.id, t.name, t.tagline, t.description, t.category, t.stage, t.demo_url, t.milestone,
           t.updated_at,
           coalesce(
             (select json_agg(json_build_object('userId', m.user_id, 'displayName', p.display_name, 'role', m.role)
                              order by p.display_name)
              from team_members m join profiles p on p.user_id = m.user_id
              where m.team_id = t.id),
             '[]'::json
           ) as members
    from teams t
    ${where}
    order by t.updated_at desc`;
}
