// QA-08 performance smoke (the registry query mirrors server/p1/routes/members.ts GET /members): 2,000 synthetic members with appointments, contacts and skills.
// Budgets are deliberately loose (local embedded PostgreSQL, shared CI runners); the point is to
// catch accidental O(n²) projections or missing indexes, not to benchmark.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb } from '../helpers/db';
import { buildWorld, j, type World } from './fixtures';

const N = 2000;
let sql: Sql;
let w: World;
const timings: Record<string, number> = {};

async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  const r = await fn();
  timings[label] = Math.round(performance.now() - t0);
  return r;
}

beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
  // Bulk synthetic rows (owner connection, set-based).
  await sql`
    insert into public.members (first_name_th, last_name_th, nickname, first_name_en, last_name_en, member_type, joined_on)
    select 'สมมติ' || g, 'ทดสอบโหลด' || g, 'โหลด' || g, 'Load', 'Synthetic' || g, 'STUDENT', app.today() - 30
    from generate_series(1, ${N}) g`;
  await sql`
    insert into public.member_profiles (member_id, personal_motto)
    select id, 'คติพจน์ตัวอย่าง' from public.members where last_name_en like 'Synthetic%'`;
  await sql`
    insert into public.member_academic (member_id, faculty_id, degree_level, year_of_study)
    select id, ${w.faculty.A}, 'BACHELOR', 1 + (random() * 3)::int from public.members where last_name_en like 'Synthetic%'`;
  await sql`
    insert into public.member_skills (member_id, skill_id, proficiency)
    select m.id, s.id, 1 + (random() * 4)::int
    from public.members m cross join lateral (select id from public.skills order by random() limit 3) s
    where m.last_name_en like 'Synthetic%'`;
  await sql`
    insert into public.member_appointments (member_id, term_id, position_id, starts_on, ends_on, status, is_primary, activated_at)
    select m.id, ${w.termId}, ${w.pos.TEC_ASSOC}, ${w.termStart}::date, ${w.termEnd}::date, 'ACTIVE', true, now()
    from public.members m where m.last_name_en like 'Synthetic%'`;
  await sql`analyze`;
}, 240_000);

afterAll(async () => {
  console.info('perf smoke (ms):', JSON.stringify(timings));
  await sql.end();
});

describe(`performance smoke with ${N} synthetic members`, () => {
  it('registry page (sort + count + completion for one page) stays fast', async () => {
    const rows = await timed('members_page', () =>
      as(sql, w.superAdmin, (tx) => tx`
        select p.*, (app.completion_for(p.id) ->> 'percent')::int completion
        from (select m.id, count(*) over () total, row_number() over (order by m.first_name_th, m.last_name_th, m.id) ord
              from public.members m where m.status = 'ACTIVE'
              order by m.first_name_th, m.last_name_th, m.id limit 25 offset 1000) p
        order by p.ord`));
    expect(rows.length).toBe(25);
    expect(Number(rows[0].total)).toBeGreaterThanOrEqual(N);
    expect(timings.members_page).toBeLessThan(1000); // was ~2.6 s before 019 (per-row RLS predicates)
  });

  it('a department head (scoped RLS path) lists their department quickly', async () => {
    const rows = await timed('members_page_head', () =>
      as(sql, w.headA, (tx) => tx`select count(*)::int n from public.members m join public.member_profiles mp on mp.member_id = m.id`));
    expect(rows[0].n).toBeGreaterThanOrEqual(N);
    expect(timings.members_page_head).toBeLessThan(1000);
  });

  it('directory search with skill + text filters', async () => {
    const [{ r }] = await timed('directory_search', () =>
      as(sql, w.executive, (tx) => tx`select app.directory_search(${j({ q: 'ทดสอบโหลด1', page: 1, page_size: 24 })}::text::jsonb) r`));
    expect(r.total).toBeGreaterThan(0);
    expect(timings.directory_search).toBeLessThan(3000);
  });

  it('dashboard aggregates', async () => {
    const [{ d }] = await timed('dashboard', () => as(sql, w.superAdmin, (tx) => tx`select app.dashboard(null) d`));
    expect(d.core_team_active).toBeGreaterThanOrEqual(N);
    expect(timings.dashboard).toBeLessThan(5000);
  });

  it('org chart for the current term', async () => {
    const [{ c }] = await timed('org_chart', () => as(sql, w.superAdmin, (tx) => tx`select app.org_chart(null, null) c`));
    expect(c.nodes.length).toBeGreaterThanOrEqual(N);
    expect(timings.org_chart).toBeLessThan(5000);
  });

  it('member list filters use indexes (no seq scan on appointments by member)', async () => {
    const plan = await sql`explain select * from public.member_appointments where member_id = (select id from public.members limit 1)`;
    const text = plan.map((p) => Object.values(p)[0]).join('\n');
    expect(text).toMatch(/Index|Bitmap/);
  });
});
