/** Clean-install check: throw-away cluster → shim → all migrations → reseed twice → counts. */
import { cloneDatabase, connect, createMigratedDatabase, startCluster } from '../tests/helpers/pg';
import { reseed } from '../server/migrations-runner';

const cluster = await startCluster();
try {
  const n = await createMigratedDatabase(cluster.port, 'kku_check');
  const sql = connect(cluster.port, 'kku_check');
  await reseed(sql);
  await reseed(sql);
  const [c] = await sql`
    select
      (select count(*) from information_schema.tables where table_schema = 'public' and table_name = any (array[
        'faculties','majors','departments','positions','skill_categories','skills','members','member_profiles',
        'member_academic','member_private','member_contacts','member_skills','academic_terms','member_appointments',
        'user_accounts','roles','permissions','role_permissions','user_role_grants','invitations','audit_logs','import_jobs'])) as phase1_tables,
      (select count(*) from public.departments) as departments,
      (select count(*) from public.positions) as positions,
      (select count(*) from public.skill_categories) as skill_categories,
      (select count(*) from public.skills) as skills,
      (select count(*) from public.roles) as roles,
      (select count(*) from public.permissions) as permissions,
      (select count(*) from public.role_permissions) as role_permissions,
      (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tables_without_rls`;
  console.log(JSON.stringify({ migrations: n, ...c }, null, 2));
  if (process.argv.includes('--demo')) {
    await sql.file(new URL('../server/seeds/demo.sql', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).simple();
    const [d] = await sql`select (select count(*) from public.members) members, (select count(*) from public.member_appointments) appointments,
      (select count(*) from public.user_role_grants) grants, (select count(*) from public.user_accounts) accounts`;
    console.log('demo', d);
  }
  await sql.end();
  void cloneDatabase;
} finally {
  await cluster.stop();
}
