// Imports: AT-19 (invalid preview cannot commit, no partial data, idempotent repeat,
// idempotency-key reuse with another file), re-authorization on commit, expiry.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import { addAccount, addGrant, addMember, buildWorld, j, thaiSurname, uniq, versionOf, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

const hex = (c: string) => c.repeat(64);
const row = (last: string, extra: object = {}) => ({
  first_name_th: 'นำเข้า', last_name_th: last, member_type: 'STUDENT',
  academic: { faculty_id: w.faculty.A, major_id: w.major.A, year_of_study: 1 }, ...extra,
});
interface Stage { key: string; hash: string; rows: object[]; errors?: number; mode?: 'CREATE_ONLY' | 'UPDATE' }
const stage = (actor: Actor | null, s: Stage) =>
  as(sql, actor, async (tx) => (await tx<{ r: { id: string; status: string; reused: boolean } }[]>`
    select app.stage_import(${j({
      idempotency_key: s.key, file_sha256: s.hash, mode: s.mode ?? 'CREATE_ONLY',
      row_count: s.rows.length + (s.errors ?? 0), valid_count: s.rows.length, error_count: s.errors ?? 0,
      summary: { errors: s.errors ? [{ row: 2, code: 'FACULTY_MAJOR_MISMATCH' }] : [] }, rows: s.rows,
    })}::text::jsonb) r`)[0].r);
const commit = (actor: Actor | null, job: string) =>
  as(sql, actor, async (tx) => (await tx<{ r: any }[]>`select app.commit_import(${job}) r`)[0].r);
const countBySurname = async (last: string) =>
  (await as(sql, w.memberAdmin, (tx) => tx<{ n: number }[]>`select count(*)::int n from public.members where last_name_th = ${last}`))[0].n;
const jobStatus = async (actor: Actor, job: string) =>
  (await as(sql, actor, (tx) => tx<{ status: string }[]>`select status from public.import_jobs where id = ${job}`))[0]?.status;

