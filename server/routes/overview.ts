import { Router } from 'express';
import type { DrawerCounts, InboxItem, Overview } from '../../src/shared/erp';
import { requireActive, type AuthUser } from '../auth';
import { sql } from '../db';
import { announcements, events, financeSummary, loans, tasks, transactions } from '../queries';
import { h } from '../validate';

export const overview = Router();

/**
 * Committee members cannot stamp their own slips or loans (admins can), so those never wait
 * in their inbox. The inbox and the drawer counts share this rule so their numbers agree.
 */
function stampableBy(user: AuthUser) {
  return (owner: ReturnType<typeof sql>) => (user.isAdmin ? sql`true` : sql`${owner} <> ${user.id}`);
}

// One request for the landing page, tailored to the caller's role.
overview.get(
  '/overview',
  h(async (req, res) => {
    const user = requireActive(req);
    const notMine = stampableBy(user);

    const inboxPromise: Promise<InboxItem[]> = user.isCommittee
      ? sql<InboxItem[]>`
          select * from (
            select 'applicant' as kind, p.user_id::text as id, null as doc_no,
                   coalesce(p.faculty, 'ใบสมัครสมาชิก') as title, p.display_name as who,
                   null::float8 as amount, p.created_at as date
            from profiles p where p.status = 'pending'
            union all
            select 'expense', t.id::text, t.doc_no, t.title, r.display_name, t.amount::float8, t.created_at
            from transactions t join profiles r on r.user_id = t.requested_by
            where t.status = 'pending' and ${notMine(sql`t.requested_by`)}
            union all
            select 'loan', l.id::text, l.doc_no, a.name, b.display_name, null, l.created_at
            from loans l join assets a on a.id = l.asset_id join profiles b on b.user_id = l.borrower_id
            where l.status = 'requested' and ${notMine(sql`l.borrower_id`)}
            union all
            select 'overdue', l.id::text, l.doc_no, a.name, b.display_name, null, l.due_on::timestamptz
            from loans l join assets a on a.id = l.asset_id join profiles b on b.user_id = l.borrower_id
            where l.status = 'out' and l.due_on < (now() at time zone 'Asia/Bangkok')::date
          ) q
          order by date asc
          limit 40`
      : Promise.resolve([]);

    const [inbox, finance, upcoming, myTasks, myLoans, myRequests, pinned] =
      await Promise.all([
        inboxPromise,
        user.isCommittee ? financeSummary() : Promise.resolve(null),
        events(user, sql`where coalesce(e.ends_at, e.starts_at) >= now()`, sql`order by e.starts_at asc limit 6`),
        tasks(
          sql`where t.assignee_id = ${user.id} and t.status <> 'done'`,
          sql`order by t.due_on asc nulls last, t.created_at desc limit 12`
        ),
        loans(sql`where l.borrower_id = ${user.id} and l.status in ('requested', 'out')`, sql`order by l.due_on asc`),
        transactions(
          sql`where t.requested_by = ${user.id}`,
          sql`order by t.created_at desc limit 6`
        ),
        announcements(user, sql`limit 5`),
      ]);

    const body: Overview = {
      inbox,
      finance,
      upcoming,
      myTasks,
      myLoans,
      myRequests,
      announcements: pinned,
    };
    res.json(body);
  })
);

// What is waiting for the caller in each drawer — printed on the drawer fronts.
overview.get(
  '/counts',
  h(async (req, res) => {
    const user = requireActive(req);
    const notMine = stampableBy(user);
    const today = sql`(now() at time zone 'Asia/Bangkok')::date`;
    const [row] = user.isCommittee
      ? await sql<DrawerCounts[]>`
          select
            (select count(*)::int from profiles where status = 'pending') as members,
            (select count(*)::int from transactions
              where status = 'pending' and ${notMine(sql`requested_by`)}) as finance,
            (select count(*)::int from loans
              where (status = 'requested' and ${notMine(sql`borrower_id`)})
                 or (status = 'out' and due_on < ${today})) as assets,
            (select count(*)::int from tasks where assignee_id = ${user.id} and status <> 'done') as tasks,
            (select count(*)::int from event_attendees a join events e on e.id = a.event_id
              where a.user_id = ${user.id} and a.checked_in_at is null and e.starts_at >= now()) as events,
            (select count(*)::int from announcements where created_at > now() - interval '7 days') as announcements`
      : await sql<DrawerCounts[]>`
          select
            0 as members,
            (select count(*)::int from transactions where requested_by = ${user.id} and status = 'pending') as finance,
            (select count(*)::int from loans
              where borrower_id = ${user.id} and status in ('requested', 'out')) as assets,
            (select count(*)::int from tasks where assignee_id = ${user.id} and status <> 'done') as tasks,
            (select count(*)::int from event_attendees a join events e on e.id = a.event_id
              where a.user_id = ${user.id} and a.checked_in_at is null and e.starts_at >= now()) as events,
            (select count(*)::int from announcements
              where audience = 'all' and created_at > now() - interval '7 days') as announcements`;
    res.json(row);
  })
);
