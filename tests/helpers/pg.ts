import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import postgres, { type Sql } from 'postgres';
import { applyMigrations } from '../../server/migrations-runner';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

export interface Cluster {
  port: number;
  stop: () => Promise<void>;
}

/** Throw-away cluster in a temp dir; deleted on stop. */
export async function startCluster(): Promise<Cluster> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kku-pg-'));
  const port = await freePort();
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    onLog: () => {},
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });
  await pg.initialise();
  await pg.start();
  return {
    port,
    stop: async () => {
      await pg.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function connect(port: number, database: string, opts: postgres.Options<{}> = {}): Sql {
  return postgres({
    host: '127.0.0.1',
    port,
    user: 'postgres',
    password: 'postgres',
    database,
    onnotice: () => {},
    max: 5,
    ...opts,
  });
}

/** Creates `name`, installs the Supabase shim and applies every migration. */
export async function createMigratedDatabase(port: number, name: string): Promise<number> {
  const admin = connect(port, 'postgres');
  await admin.unsafe(`create database ${name}`);
  await admin.end();
  const sql = connect(port, name);
  await sql.file(path.join(ROOT, 'server', 'local', 'supabase-shim.sql')).simple();
  const n = await applyMigrations(sql, { log: (m) => process.env.MIGRATION_LOG && console.log(m) });
  await sql.end();
  return n;
}

/** Fresh database cloned from the migrated template (fast, isolated per test file). */
export async function cloneDatabase(port: number, template: string, name: string): Promise<Sql> {
  const admin = connect(port, 'postgres');
  await admin.unsafe(`create database ${name} template ${template}`);
  await admin.end();
  return connect(port, name);
}
