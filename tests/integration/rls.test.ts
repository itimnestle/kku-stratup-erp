// Row-level security, table/column/function privileges and the 6.4 adversarial reads:
// AT-12 (contacts across actors), AT-23 (forged scope / direct relation reads),
// anon lock-out, no client writes, hidden columns, append-only audit.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import { buildWorld, j, type World } from './fixtures';

const P1_TABLES = [
  'faculties', 'majors', 'departments', 'positions', 'skill_categories', 'skills',
  'members', 'member_profiles', 'member_academic', 'member_private', 'member_contacts', 'member_skills',
  'academic_terms', 'member_appointments',
  'user_accounts', 'roles', 'permissions', 'role_permissions', 'user_role_grants',
  'invitations', 'audit_logs', 'import_jobs',
];

let sql: Sql;
let w: World;
let legacyTables: string[] = [];
let firstColumn: Record<string, string> = {};
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
  // Generate a little audit trail and an invitation/import so hidden columns have rows.
  await as(sql, w.memberAdmin, (tx) => tx`select app.create_invitation(${w.targetB.memberId}, 'target.b.login@club.test')`);
  await as(sql, w.memberAdmin, (tx) => tx`select app.stage_import(${j({
    idempotency_key: 'rls-probe-0001', file_sha256: 'a'.repeat(64), mode: 'CREATE_ONLY',
    row_count: 1, valid_count: 1, error_count: 0, rows: [{ first_name_th: 'นำเข้า', last_name_th: 'ทดสอบลับ', member_type: 'OTHER' }],
  })}::text::jsonb)`);
  // Setup metadata (catalog only): which public tables are legacy, and a column per table.
  const t = await sql<{ tablename: string }[]>`select tablename from pg_tables where schemaname = 'public' order by 1`;
  legacyTables = t.map((r) => r.tablename).filter((n) => !P1_TABLES.includes(n) && n !== 'schema_migrations');
  const cols = await sql<{ table_name: string; column_name: string }[]>`
    select distinct on (table_name) table_name, column_name from information_schema.columns
    where table_schema = 'public' order by table_name, ordinal_position`;
  firstColumn = Object.fromEntries(cols.map((c) => [c.table_name, c.column_name]));
});
afterAll(async () => {
  await sql.end();
});

const ids = (rows: { member_id?: string; id?: string }[]) => rows.map((r) => r.member_id ?? r.id).sort();

describe('anon is locked out', () => {
  it('anon gets 42501 selecting any Phase 1 table (and schema_migrations)', async () => {
    for (const t of [...P1_TABLES, 'schema_migrations']) {
      expect(await sqlState(as(sql, null, (tx) => tx.unsafe(`select * from public.${t} limit 1`))), t).toBe('42501');
    }
  });

  it('anon gets 42501 on app.* functions (no usage on schema app)', async () => {
    const calls: ((tx: any) => any)[] = [
      (tx) => tx`select app.today()`,
      (tx) => tx`select app.my_access()`,
      (tx) => tx`select app.ensure_user_account()`,
      (tx) => tx`select app.accept_invitation(${'a'.repeat(64)})`,
      (tx) => tx`select app.directory_search('{}'::jsonb)`,
      (tx) => tx`select app.dashboard(null)`,
      (tx) => tx`select app.is_active_account()`,
      (tx) => tx`select * from app.config`,
    ];
    for (const c of calls) expect(await sqlState(as(sql, null, c))).toBe('42501');
  });
});

describe('internal helpers are not callable by clients', () => {
  it('even SUPER_ADMIN cannot call grants_for / audit / write_* / config_value / assert helpers directly', async () => {
    const calls: ((tx: any) => any)[] = [
      (tx) => tx`select * from app.grants_for(${w.headA.id})`,
      (tx) => tx`select app.audit('member.create', 'member', null)`,
      (tx) => tx`select app.write_private(${w.targetA.memberId}, ${j({ student_id: '1' })}::text::jsonb)`,
      (tx) => tx`select app.ensure_baseline_grant(${w.targetA.apptId})`,
      (tx) => tx`select app.revoke_appointment_grants(${w.headA.apptId}, 'x')`,
      (tx) => tx`select app.config_value('allowed_email_domains')`,
      (tx) => tx`select app.directory_card(${w.targetA.memberId}, true)`,
      (tx) => tx`select app.profile_completion(${w.targetA.memberId})`,
      (tx) => tx`select * from app.config`,
    ];
    for (const c of calls) expect(await sqlState(as(sql, w.superAdmin, c))).toBe('42501');
  });
});

