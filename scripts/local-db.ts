/**
 * LOCAL ONLY — disposable PostgreSQL for development and manual testing.
 *
 *   npm run db:local           start (creates .local/pg-data on first run), migrate, stay in foreground
 *   npm run db:local -- reset  delete the LOCAL data directory and start fresh (never touches Supabase)
 *   npm run db:local -- demo   also reload synthetic demo data (server/seeds/demo.sql)
 *
 * The cluster stops when this process exits (Ctrl+C).
 */
import { startLocalDb } from './local-pg';

const args = new Set(process.argv.slice(2));
const db = await startLocalDb({ reset: args.has('reset'), demo: args.has('demo') });
console.log(`DATABASE_URL=${db.url}`);
console.log('Ctrl+C stops the database. To run the app with its own database instead: npm run dev:local\n');

const stop = async () => {
  await db.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
