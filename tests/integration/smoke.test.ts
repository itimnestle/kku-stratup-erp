import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { reseed } from '../../server/migrations-runner';
import { as, authUser, freshDb, sqlState } from '../helpers/db';

let sql: Sql;
beforeAll(async () => {
  sql = await freshDb();
});
afterAll(async () => {
  await sql.end();
});

describe('AT-01 clean install + seed twice', () => {
  it('has the reference data exactly once after re-seeding twice', async () => {
    await reseed(sql);
    await reseed(sql);
    const [c] = await sql`
      select (select count(*)::int from public.departments) departments,
             (select count(*)::int from public.positions) positions,
             (select count(*)::int from public.roles) roles,
             (select count(*)::int from public.permissions) permissions,
             (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity) no_rls`;
    expect(c).toEqual({ departments: 6, positions: 30, roles: 7, permissions: 28, no_rls: 0 });
  });

  it('denies anon and an unlinked authenticated user', async () => {
    expect(await sqlState(as(sql, null, (tx) => tx`select * from public.departments`))).toBe('42501');
    const stranger = await authUser(sql, 'stranger@elsewhere.test');
    const rows = await as(sql, stranger, (tx) => tx`select * from public.departments`);
    expect(rows.length).toBe(0);
  });
});
