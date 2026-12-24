import { sql } from './db';
import { applyMigrations, reseed } from './migrations-runner';

// npm run db:migrate            → apply pending migrations
// npm run db:migrate -- --reseed → also re-run the idempotent reference seed
try {
  const count = await applyMigrations(sql, { log: console.log });
  if (process.argv.includes('--reseed')) {
    await reseed(sql);
    console.log('✓ reference seed re-applied');
  }
  console.log(count ? `Done (${count} migration(s)).` : 'Already up to date.');
} catch (error) {
  console.error('✗ Migration failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end();
}