describe('AT-19 import preview and commit', () => {
  it('only imports.manage holders can stage', async () => {
    const s = { key: 'deny-key-0001', hash: hex('1'), rows: [row(thaiSurname())] };
    for (const actor of [w.executive, w.headA, w.coreA, w.advisor, w.alumni, w.pending, w.blocked, w.uninvited, null]) {
      expect(await sqlState(stage(actor, s))).toBe('42501');
    }
  });

  it('a preview with validation errors cannot be committed and creates nothing', async () => {
    const last = thaiSurname();
    const job = await stage(w.memberAdmin, { key: 'with-errors-0001', hash: hex('2'), rows: [row(last)], errors: 1 });
    expect(job.status).toBe('VALIDATED');
    expect(await sqlState(commit(w.memberAdmin, job.id))).toBe('KK422');
    expect(await countBySurname(last)).toBe(0);
  });

  it('a valid preview commits once; repeating the commit is idempotent (no duplicates)', async () => {
    const [a, b] = [thaiSurname(), thaiSurname()];
    const job = await stage(w.memberAdmin, { key: 'valid-import-0001', hash: hex('3'), rows: [row(a), row(b)] });
    const first = await commit(w.memberAdmin, job.id);
    expect(first).toMatchObject({ status: 'COMPLETED', created: 2, repeated: false });
    const again = await commit(w.memberAdmin, job.id);
    expect(again).toMatchObject({ status: 'COMPLETED', created: 2, repeated: true });
    expect(await countBySurname(a)).toBe(1);
    expect(await countBySurname(b)).toBe(1);
    // Staged PII is cleared after completion.
    const [{ staged }] = await sql`select staged_rows is null staged from public.import_jobs where id = ${job.id}`;
    expect(staged).toBe(true);
  });

  it('re-staging with the same idempotency key and same file returns the same job', async () => {
    const s = { key: 'same-key-0001', hash: hex('4'), rows: [row(thaiSurname())] };
    const one = await stage(w.memberAdmin, s);
    const two = await stage(w.memberAdmin, s);
    expect(two).toEqual({ id: one.id, status: 'VALIDATED', reused: true });
  });

  it('the same idempotency key with a different file hash is a conflict (KK409)', async () => {
    await stage(w.memberAdmin, { key: 'conflict-key-01', hash: hex('5'), rows: [row(thaiSurname())] });
    expect(await sqlState(stage(w.memberAdmin, { key: 'conflict-key-01', hash: hex('6'), rows: [row(thaiSurname())] }))).toBe('KK409');
  });

  it('idempotency keys are per uploader: another admin may reuse the key', async () => {
    const r = await stage(w.superAdmin, { key: 'conflict-key-01', hash: hex('7'), rows: [row(thaiSurname())] });
    expect(r.reused).toBe(false);
  });

  it('another admin cannot see or commit someone else\'s job', async () => {
    const job = await stage(w.memberAdmin, { key: 'not-yours-0001', hash: hex('8'), rows: [row(thaiSurname())] });
    expect(await jobStatus(w.superAdmin, job.id)).toBeUndefined();
    expect(await sqlState(commit(w.superAdmin, job.id))).toBe('KK404');
    expect(await jobStatus(w.memberAdmin, job.id)).toBe('VALIDATED');
  });

  it('a commit that fails part-way leaves no partial data; the job can then be marked FAILED', async () => {
    const [ok, bad] = [thaiSurname(), thaiSurname()];
    // The second row only fails inside the database (faculty A + major B).
    const job = await stage(w.memberAdmin, {
      key: 'partial-fail-01', hash: hex('9'),
      rows: [row(ok), row(bad, { academic: { faculty_id: w.faculty.A, major_id: w.major.B } })],
    });
    expect(await sqlState(commit(w.memberAdmin, job.id))).toBe('23503');
    expect(await countBySurname(ok)).toBe(0);
    expect(await countBySurname(bad)).toBe(0);
    expect(await jobStatus(w.memberAdmin, job.id)).toBe('VALIDATED');
    await as(sql, w.memberAdmin, (tx) => tx`select app.fail_import(${job.id}, 'DB_CONSTRAINT')`);
    expect(await jobStatus(w.memberAdmin, job.id)).toBe('FAILED');
    expect(await sqlState(commit(w.memberAdmin, job.id))).toBe('KK409');
  });

  it('commit re-checks authorization: a revoked importer cannot commit their own preview', async () => {
    const m = await addMember(sql);
    const importer = await addAccount(sql, `${uniq('importer')}@club.test`, m);
    const g = await addGrant(sql, w, importer.id, 'MEMBER_ADMIN');
    const last = thaiSurname();
    const job = await stage(importer, { key: 'reauth-key-001', hash: hex('a'), rows: [row(last)] });
    await as(sql, w.superAdmin, async (tx) => tx`select app.revoke_role(${g}, 1, 'สิ้นสุดหน้าที่นำเข้าข้อมูล')`);
    expect(await sqlState(commit(importer, job.id))).toBe('42501');
    expect(await countBySurname(last)).toBe(0);
  });

  it('an expired preview cannot be committed', async () => {
    const job = await stage(w.memberAdmin, { key: 'expired-key-01', hash: hex('b'), rows: [row(thaiSurname())] });
    await sql`update public.import_jobs set expires_at = now() - interval '1 minute' where id = ${job.id}`;
    expect(await sqlState(commit(w.memberAdmin, job.id))).toBe('KK409');
  });

  it('UPDATE mode is version-checked per row (stale row aborts the whole commit)', async () => {
    const [{ member_code }] = await sql`select member_code from public.members where id = ${w.targetB.memberId}`;
    const v = await versionOf(sql, 'members', w.targetB.memberId);
    const stale = await stage(w.memberAdmin, {
      key: 'update-stale-01', hash: hex('c'), mode: 'UPDATE',
      rows: [{ member_code, expected_version: Number(v) - 1 + 100, nickname: 'นำเข้าแก้' }],
    });
    expect(await sqlState(commit(w.memberAdmin, stale.id))).toBe('KK409');
    const fresh = await stage(w.memberAdmin, {
      key: 'update-fresh-01', hash: hex('d'), mode: 'UPDATE', rows: [{ member_code, expected_version: Number(v), nickname: 'นำเข้าแก้' }],
    });
    expect(await commit(w.memberAdmin, fresh.id)).toMatchObject({ updated: 1, created: 0 });
    const [mm] = await as(sql, w.memberAdmin, (tx) => tx`select nickname from public.members where id = ${w.targetB.memberId}`);
    expect(mm.nickname).toBe('นำเข้าแก้');
  });

  it('the audit trail records the import without any row content', async () => {
    const rows = await as(sql, w.superAdmin, (tx) => tx<{ m: string }[]>`select metadata::text m from public.audit_logs where action like 'import.%'`);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => !r.m.includes('นำเข้า'))).toBe(true);
  });
});
