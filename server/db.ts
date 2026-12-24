import postgres from 'postgres';
import { env } from './env';

const usesTransactionPooler = /:6543(\/|$)/.test(env.databaseUrl);

// snake_case columns <-> camelCase keys in JS, both for results and sql(obj) helpers.
export const sql = postgres(env.databaseUrl, {
  ssl: /localhost|127\.0\.0\.1/.test(env.databaseUrl) ? false : 'require',
  max: 10,
  idle_timeout: 30,
  connect_timeout: 15,
  // Supabase's transaction pooler (port 6543) does not support prepared statements.
  prepare: !usesTransactionPooler,
  transform: postgres.camel,
  // Calendar dates stay 'YYYY-MM-DD' strings (never shifted through a JS Date/time zone).
  types: {
    // bigint (versions, counts) as JS numbers; every value we store is far below 2^53.
    int8: {
      to: 20,
      from: [20],
      serialize: (x: unknown) => String(x),
      parse: (x: string) => Number(x),
    },
    date: {
      to: 1082,
      from: [1082],
      serialize: (x: unknown) => (x instanceof Date ? x.toISOString().slice(0, 10) : String(x)),
      parse: (x: string) => x,
    },
  },
  onnotice: () => {},
});
