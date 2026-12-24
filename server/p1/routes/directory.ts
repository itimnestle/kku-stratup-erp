import { Router } from 'express';
import { DEGREE_LEVELS } from '../../../src/shared/p1';
import { h, ok, rateLimit, withActor, jb } from '../core';
import { Input, q, qInt, qUuid, uuidParam } from '../input';

export const directory = Router();

// ── Member Directory (club-internal; only fields each member chose to show) ──
directory.get(
  '/directory',
  rateLimit('search', 240, 60_000),
  h(async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const group = q(query, 'group', 10);
    const payload = {
      q: q(query, 'q', 100),
      department_code: q(query, 'department', 10),
      faculty_id: qUuid(query, 'facultyId'),
      major_id: qUuid(query, 'majorId'),
      year_of_study: qInt(query, 'year', 1, 10, 0) || null,
      skill_id: qUuid(query, 'skillId'),
      category_code: q(query, 'category', 30),
      min_proficiency: qInt(query, 'minProficiency', 1, 5, 1),
      group: group === 'CORE' || group === 'ADVISOR' || group === 'ALUMNI' ? group : null,
      page: qInt(query, 'page', 1, 100000, 1),
      page_size: qInt(query, 'pageSize', 1, 100, 24),
    };
    const result = await withActor(req, async (tx) => {
      const [{ r }] = await tx`select app.directory_search(${jb(payload)}::jsonb) as r`;
      return r as { total: number; page: number; pageSize: number; items: unknown[] };
    });
    ok(res, result.items, { pagination: { total: result.total, page: result.page, pageSize: result.pageSize } });
  })
);

directory.get(
  '/directory/:id',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const data = await withActor(req, async (tx) => {
      const [row] = await tx`select app.directory_profile(${id}) as p, app.member_in_scope('members.read', ${id}::uuid) as can_open`;
      // Heads only reach members inside their scope; a directory card for anyone else must not
      // offer a registry link that would end in a 404.
      return { ...(row.p as Record<string, unknown>), canOpenRecord: Boolean(row.canOpen) };
    });
    ok(res, data);
  })
);

// ── Skill catalog ──
directory.get(
  '/skills',
  h(async (req, res) => {
    const all = req.query.all === '1';
    const data = await withActor(req, async (tx) => {
      const categories = await tx`
        select id, code, name_th, name_en, sort_order, is_active from public.skill_categories
        where ${all} or is_active order by sort_order, code`;
      const skills = await tx`
        select s.id, s.category_id, s.code, s.name_th, s.name_en, s.description, s.is_active,
               (select count(*)::int from public.member_skills ms join public.member_profiles mp on mp.member_id = ms.member_id
                  join public.members m on m.id = ms.member_id
                  where ms.skill_id = s.id and m.status = 'ACTIVE' and mp.skills_visibility = 'DIRECTORY') as listed_count
        from public.skills s where ${all} or s.is_active order by s.name_th`;
      const [{ manage }] = await tx`select app.has_org_perm('skills.catalog.manage') as manage`;
      return { categories, skills, canManage: manage };
    });
    ok(res, data);
  })
);

function categoryInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) input.text('code', { max: 30, required: true, pattern: /^[A-Z_]{2,30}$/, patternMessage: 'ใช้ A–Z และ _ 2–30 ตัว' });
  input.text('nameTh', { max: 200, required: true });
  input.text('nameEn', { max: 200, required: true });
  input.int('sortOrder', { min: 0, max: 10000 });
  input.bool('isActive');
  return input.done();
}

function skillInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) input.text('code', { max: 40, required: true, pattern: /^[A-Z0-9_]{2,40}$/, patternMessage: 'ใช้ A–Z, 0–9 และ _ 2–40 ตัว' });
  input.uuid('categoryId', { required: create });
  input.text('nameTh', { max: 200, required: true });
  input.text('nameEn', { max: 200, required: true });
  input.text('description', { max: 1000 });
  input.bool('isActive');
  return input.done();
}

directory.post(
  '/skill-categories',
  h(async (req, res) => {
    const p = categoryInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_skill_category(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  '/skill-categories/:id',
  h(async (req, res) => {
    const p = { ...categoryInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_skill_category(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
directory.post(
  '/skills',
  h(async (req, res) => {
    const p = skillInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_skill(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  '/skills/:id',
  h(async (req, res) => {
    const p = { ...skillInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_skill(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);

// ── Academic master data (faculties / majors) ──
directory.get(
  '/academics',
  h(async (req, res) => {
    const all = req.query.all === '1';
    const data = await withActor(req, async (tx) => {
      const faculties = await tx`
        select id, code, name_th, name_en, sort_order, is_active from public.faculties
        where ${all} or is_active order by sort_order, name_th`;
      const majors = await tx`
        select id, faculty_id, code, name_th, name_en, degree_level, sort_order, is_active from public.majors
        where ${all} or is_active order by sort_order, name_th`;
      const [{ manage }] = await tx`select app.has_org_perm('academics.manage') as manage`;
      return { faculties, majors, canManage: manage };
    });
    ok(res, data);
  })
);

function facultyInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) input.text('code', { max: 20, required: true, pattern: /^[A-Z0-9_]{2,20}$/, patternMessage: 'ใช้ A–Z, 0–9 และ _ 2–20 ตัว' });
  input.text('nameTh', { max: 200, required: true });
  input.text('nameEn', { max: 200, required: true });
  input.int('sortOrder', { min: 0, max: 10000 });
  input.bool('isActive');
  return input.done();
}

function majorInput(body: unknown, create: boolean) {
  const input = Input.from(body);
  if (create) {
    input.text('code', { max: 30, required: true, pattern: /^[A-Z0-9_]{2,30}$/, patternMessage: 'ใช้ A–Z, 0–9 และ _ 2–30 ตัว' });
    input.uuid('facultyId', { required: true });
  }
  input.text('nameTh', { max: 200, required: true });
  input.text('nameEn', { max: 200, required: true });
  input.oneOf('degreeLevel', DEGREE_LEVELS);
  input.int('sortOrder', { min: 0, max: 10000 });
  input.bool('isActive');
  return input.done();
}

directory.post(
  '/faculties',
  h(async (req, res) => {
    const p = facultyInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_faculty(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  '/faculties/:id',
  h(async (req, res) => {
    const p = { ...facultyInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_faculty(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
directory.post(
  '/majors',
  h(async (req, res) => {
    const p = majorInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_major(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  '/majors/:id',
  h(async (req, res) => {
    const p = { ...majorInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_major(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);

// ── Dashboard ──
directory.get(
  '/dashboard',
  h(async (req, res) => {
    const termId = qUuid(req.query as Record<string, unknown>, 'termId');
    const data = await withActor(req, async (tx) => (await tx`select app.dashboard(${termId}::uuid) as d`)[0].d);
    ok(res, data);
  })
);
