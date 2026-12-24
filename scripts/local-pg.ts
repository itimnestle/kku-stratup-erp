/** LOCAL ONLY — shared helper that starts the persistent embedded PostgreSQL in .local/pg-data. */
import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { applyMigrations } from '../server/migrations-runner';

export const root = path.resolve(import.meta.dirname, '..');
export const LOCAL_DB = 'kku_erp';

export interface LocalDb {
  url: string;
  stop: () => Promise<void>;
}

export async function startLocalDb(opts: { reset?: boolean; demo?: boolean; port?: number; log?: (m: string) => void } = {}): Promise<LocalDb> {
  const log = opts.log ?? console.log;
  const dataDir = path.join(root, '.local', 'pg-data');
  const port = opts.port ?? Number(process.env.LOCAL_PG_PORT || 54329);
  if (opts.reset && fs.existsSync(dataDir)) {
    fs.rmSync(dataDir, { recursive: true, force: true });
    log(`• removed local data directory ${path.relative(root, dataDir)}`);
  }
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    onLog: () => {},
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });
  const fresh = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  if (fresh) await pg.initialise();
  await pg.start();

  const admin = postgres({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'postgres', onnotice: () => {} });
  const [exists] = await admin`select 1 from pg_database where datname = ${LOCAL_DB}`;
  if (!exists) await admin.unsafe(`create database ${LOCAL_DB}`);
  await admin.end();

  const sql = postgres({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: LOCAL_DB, onnotice: () => {} });
  await sql.file(path.join(root, 'server', 'local', 'supabase-shim.sql')).simple();
  const applied = await applyMigrations(sql, { log });
  if (opts.demo || fresh) {
    await sql.file(path.join(root, 'server', 'seeds', 'demo.sql')).simple();
    log('✓ synthetic demo data loaded');
  }
  await sql.end();
  log(`Local PostgreSQL ready on 127.0.0.1:${port} (${applied} new migration(s)).`);
  return { url: `postgresql://postgres:postgres@127.0.0.1:${port}/${LOCAL_DB}`, stop: () => pg.stop() };
}
