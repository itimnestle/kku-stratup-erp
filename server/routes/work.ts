// Tasks, startup teams, announcements, documents.
import { Router } from 'express';
import {
  ANNOUNCEMENT_CATEGORIES,
  AUDIENCES,
  DIVISIONS,
  DOC_CATEGORIES,
  FIELD,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TEAM_CATEGORIES,
  TEAM_STAGES,
  type DocumentLink,
} from '../../src/shared/erp';
import { HttpError, requireActive, requireCommittee, type AuthUser } from '../auth';
import { sql } from '../db';
import { announcements as announcementsQuery, tasks as tasksQuery, teams as teamsQuery } from '../queries';
import {
  asBody,
  bool,
  h,
  int,
  notFound,
  oneOf,
  optDateOnly,
  optText,
  optUrl,
  optUuid,
  text,
  url,
  uuidParam,
  type Body,
} from '../validate';

export const work = Router();

// ── Tasks: any member may create; creator, assignee or committee may edit ──

function taskFields(b: Body) {
  const status = oneOf(b, 'status', TASK_STATUSES);
  return {
    title: text(b, 'title', FIELD.TITLE),
    details: optText(b, 'details', FIELD.LONG) ?? '',
    division: oneOf(b, 'division', DIVISIONS),
    assigneeId: optUuid(b, 'assigneeId'),
    dueOn: optDateOnly(b, 'dueOn'),
    priority: oneOf(b, 'priority', TASK_PRIORITIES),
    status,
    progress: status === 'done' ? 100 : int(b, 'progress', 0, 100),
  };
}

async function taskAccess(user: AuthUser, id: string) {
  const [task] = await sql<{ createdBy: string; assigneeId: string | null }[]>`
    select created_by, assignee_id from tasks where id = ${id}`;
  if (!task) notFound();
  const canEdit = user.isCommittee || task.createdBy === user.id || task.assigneeId === user.id;
  return { task, canEdit };
}

work.get(
  '/tasks',
  h(async (req, res) => {
    requireActive(req);
    res.json(await tasksQuery());
  })
);

/** The first person to move a task to done signs its stamp; reopening clears it. */
async function signCompletion(id: string, userId: string) {
  await sql`
    update tasks set
      completed_by = case when status = 'done' then coalesce(completed_by, ${userId}::uuid) end,
      completed_at = case when status = 'done' then coalesce(completed_at, now()) end
    where id = ${id}`;
}

work.post(
  '/tasks',
  h(async (req, res) => {
    const user = requireActive(req);
    const [{ id }] = await sql<{ id: string }[]>`
      insert into tasks ${sql({ ...taskFields(asBody(req.body)), createdBy: user.id })} returning id`;
    await signCompletion(id, user.id);
    const [row] = await tasksQuery(sql`where t.id = ${id}`, sql``);
    res.status(201).json(row);
  })
);

work.put(
  '/tasks/:id',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const { canEdit } = await taskAccess(user, id);
    if (!canEdit) throw new HttpError(403, 'แก้ไขได้เฉพาะผู้สร้าง ผู้รับผิดชอบ หรือกรรมการ');
    await sql`update tasks set ${sql(taskFields(asBody(req.body)))} where id = ${id}`;
    await signCompletion(id, user.id);
    const [row] = await tasksQuery(sql`where t.id = ${id}`, sql``);
    res.json(row);
  })
);

work.patch(
  '/tasks/:id/status',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const { canEdit } = await taskAccess(user, id);
    if (!canEdit) throw new HttpError(403, 'เปลี่ยนสถานะได้เฉพาะผู้สร้าง ผู้รับผิดชอบ หรือกรรมการ');
    const b = asBody(req.body);
    const status = oneOf(b, 'status', TASK_STATUSES);
    const progress = status === 'done' ? 100 : int(b, 'progress', 0, 100);
    await sql`update tasks set status = ${status}, progress = ${progress} where id = ${id}`;
    await signCompletion(id, user.id);
    const [row] = await tasksQuery(sql`where t.id = ${id}`, sql``);
    res.json(row);
  })
);

work.delete(
  '/tasks/:id',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const { task } = await taskAccess(user, id);
    if (!user.isCommittee && task.createdBy !== user.id) {
      throw new HttpError(403, 'ลบได้เฉพาะผู้สร้างหรือกรรมการ');
    }
    await sql`delete from tasks where id = ${id}`;
    res.status(204).end();
  })
);

// ── Startup teams: committee creates; committee or team members edit ──

function teamFields(b: Body) {
  return {
    name: text(b, 'name', FIELD.NAME),
    tagline: optText(b, 'tagline', 220) ?? '',
    description: optText(b, 'description', 1500) ?? '',
    category: oneOf(b, 'category', TEAM_CATEGORIES),
    stage: oneOf(b, 'stage', TEAM_STAGES),
    demoUrl: optUrl(b, 'demoUrl'),
    milestone: optText(b, 'milestone', 200),
  };
}