describe('no direct client writes', () => {
  it('authenticated (even SUPER_ADMIN) cannot INSERT / UPDATE / DELETE / TRUNCATE any Phase 1 table', async () => {
    for (const t of P1_TABLES) {
      const c = firstColumn[t];
      expect(await sqlState(as(sql, w.superAdmin, (tx) => tx.unsafe(`insert into public.${t} default values`))), `insert ${t}`).toBe('42501');
      expect(await sqlState(as(sql, w.superAdmin, (tx) => tx.unsafe(`update public.${t} set ${c} = ${c}`))), `update ${t}`).toBe('42501');
      expect(await sqlState(as(sql, w.superAdmin, (tx) => tx.unsafe(`delete from public.${t}`))), `delete ${t}`).toBe('42501');
      expect(await sqlState(as(sql, w.superAdmin, (tx) => tx.unsafe(`truncate public.${t}`))), `truncate ${t}`).toBe('42501');
    }
  });

  it('the member-code sequence cannot be advanced by clients', async () => {
    expect(await sqlState(as(sql, w.superAdmin, (tx) => tx`select nextval('public.member_code_seq')`))).toBe('42501');
  });

  // FIXED in 017 — was a DEFECT (001_erp.sql – 003_core_team.sql): the 13 legacy public tables (profiles, budgets,
  // transactions, events, assets, loans, teams, tasks, announcements, documents, doc_counters,
  // event_attendees, team_members) keep Supabase's default ALL privileges for anon and
  // authenticated. RLS (no policies) hides their rows, but TRUNCATE is not subject to RLS, so
  // anon can wipe them; anon also gets 0 rows instead of 42501 (spec 6.3.1: revoke
  // unnecessary grants from anon/authenticated).
  const legacy: Record<string, { anonSelect: string; anonTruncate: string; authUpdate: string }> = {};
  it('probe: anon/authenticated privileges on legacy public tables (records the outcome)', async () => {
    expect(legacyTables.length).toBeGreaterThan(0);
    for (const t of legacyTables) {
      legacy[t] = {
        anonSelect: await sqlState(as(sql, null, (tx) => tx.unsafe(`select * from public.${t} limit 1`))),
        anonTruncate: await sqlState(as(sql, null, (tx) => tx.unsafe(`truncate public.${t} cascade`))),
        authUpdate: await sqlState(as(sql, w.coreA, (tx) => tx.unsafe(`update public.${t} set ${firstColumn[t]} = ${firstColumn[t]}`))),
      };
      for (const v of Object.values(legacy[t])) expect(['OK', '42501']).toContain(v);
    }
  });
  // Fixed in 017 (all client privileges on legacy tables revoked).
  it('legacy public tables deny anon/authenticated outright (42501), including TRUNCATE', () => {
    for (const [t, r] of Object.entries(legacy)) {
      expect(r, t).toEqual({ anonSelect: '42501', anonTruncate: '42501', authUpdate: '42501' });
    }
  });
});

