import fs from 'node:fs';
import path from 'node:path';
import type { Sql } from 'postgres';

export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, 'migrations');

/**
 * Applies server/migrations/*.sql in filename order, each once, each in its own transaction,
 * recording them in public.schema_migrations. Never drops or resets anything by itself.
 */
export async function applyMigrations(
  sql: Sql,
  opts: { dir?: string; log?: (msg: string) => void } = {}
): Promise<number> {
  const dir = opts.dir ?? MIGRATIONS_DIR;
  const log = opts.log ?? (() => {});
  await sql`
    create table if not exists public.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`;
  await sql`alter table public.schema_migrations enable row level security`;
  await sql.unsafe('revoke all on table public.schema_migrations from public');
  for (const role of ['anon', 'authenticated']) {
    const [exists] = await sql`select 1 from pg_roles where rolname = ${role}`;
    if (exists) await sql.unsafe(`revoke all on table public.schema_migrations from ${role}`);
  }

  const applied = new Set(
    (await sql<{ name: string }[]>`select name from public.schema_migrations`).map((r) => r.name)
  );
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    await sql.begin(async (tx) => {
      await tx.file(path.join(dir, file)).simple();
      await tx`insert into public.schema_migrations (name) values (${file})`;
    });
    log(`✓ applied ${file}`);
    count++;
  }
  return count;
}

/** Re-runs the idempotent reference seed (departments, positions, skills, roles, matrix). */
export async function reseed(sql: Sql): Promise<void> {
  await sql.begin(async (tx) => {
    await tx.file(path.join(MIGRATIONS_DIR, '015_p1_seeds.sql')).simple();
  });
}
