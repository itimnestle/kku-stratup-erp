// The client/server validator (src/shared/p1.ts isValidContact) must agree with the database
// CHECK (app.valid_contact) on every sample, or users would see "valid" values rejected on save.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { freshDb } from '../helpers/db';
import { CONTACT_KINDS, isValidContact, type ContactKind } from '../../src/shared/p1';

let sql: Sql;
beforeAll(async () => {
  sql = await freshDb();
});
afterAll(async () => {
  await sql.end();
});

const SAMPLES: Record<ContactKind, string[]> = {
  KKU_EMAIL: ['demo@kkumail.com', 'a.b@kku.ac.th', 'x@sub.kku.ac.th', 'x@gmail.com', 'x@kku.ac.th.evil.com', '@kkumail.com', 'A@KKUMAIL.COM'],
  PERSONAL_EMAIL: ['name@example.com', 'n+tag@ex.co.th', 'bad@', 'no-at.example.com', 'x@y', 'x@y.z'],
  PHONE: ['0812345678', '+66812345678', '081-234-5678', '12345', '+', 'phone', '081 234 5678'],
  LINE: ['someid', '@someid', 'https://line.me/ti/p/abc', 'http://line.me/x', 'bad id', 'a'.repeat(51)],
  INSTAGRAM: ['kku.startup', '@kku_startup', 'https://instagram.com/kku.startup', 'https://www.instagram.com/x/', 'https://evil.com/x', 'a'.repeat(31)],
  FACEBOOK: ['kku.startup', 'ab', 'https://facebook.com/kku.startup', 'https://m.facebook.com/profile.php?id=1', 'http://facebook.com/x'],
  DISCORD: ['user_1', 'user#1234', 'u', 'user#12', 'a'.repeat(33)],
  LINKEDIN: ['https://linkedin.com/in/someone', 'https://th.linkedin.com/company/x/', 'linkedin.com/in/x', 'https://linkedin.com/feed'],
  GITHUB: ['octo-cat', 'https://github.com/octo-cat', 'https://github.com/a/b', 'a'.repeat(40), 'bad_name'],
  PORTFOLIO: ['https://example.com', 'https://my.site.dev/work?x=1#top', 'http://example.com', 'https://localhost', 'javascript:alert(1)', 'https://a b.com'],
};

describe('contact validator parity (client ⇄ database)', () => {
  it('covers every contact kind', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual([...CONTACT_KINDS].sort());
  });

  for (const kind of CONTACT_KINDS) {
    it(kind, async () => {
      const values = [...SAMPLES[kind], '', ' leading', 'trailing ', 'in side'];
      const rows = await sql<{ v: string; ok: boolean }[]>`
        select v, app.valid_contact(${kind}, v) as ok from unnest(${values}::text[]) as v`;
      for (const r of rows) {
        expect(isValidContact(kind, r.v), `${kind} ${JSON.stringify(r.v)}`).toBe(r.ok);
      }
    });
  }
});