function teamMembers(b: Body): { userId: string; role: string | null }[] {
  const raw = b.members;
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 15) throw new HttpError(400, 'สมาชิกทีมไม่ถูกต้อง');
  const seen = new Set<string>();
  return raw.flatMap((m) => {
    const entry = asBody(m);
    const userId = optUuid(entry, 'userId');
    if (!userId || seen.has(userId)) return [];
    seen.add(userId);
    return [{ userId, role: optText(entry, 'role', FIELD.SHORT) }];
  });
}

async function saveTeamMembers(teamId: string, list: { userId: string; role: string | null }[]) {
  await sql.begin(async (tx) => {
    await tx`delete from team_members where team_id = ${teamId}`;
    if (list.length) {
      await tx`insert into team_members ${tx(list.map((m) => ({ teamId, userId: m.userId, role: m.role })))}`;
    }
  });
}

work.get(
  '/teams',
  h(async (req, res) => {
    requireActive(req);
    res.json(await teamsQuery());
  })
);

work.post(
  '/teams',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const b = asBody(req.body);
    const [{ id }] = await sql<{ id: string }[]>`
      insert into teams ${sql({ ...teamFields(b), createdBy: user.id })} returning id`;
    await saveTeamMembers(id, teamMembers(b));
    const [row] = await teamsQuery(sql`where t.id = ${id}`);
    res.status(201).json(row);
  })
);

work.put(
  '/teams/:id',
  h(async (req, res) => {
    const user = requireActive(req);
    const id = uuidParam(req.params.id);
    const [member] = await sql`select 1 from team_members where team_id = ${id} and user_id = ${user.id}`;
    if (!user.isCommittee && !member) throw new HttpError(403, 'แก้ไขได้เฉพาะสมาชิกทีมหรือกรรมการ');
    const b = asBody(req.body);
    const [found] = await sql`update teams set ${sql(teamFields(b))} where id = ${id} returning id`;
    if (!found) notFound();
    if (b.members !== undefined) await saveTeamMembers(id, teamMembers(b));
    const [row] = await teamsQuery(sql`where t.id = ${id}`);
    res.json(row);
  })
);

work.delete(
  '/teams/:id',
  h(async (req, res) => {
    requireCommittee(req);
    await sql`delete from teams where id = ${uuidParam(req.params.id)}`;
    res.status(204).end();
  })
);

// ── Announcements: committee publishes ──

function announcementFields(b: Body) {
  return {
    title: text(b, 'title', FIELD.TITLE),
    body: text(b, 'body', FIELD.BODY),
    category: oneOf(b, 'category', ANNOUNCEMENT_CATEGORIES),
    audience: oneOf(b, 'audience', AUDIENCES),
    isPinned: bool(b, 'isPinned'),
  };
}

work.get(
  '/announcements',
  h(async (req, res) => {
    res.json(await announcementsQuery(requireActive(req)));
  })
);

work.post(
  '/announcements',
  h(async (req, res) => {
    const user = requireCommittee(req);
    await sql`insert into announcements ${sql({ ...announcementFields(asBody(req.body)), authorId: user.id })}`;
    res.status(201).json(await announcementsQuery(user));
  })
);

work.put(
  '/announcements/:id',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const [found] = await sql`update announcements set ${sql(announcementFields(asBody(req.body)))} where id = ${id} returning id`;
    if (!found) notFound();
    res.json(await announcementsQuery(user));
  })
);

work.delete(
  '/announcements/:id',
  h(async (req, res) => {
    const user = requireCommittee(req);
    await sql`delete from announcements where id = ${uuidParam(req.params.id)}`;
    res.json(await announcementsQuery(user));
  })
);

// ── Document library ──

function documents(user: AuthUser) {
  const audience = user.isCommittee ? sql`` : sql`where d.audience = 'all'`;
  return sql<DocumentLink[]>`
    select d.id, d.title, d.category, d.url, d.description, d.audience,
           p.display_name as created_by_name, d.created_at
    from documents d join profiles p on p.user_id = d.created_by
    ${audience}
    order by d.category, d.title`;
}

function documentFields(b: Body) {
  return {
    title: text(b, 'title', FIELD.TITLE),
    category: oneOf(b, 'category', DOC_CATEGORIES),
    url: url(b, 'url'),
    description: optText(b, 'description', FIELD.NOTE),
    audience: oneOf(b, 'audience', AUDIENCES),
  };
}

work.get(
  '/documents',
  h(async (req, res) => {
    res.json(await documents(requireActive(req)));
  })
);

work.post(
  '/documents',
  h(async (req, res) => {
    const user = requireCommittee(req);
    await sql`insert into documents ${sql({ ...documentFields(asBody(req.body)), createdBy: user.id })}`;
    res.status(201).json(await documents(user));
  })
);

work.put(
  '/documents/:id',
  h(async (req, res) => {
    const user = requireCommittee(req);
    const id = uuidParam(req.params.id);
    const [found] = await sql`update documents set ${sql(documentFields(asBody(req.body)))} where id = ${id} returning id`;
    if (!found) notFound();
    res.json(await documents(user));
  })
);

work.delete(
  '/documents/:id',
  h(async (req, res) => {
    const user = requireCommittee(req);
    await sql`delete from documents where id = ${uuidParam(req.params.id)}`;
    res.json(await documents(user));
  })
);
