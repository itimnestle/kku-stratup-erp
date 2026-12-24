import { randomUUID } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { inject } from 'vitest';
import { cloneDatabase } from './pg';

/** A private database for one test file, cloned from the migrated template. */
export async function freshDb(): Promise<Sql> {
  const port = inject('pgPort');
  return cloneDatabase(port, 'kku_template', `t_${randomUUID().replace(/-/g, '').slice(0, 20)}`);
}

export interface Actor {
  id: string;
  email: string;
  verified?: boolean;
}

/**
 * Runs `fn` exactly like the API server does: one transaction, role `authenticated`,
 * verified JWT claims in request.jwt.claims. Nothing here bypasses RLS.
 */
export async function as<T>(sql: Sql, actor: Actor | null, fn: (tx: TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    const claims = actor
      ? {
          sub: actor.id,
          role: 'authenticated',
          email: actor.email,
          email_verified: actor.verified ?? true,
          user_metadata: { email_verified: actor.verified ?? true },
        }
      : { role: 'anon' };
    await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
    await tx`select set_config('app.request_id', ${'test-' + randomUUID()}, true)`;
    await tx.unsafe(actor ? 'set local role authenticated' : 'set local role anon');
    return fn(tx);
  }) as Promise<T>;
}

/** Creates an auth.users row (owner connection; Supabase Auth does this in production). */
export async function authUser(sql: Sql, email: string): Promise<Actor> {
  const [u] = await sql<{ id: string }[]>`insert into auth.users (email, email_confirmed_at) values (${email}, now()) returning id`;
  return { id: u.id, email };
}

/** SQLSTATE of a rejected promise (or 'OK' if it resolved). */
export async function sqlState(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNKNOWN';
  }
}
