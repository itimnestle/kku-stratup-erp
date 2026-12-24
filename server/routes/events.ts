import { Router } from 'express';
import { EVENT_TYPES, FIELD, type Attendee } from '../../src/shared/erp';
import { HttpError, requireActive, requireCommittee } from '../auth';
import { sql } from '../db';
import { events as eventsQuery } from '../queries';
import {
  asBody,
  dateTime,
  h,
  notFound,
  oneOf,
  optDateTime,
  optInt,
  optUuid,
  text,
  uuidParam,
} from '../validate';

export const events = Router();

function eventFields(b: Record<string, unknown>) {
  const startsAt = dateTime(b, 'startsAt');
  const endsAt = optDateTime(b, 'endsAt');
  if (endsAt && endsAt < startsAt) throw new HttpError(400, 'เวลาจบต้องไม่ก่อนเวลาเริ่ม');
  return {
    title: text(b, 'title', FIELD.TITLE),
    description: (typeof b.description === 'string' ? b.description.trim() : '').slice(0, 2000),
    eventType: oneOf(b, 'eventType', EVENT_TYPES),
    location: text(b, 'location', FIELD.MEDIUM),
    startsAt,
    endsAt,
    capacity: optInt(b, 'capacity', 1, 100000),
    budgetId: optUuid(b, 'budgetId'),
  };
}

events.get(
  '/events',
  h(async (req, res) => {
    const user = requireActive(req);
    res.json(await eventsQuery(user));
  })
);

events.post(
  '/events',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const [{ id }] = await sql<{ id: string }[]>`
      insert into events ${sql({ ...eventFields(asBody(req.body)), createdBy: user.id })} returning id`;
    const [row] = await eventsQuery(user, sql`where e.id = ${id}`, sql``);
    res.status(201).json(row);
  })
);

events.put(
  '/events/:id',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const [found] = await sql`
      update events set ${sql(eventFields(asBody(req.body)))} where id = ${id} returning id`;
    if (!found) notFound();
    const [row] = await eventsQuery(user, sql`where e.id = ${id}`, sql``);
    res.json(row);
  })
);

events.delete(
  '/events/:id',
  h(async (req, res) => {
    requireCommittee(req);
    await sql`delete from events where id = ${uuidParam(req.params.id)}`;
    res.status(204).end();
  })
);

// ── Self registration ──

events.post(
  '/events/:id/register',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    await sql.begin(async (tx) => {
      const [event] = await tx<{ capacity: number | null; taken: number }[]>`
        select e.capacity, (select count(*)::int from event_attendees x where x.event_id = e.id) as taken
        from events e where e.id = ${id} for update`;
      if (!event) notFound();
      if (event.capacity !== null && event.taken >= event.capacity) {
        throw new HttpError(409, 'กิจกรรมนี้เต็มแล้ว');
      }
      await tx`
        insert into event_attendees (event_id, user_id) values (${id}, ${user.id})
        on conflict do nothing`;
    });
    const [row] = await eventsQuery(user, sql`where e.id = ${id}`, sql``);
    res.json(row);
  })
);

events.delete(
  '/events/:id/register',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const [att] = await sql<{ checkedInAt: string | null }[]>`
      select checked_in_at from event_attendees where event_id = ${id} and user_id = ${user.id}`;
    if (att?.checkedInAt) throw new HttpError(409, 'เช็คชื่อแล้ว ยกเลิกการลงทะเบียนไม่ได้');
    await sql`delete from event_attendees where event_id = ${id} and user_id = ${user.id}`;
    const [row] = await eventsQuery(user, sql`where e.id = ${id}`, sql``);
    res.json(row);
  })
);

// ── Attendance (committee at the door) ──

function attendees(eventId: string) {
  return sql<Attendee[]>`
    select x.user_id, p.display_name, p.student_id, p.faculty, x.registered_at, x.checked_in_at,
           c.display_name as checked_in_by_name
    from event_attendees x
    join profiles p on p.user_id = x.user_id
    left join profiles c on c.user_id = x.checked_in_by
    where x.event_id = ${eventId}
    order by x.checked_in_at is null desc, p.display_name`;
}

events.get(
  '/events/:id/attendees',
  h(async (req, res) => {
    requireCommittee(req);
    res.json(await attendees(uuidParam(req.params.id)));
  })
);

// Stamp attendance. Walk-ins (not registered) are added on the spot.
events.post(
  '/events/:id/checkin',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const memberId = optUuid(asBody(req.body), 'userId');
    if (!memberId) throw new HttpError(400, 'กรุณาเลือกสมาชิก');
    const [member] = await sql`select 1 from profiles where user_id = ${memberId} and status = 'active'`;
    if (!member) throw new HttpError(404, 'ไม่พบสมาชิกที่ยังมีสถานะปัจจุบัน');
    const [event] = await sql`select 1 from events where id = ${id}`;
    if (!event) notFound();
    await sql`
      insert into event_attendees (event_id, user_id, checked_in_at, checked_in_by)
      values (${id}, ${memberId}, now(), ${user.id})
      on conflict (event_id, user_id) do update
        set checked_in_at = coalesce(event_attendees.checked_in_at, now()),
            checked_in_by = coalesce(event_attendees.checked_in_by, ${user.id})`;
    res.json(await attendees(id));
  })
);

events.delete(
  '/events/:id/checkin/:userId',
  h(async (req, res) => {
    requireCommittee(req);
    const id = uuidParam(req.params.id);
    const memberId = uuidParam(req.params.userId);
    await sql`
      update event_attendees set checked_in_at = null, checked_in_by = null
      where event_id = ${id} and user_id = ${memberId}`;
    res.json(await attendees(id));
  })
);