describe('hidden columns', () => {
  it('invitations.token_hash is not selectable, even by an invitations.manage holder', async () => {
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select token_hash from public.invitations`))).toBe('42501');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select * from public.invitations`))).toBe('42501');
    expect(await sqlState(as(sql, w.superAdmin, (tx) => tx`select token_hash from public.invitations`))).toBe('42501');
    const ok = await as(sql, w.memberAdmin, (tx) => tx`select id, status from public.invitations`);
    expect(ok.length).toBe(1);
  });

  it('import_jobs.staged_rows is not selectable, even by the uploader', async () => {
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select staged_rows from public.import_jobs`))).toBe('42501');
    expect(await sqlState(as(sql, w.memberAdmin, (tx) => tx`select * from public.import_jobs`))).toBe('42501');
    const ok = await as(sql, w.memberAdmin, (tx) => tx`select id, status, row_count from public.import_jobs`);
    expect(ok.length).toBe(1);
  });

  it('other actors see no invitations or import jobs at all', async () => {
    for (const actor of [w.executive, w.headA, w.coreA, w.advisor]) {
      expect((await as(sql, actor, (tx) => tx`select id from public.invitations`)).length).toBe(0);
      expect((await as(sql, actor, (tx) => tx`select id from public.import_jobs`)).length).toBe(0);
    }
  });
});

describe('audit_logs are append-only', () => {
  it('the owner itself cannot UPDATE or DELETE audit rows (trigger raises 42501)', async () => {
    const [{ n }] = await sql`select count(*)::int n from public.audit_logs`;
    expect(n).toBeGreaterThan(0);
    expect(await sqlState(sql`update public.audit_logs set reason = 'แก้ประวัติ'`)).toBe('42501');
    expect(await sqlState(sql`delete from public.audit_logs`)).toBe('42501');
    const [{ n: after }] = await sql`select count(*)::int n from public.audit_logs`;
    expect(after).toBe(n);
  });

  it('only SUPER_ADMIN (audit.read) can read audit rows', async () => {
    expect((await as(sql, w.superAdmin, (tx) => tx`select id from public.audit_logs`)).length).toBeGreaterThan(0);
    for (const actor of [w.memberAdmin, w.executive, w.headA, w.coreA, w.advisor, w.alumni]) {
      expect((await as(sql, actor, (tx) => tx`select id from public.audit_logs`)).length).toBe(0);
    }
  });

  it('audit metadata never contains the student IDs or contact values written through RPCs', async () => {
    const rows = await as(sql, w.superAdmin, (tx) => tx<{ m: string }[]>`select metadata::text || coalesce(reason, '') m from public.audit_logs`);
    const blob = rows.map((r) => r.m).join('\n');
    for (const s of ['target.b.login@club.test', 'ทดสอบลับ']) expect(blob).not.toContain(s);
  });
});

describe('6.4 core member reading private data', () => {
  it('sees only their own member_private / profile / academic / skills / account / grants rows', async () => {
    const me = w.coreA.memberId!;
    for (const t of ['member_private', 'member_profiles', 'member_academic', 'member_skills']) {
      const r = await as(sql, w.coreA, (tx) => tx.unsafe(`select distinct member_id from public.${t}`));
      expect(ids(r as never), t).toEqual([me]);
    }
    expect(ids(await as(sql, w.coreA, (tx) => tx`select id from public.members`))).toEqual([me]);
    expect((await as(sql, w.coreA, (tx) => tx`select user_id from public.user_accounts`)).map((r) => r.user_id)).toEqual([w.coreA.id]);
    const g = await as(sql, w.coreA, (tx) => tx`select distinct user_id from public.user_role_grants`);
    expect(g.map((r) => r.user_id)).toEqual([w.coreA.id]);
  });

  it('a filter, join or count on another member returns nothing private', async () => {
    const t = w.targetA.memberId;
    expect(await as(sql, w.coreA, (tx) => tx`select student_id from public.member_private where member_id = ${t}`)).toEqual([]);
    expect(await as(sql, w.coreA, (tx) => tx`select count(*)::int n from public.member_private where student_id = ${w.secret.studentIdA}`)).toEqual([{ n: 0 }]);
    expect(await as(sql, w.coreA, (tx) => tx`
      select c.value from public.member_contacts c join public.members m on m.id = c.member_id where c.visibility = 'PRIVATE'`)).toEqual([
      { value: '+66000000606' }, // own phone only (the join to members is self-only too)
    ]);
    expect(await as(sql, w.coreA, (tx) => tx`select id from public.audit_logs`)).toEqual([]);
  });

  it('only sees own appointment history (appointments.read is SELF for CORE_MEMBER)', async () => {
    const r = await as(sql, w.coreA, (tx) => tx`select member_id from public.member_appointments`);
    expect([...new Set(r.map((x) => x.member_id))]).toEqual([w.coreA.memberId]);
  });
});

describe('6.4 Executive and private identifiers', () => {
  it('reads term members but no student IDs and no PRIVATE contacts of others', async () => {
    const members = ids(await as(sql, w.executive, (tx) => tx`select id from public.members`));
    expect(members).toEqual(expect.arrayContaining([w.targetA.memberId, w.targetB.memberId, w.headA.memberId, w.headB.memberId]));
    const priv = await as(sql, w.executive, (tx) => tx`select member_id from public.member_private`);
    expect(ids(priv)).toEqual([w.executive.memberId]);
    const pc = await as(sql, w.executive, (tx) => tx`select value from public.member_contacts where visibility = 'PRIVATE'`);
    expect(pc).toEqual([]);
  });
});

describe('AT-12 contacts by visibility, across actors', () => {
  const values = (rows: { value: string }[]) => rows.map((r) => r.value).sort();
  const viaTable = async (actor: Actor | null, member: string) =>
    values(await as(sql, actor, (tx) => tx<{ value: string }[]>`select value from public.member_contacts where member_id = ${member}`));
  const viaProfile = async (actor: Actor, member: string) => {
    const [{ p }] = await as(sql, actor, (tx) => tx<{ p: any }[]>`select app.directory_profile(${member}) p`);
    return { contacts: (p.contacts as { value: string }[]).map((c) => c.value).sort(), raw: JSON.stringify(p) };
  };

  it('direct SELECT on member_contacts of a dept A member returns exactly the allowed values', async () => {
    const { phoneA: P, lineA: L, mailA: D } = w.secret;
    const expected: [string, Actor, string[]][] = [
      ['SUPER_ADMIN (contacts.private.read O)', w.superAdmin, [P, L, D]],
      ['MEMBER_ADMIN (contacts.private.read O)', w.memberAdmin, [P, L, D]],
      ['EXECUTIVE (members.read T, no private)', w.executive, [L, D]],
      ['Head A (same dept)', w.headA, [L, D]],
      ['Head B (other dept)', w.headB, [D]],
      ['Core A (same dept)', w.coreA, [L, D]],
      ['ADVISOR (directory only)', w.advisor, [D]],
      ['ALUMNI (no directory)', w.alumni, []],
      ['pending', w.pending, []],
      ['blocked', w.blocked, []],
      ['uninvited', w.uninvited, []],
    ];
    for (const [label, actor, want] of expected) {
      expect(await viaTable(actor, w.targetA.memberId), label).toEqual([...want].sort());
    }
    expect(await sqlState(as(sql, null, (tx) => tx`select value from public.member_contacts`))).toBe('42501');
  });

  it('the owner of a contact always sees their own PRIVATE values', async () => {
    expect(await viaTable(w.coreA, w.coreA.memberId!)).toEqual(['+66000000606']);
    expect(await viaTable(w.headA, w.headA.memberId!)).toEqual(['+66000000404']);
  });

  it('app.directory_profile never returns PRIVATE contacts or student IDs, and DEPARTMENT only to the same department', async () => {
    const { phoneA: P, lineA: L, mailA: D, studentIdA } = w.secret;
    const expected: [string, Actor, string[]][] = [
      ['SUPER_ADMIN', w.superAdmin, [D]],
      ['MEMBER_ADMIN', w.memberAdmin, [D]],
      ['EXECUTIVE', w.executive, [D]],
      ['Head A', w.headA, [L, D]],
      ['Head B', w.headB, [D]],
      ['Core A', w.coreA, [L, D]],
      ['ADVISOR', w.advisor, [D]],
    ];
    for (const [label, actor, want] of expected) {
      const r = await viaProfile(actor, w.targetA.memberId);
      expect(r.contacts, label).toEqual([...want].sort());
      expect(r.raw, label).not.toContain(P);
      expect(r.raw, label).not.toContain(studentIdA);
      expect(r.raw, label).not.toContain('student_id');
    }
    for (const actor of [w.alumni, w.pending, w.blocked, w.uninvited]) {
      expect(await sqlState(as(sql, actor, (tx) => tx`select app.directory_profile(${w.targetA.memberId})`))).toBe('42501');
    }
  });

  it('a member who hides their skills / academic data is projected without them', async () => {
    await sql`update public.member_profiles set skills_visibility = 'PRIVATE', academic_visibility = 'PRIVATE' where member_id = ${w.targetB.memberId}`;
    const [{ p }] = await as(sql, w.coreA, (tx) => tx`select app.directory_profile(${w.targetB.memberId}) p`);
    expect(p.skills).toBeUndefined();
    expect(p.academic).toBeUndefined();
    // and filtering by the hidden faculty cannot reveal them
    const [{ r }] = await as(sql, w.coreA, (tx) => tx`select app.directory_search(${j({ faculty_id: w.faculty.B })}::text::jsonb) r`);
    expect(r.items.map((i: any) => i.id)).not.toContain(w.targetB.memberId);
    await sql`update public.member_profiles set skills_visibility = 'DIRECTORY', academic_visibility = 'DIRECTORY' where member_id = ${w.targetB.memberId}`;
  });
});

describe('AT-23 forged scope and direct relation queries', () => {
  it('Head A cannot read dept B members, profiles, academic, private rows, skills or appointments directly', async () => {
    const b = w.targetB.memberId;
    for (const [t, col] of [
      ['members', 'id'], ['member_profiles', 'member_id'], ['member_academic', 'member_id'],
      ['member_private', 'member_id'], ['member_skills', 'member_id'], ['member_appointments', 'member_id'],
    ] as const) {
      const r = await as(sql, w.headA, (tx) => tx.unsafe(`select 1 from public.${t} where ${col} = $1`, [b]));
      expect(r.length, t).toBe(0);
    }
  });

  it('Head A can read dept A members but still not their student IDs', async () => {
    const a = w.targetA.memberId;
    expect((await as(sql, w.headA, (tx) => tx`select 1 from public.members where id = ${a}`)).length).toBe(1);
    expect((await as(sql, w.headA, (tx) => tx`select 1 from public.member_appointments where member_id = ${a}`)).length).toBe(1);
    expect((await as(sql, w.headA, (tx) => tx`select student_id from public.member_private where member_id = ${a}`)).length).toBe(0);
  });

  it('a join from an allowed table to a restricted one does not widen access', async () => {
    const r = await as(sql, w.headA, (tx) => tx`
      select m.id, p.student_id from public.members m left join public.member_private p on p.member_id = m.id
      where p.student_id is not null`);
    expect(r).toEqual([{ id: w.headA.memberId, student_id: '000000004-0' }]); // only self
    const all = ids(await as(sql, w.headA, (tx) => tx`select id from public.members`));
    expect(all).not.toContain(w.targetB.memberId);
    expect(all).toContain(w.targetA.memberId);
  });

  it('the internal directory projection across departments stays safe (no private / department-only values of B)', async () => {
    const [{ r }] = await as(sql, w.headA, (tx) => tx`select app.directory_search(${j({ department_code: 'MKT', page_size: 100 })}::text::jsonb) r`);
    expect(r.items.map((i: any) => i.id)).toContain(w.targetB.memberId);
    const raw = JSON.stringify(r);
    for (const s of [w.secret.phoneB, w.secret.lineB, w.secret.studentIdB]) expect(raw).not.toContain(s);
  });

  it('aggregates for another term or department are refused (no client-chosen scope)', async () => {
    expect(await sqlState(as(sql, w.headA, (tx) => tx`select app.dashboard(${w.prevTermId})`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select app.dashboard(${w.prevTermId})`))).toBe('42501');
    expect(await sqlState(as(sql, w.executive, (tx) => tx`select app.dashboard(${w.prevTermId})`))).toBe('42501');
  });

  it('Executive cannot read audit logs or grant roles', async () => {
    expect((await as(sql, w.executive, (tx) => tx`select id from public.audit_logs`)).length).toBe(0);
    expect(await sqlState(as(sql, w.executive, (tx) => tx`select app.grant_role(${j({ user_id: w.coreA.id, role_code: 'MEMBER_ADMIN', scope_type: 'ORGANIZATION', reason: 'มอบสิทธิ์ข้ามขอบเขต' })}::text::jsonb)`))).toBe('42501');
  });
});

