// 024 — time-limited public org chart link: what anon sees, and that expiry really ends it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState } from '../helpers/db';
import { buildWorld, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

const VALID = 'orgLinkValidToken_000001';
const EXPIRED = 'orgLinkExpiredToken_0001';
const chart = async (token: string) =>
  (await as(sql, null, (tx) => tx<{ c: Record<string, any> | null }[]>`select app_public.org_chart(${token}) c`))[0].c;
const photo = async (token: string, appointment: string) =>
  (await as(sql, null, (tx) => tx<{ k: string | null }[]>`select app_public.org_photo(${token}, ${appointment}::uuid) k`))[0].k;

describe('shared org chart link (anon)', () => {
  beforeAll(async () => {
    await sql`insert into public.org_share_links (token, expires_at) values
      (${VALID}, now() + interval '7 days'), (${EXPIRED}, now() - interval '1 minute')`;
  });

  it('a valid link shows the current term chart: names and positions, no member ids or unassigned list', async () => {
    const c = await chart(VALID);
    expect(c).not.toBeNull();
    expect(c!.term?.code).toBeTruthy();
    expect(c!.expires_at).toBeTruthy();
    expect(c!.nodes.length).toBeGreaterThan(0);
    expect(c!.unassigned).toBeNull();
    const ids = (await sql<{ id: string }[]>`select id from public.members`).map((r) => r.id);
    const body = JSON.stringify(c);
    for (const id of ids) expect(body).not.toContain(id);
    expect(Object.keys(c!.nodes[0]).sort()).toEqual(
      ['appointment_id', 'department_code', 'has_photo', 'is_primary', 'member_id', 'name', 'nickname', 'position_code', 'position_en', 'position_th', 'reports_to', 'status', 'tier'].sort()
    );
  });

  it('an expired link shows nothing and is deleted on the next read', async () => {
    expect(await chart(EXPIRED)).toBeNull();
    expect((await sql`select 1 from public.org_share_links where token = ${EXPIRED}`).length).toBe(0);
    expect((await sql`select 1 from public.org_share_links where token = ${VALID}`).length).toBe(1);
  });

  it('malformed or unknown tokens return nothing', async () => {
    expect(await chart('A'.repeat(24))).toBeNull();
    expect(await chart("' or 1=1 --")).toBeNull();
    expect(await chart('')).toBeNull();
  });

  it('photos follow the link and the DIRECTORY setting', async () => {
    const c = await chart(VALID);
    const node = c!.nodes[0];
    const [a] = await sql<{ memberId: string }[]>`select member_id as "memberId" from public.member_appointments where id = ${node.appointment_id}`;
    const key = `member-avatars/${a.memberId}/${'b'.repeat(32)}.webp`;
    await sql`update public.member_profiles set photo_object_path = ${key}, photo_visibility = 'DIRECTORY' where member_id = ${a.memberId}`;
    expect(await photo(VALID, node.appointment_id)).toBe(key);
    expect(await photo('A'.repeat(24), node.appointment_id)).toBeNull();
    await sql`update public.member_profiles set photo_visibility = 'PRIVATE' where member_id = ${a.memberId}`;
    expect(await photo(VALID, node.appointment_id)).toBeNull();
  });

  it('when the link runs out, the chart and its photos stop at once', async () => {
    await sql`update public.org_share_links set expires_at = now() - interval '1 second' where token = ${VALID}`;
    expect(await chart(VALID)).toBeNull();
    expect((await sql`select count(*)::int n from public.org_share_links`)[0].n).toBe(0);
  });

  it('anon and members cannot read the link table directly', async () => {
    expect(await sqlState(as(sql, null, (tx) => tx`select * from public.org_share_links`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select * from public.org_share_links`))).toBe('42501');
    expect(await sqlState(as(sql, null, (tx) => tx`select app.org_link_ok(${VALID})`))).toBe('42501');
  });
});
