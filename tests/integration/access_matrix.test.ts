// Baseline: each synthetic actor resolves to exactly the grants and permissions the 6.2
// matrix gives them, evaluated live by app.my_access().
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState } from '../helpers/db';
import { buildWorld, myAccess, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
});
afterAll(async () => {
  await sql.end();
});

const roles = (a: { grants: { role: string }[] }) => a.grants.map((g) => g.role).sort();

describe('effective access per actor (6.2 baseline)', () => {
  it('SUPER_ADMIN holds every organization permission', async () => {
    const a = await myAccess(sql, w.superAdmin);
    expect(a.active).toBe(true);
    expect(roles(a)).toEqual(['SUPER_ADMIN']);
    expect(a.org_permissions).toEqual(expect.arrayContaining(['roles.grant', 'accounts.manage', 'audit.read', 'exports.sensitive']));
  });

  it('MEMBER_ADMIN has registry permissions but no roles/accounts/audit', async () => {
    const a = await myAccess(sql, w.memberAdmin);
    expect(roles(a)).toEqual(['MEMBER_ADMIN']);
    expect(a.org_permissions).toEqual(expect.arrayContaining(['members.create', 'members.private.read', 'invitations.manage', 'imports.manage']));
    for (const p of ['roles.grant', 'roles.read', 'accounts.manage', 'audit.read', 'exports.sensitive']) {
      expect(a.permissions).not.toContain(p);
    }
  });

  it('EXECUTIVE is term-scoped and has no private-data permission', async () => {
    const a = await myAccess(sql, w.executive);
    expect(roles(a)).toEqual(['CORE_MEMBER', 'EXECUTIVE']);
    expect(a.org_permissions).toEqual([]);
    for (const p of ['members.private.read', 'contacts.private.read', 'roles.grant', 'members.update']) {
      expect(a.permissions).not.toContain(p);
    }
  });

  it('DEPARTMENT_HEAD A is scoped to dept A only', async () => {
    const a = await myAccess(sql, w.headA);
    expect(roles(a)).toEqual(['CORE_MEMBER', 'DEPARTMENT_HEAD']);
    const head = a.grants.find((g) => g.role === 'DEPARTMENT_HEAD')!;
    expect(head.department_id).toBe(w.dept.TEC);
    expect(head.term_id).toBe(w.termId);
  });

  it('CORE_MEMBER, ADVISOR and ALUMNI get their baseline only', async () => {
    expect(roles(await myAccess(sql, w.coreA))).toEqual(['CORE_MEMBER']);
    expect(roles(await myAccess(sql, w.advisor))).toEqual(['ADVISOR']);
    const al = await myAccess(sql, w.alumni);
    expect(roles(al)).toEqual(['ALUMNI']);
    expect(al.permissions).not.toContain('directory.read');
  });

  it('pending, blocked and uninvited users are inactive with no grants', async () => {
    for (const actor of [w.pending, w.blocked, w.uninvited]) {
      const a = await myAccess(sql, actor);
      expect(a.active).toBe(false);
      expect(a.grants).toEqual([]);
      expect(a.permissions).toEqual([]);
    }
    expect((await myAccess(sql, w.blocked)).account?.status).toBe('BLOCKED');
    expect((await myAccess(sql, w.uninvited)).account).toBeNull();
  });

  it('anon cannot even call app.my_access (no usage on schema app)', async () => {
    expect(await sqlState(as(sql, null, (tx) => tx`select app.my_access()`))).toBe('42501');
  });
});