describe('alumni and advisor reads', () => {
  it('ALUMNI sees only self, including own past appointment history', async () => {
    expect(ids(await as(sql, w.alumni, (tx) => tx`select id from public.members`))).toEqual([w.alumni.memberId]);
    const h = await as(sql, w.alumni, (tx) => tx`select member_id, status from public.member_appointments`);
    expect(h).toEqual([{ member_id: w.alumni.memberId, status: 'CLOSED' }]);
    expect(await sqlState(as(sql, w.alumni, (tx) => tx`select app.directory_search('{}'::jsonb)`))).toBe('42501');
  });

  it('ADVISOR sees only self in the registry and no appointment rows', async () => {
    expect(ids(await as(sql, w.advisor, (tx) => tx`select id from public.members`))).toEqual([w.advisor.memberId]);
    expect((await as(sql, w.advisor, (tx) => tx`select id from public.member_appointments`)).length).toBe(0);
  });

  // FIXED in 017 — was a DEFECT (010_p1_authz_and_rls.sql, *_read policies on master data): master data and the role
  // catalog are readable by any ACTIVE account (`app.is_active_account()`), but the 6.2 matrix
  // gives ALUMNI no organization.read. An alumni account can list departments, positions,
  // terms, faculties, roles and the permission matrix.
  // 017: departments/positions/terms need an organizational permission, except the rows the
  // caller's own appointment history references; the role catalog needs a roles/accounts permission.
  it('ALUMNI reads no role catalog and only the org rows of their own appointment history', async () => {
    const r = await as(sql, w.alumni, (tx) => tx`
      select (select count(*)::int from public.role_permissions) as rp,
             (select count(*)::int from public.roles) as roles,
             (select count(*)::int from public.departments d where not exists (
                select 1 from public.member_appointments a join public.positions p on p.id = a.position_id
                where a.member_id = ${w.alumni.memberId} and p.department_id = d.id)) as foreign_depts,
             (select count(*)::int from public.academic_terms) as terms,
             (select count(*)::int from public.positions) as positions`);
    expect(r[0]).toMatchObject({ rp: 0, roles: 0, foreign_depts: 0 });
    expect(r[0].terms).toBeLessThanOrEqual(1);
    expect(r[0].positions).toBeLessThanOrEqual(1);
  });
});
