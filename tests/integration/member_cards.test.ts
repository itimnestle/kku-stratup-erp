// 022 — public member card: who may get a QR token, and what a scan (anon) can see.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from 'postgres';
import { as, freshDb, sqlState, type Actor } from '../helpers/db';
import { addAppointment, addContact, addMember, buildWorld, type World } from './fixtures';

let sql: Sql;
let w: World;
beforeAll(async () => {
  sql = await freshDb();
  w = await buildWorld(sql);
  await addContact(sql, w.targetA.memberId, 'DISCORD', 'scan_secret_handle', 'DIRECTORY');
});
afterAll(async () => {
  await sql.end();
});

const issue = async (actor: Actor | null, member: string, rotate = false) =>
  (await as(sql, actor, (tx) => tx<{ c: { token: string; issued_at: string } }[]>`select app.card_token(${member}::uuid, ${rotate}) c`))[0].c;
const scan = async (actor: Actor | null, token: string) =>
  (await as(sql, actor, (tx) => tx<{ c: Record<string, any> | null }[]>`select app_public.card(${token}) c`))[0].c;
const photo = async (token: string) => (await as(sql, null, (tx) => tx<{ k: string | null }[]>`select app_public.card_photo(${token}) k`))[0].k;

describe('issuing the card QR', () => {
  it('the holder gets a stable token; asking again returns the same one', async () => {
    const a = await issue(w.coreA, w.coreA.memberId!);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect((await issue(w.coreA, w.coreA.memberId!)).token).toBe(a.token);
  });

  it('an admin with members.update may issue for a member; others and anon may not', async () => {
    expect((await issue(w.memberAdmin, w.targetA.memberId)).token).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(await sqlState(issue(w.coreA, w.targetA.memberId))).toBe('42501');
    for (const actor of [w.pending, w.blocked, w.uninvited]) expect(await sqlState(issue(actor, w.targetA.memberId))).toBe('42501');
    // anon has no usage on schema app at all
    expect(await sqlState(issue(null, w.targetA.memberId))).toBe('42501');
  });

  it('rotating voids the old QR at once', async () => {
    const old = await issue(w.memberAdmin, w.targetB.memberId);
    const fresh = await issue(w.memberAdmin, w.targetB.memberId, true);
    expect(fresh.token).not.toBe(old.token);
    expect(await scan(null, old.token)).toBeNull();
    expect((await scan(null, fresh.token))?.state).toBe('ACTIVE');
  });

  it('writes issue and rotate to the audit trail without the token', async () => {
    const logs = await sql<{ action: string; metadata: unknown }[]>`
      select action, metadata from public.audit_logs where action like 'member_card.%' and entity_id = ${w.targetB.memberId}`;
    expect(logs.map((l) => l.action).sort()).toEqual(['member_card.issue', 'member_card.rotate']);
    expect(JSON.stringify(logs)).not.toMatch(/[A-Za-z0-9_-]{24}/);
  });
});

describe('scanning (anon)', () => {
  it('shows the public subset only: no academics, skills, student id or member uuid', async () => {
    const { token } = await issue(w.memberAdmin, w.targetA.memberId);
    const c = await scan(null, token);
    expect(c?.state).toBe('ACTIVE');
    expect(c?.position?.name_th).toBeTruthy();
    expect(Object.keys(c!).sort()).toEqual(
      ['checked_at', 'contacts', 'first_name_en', 'first_name_th', 'has_photo', 'honorific', 'issued_at', 'last_name_en', 'last_name_th',
       'member_code', 'member_type', 'nickname', 'next_position', 'position', 'state', 'term'].sort()
    );
    const text = JSON.stringify(c);
    for (const secret of [w.secret.studentIdA, w.targetA.memberId]) expect(text).not.toContain(secret);
  });

  it('lists DIRECTORY contacts (023); DEPARTMENT and PRIVATE channels stay hidden', async () => {
    const { token } = await issue(w.memberAdmin, w.targetA.memberId);
    const c = await scan(null, token);
    expect(c?.contacts).toEqual(
      expect.arrayContaining([
        { kind: 'PERSONAL_EMAIL', value: w.secret.mailA },
        { kind: 'DISCORD', value: 'scan_secret_handle' },
      ])
    );
    const text = JSON.stringify(c);
    expect(text).not.toContain(w.secret.phoneA); // PRIVATE
    expect(text).not.toContain(w.secret.lineA); // DEPARTMENT
    expect(c!.contacts.every((ct: Record<string, unknown>) => Object.keys(ct).sort().join() === 'kind,value')).toBe(true);
  });

  it('unknown and malformed tokens return null', async () => {
    expect(await scan(null, 'A'.repeat(24))).toBeNull();
    expect(await scan(null, "' or 1=1 --")).toBeNull();
    expect(await photo('A'.repeat(24))).toBeNull();
  });

  it('anon still cannot read the token table or any app.* function', async () => {
    expect(await sqlState(as(sql, null, (tx) => tx`select * from public.member_cards`))).toBe('42501');
    expect(await sqlState(as(sql, null, (tx) => tx`select app.today()`))).toBe('42501');
    expect(await sqlState(as(sql, w.coreA, (tx) => tx`select * from public.member_cards`))).toBe('42501');
  });

  it('a member who left shows only VOID, with no name', async () => {
    const { token } = await issue(w.coreA, w.coreA.memberId!);
    await sql`update public.members set status = 'RESIGNED' where id = ${w.coreA.memberId}`;
    try {
      const c = await scan(null, token);
      expect(c?.state).toBe('VOID');
      expect(Object.keys(c!).sort()).toEqual(['checked_at', 'state']);
      expect(await photo(token)).toBeNull();
    } finally {
      await sql`update public.members set status = 'ACTIVE' where id = ${w.coreA.memberId}`;
    }
  });

  it('an alumnus shows ALUMNI with no current position', async () => {
    const { token } = await issue(w.memberAdmin, w.alumni.memberId!);
    const c = await scan(null, token);
    expect(c?.state).toBe('ALUMNI');
    expect(c?.position).toBeNull();
  });

  it('shows a seat decided for the upcoming DRAFT term as next_position (025)', async () => {
    const [nt] = await sql<{ id: string }[]>`
      insert into public.academic_terms (code, name_th, name_en, starts_on, ends_on)
      values ('TST-NEXT', 'วาระถัดไป (ทดสอบ)', 'Next term (test)', ${w.termEnd}::date, (${w.termEnd}::date + 365)) returning id`;
    const elect = await addMember(sql, { nickname: 'ว่าที่' });
    const plain = await addMember(sql, { nickname: 'ธรรมดา' });
    const apptId = await addAppointment(sql, w, elect, 'EXE_PRESIDENT', {
      termId: nt.id, startsOn: w.termEnd, endsOn: (await sql<{ d: string }[]>`select (${w.termEnd}::date + 365)::text d`)[0].d, status: 'PLANNED',
    });
    const e = await scan(null, (await issue(w.memberAdmin, elect)).token);
    expect(e?.position).toBeNull();
    expect(e?.next_position).toMatchObject({ name_th: 'ประธานชมรม', name_en: 'President', tier: 'EXECUTIVE', term_th: 'วาระถัดไป (ทดสอบ)' });
    expect((await scan(null, (await issue(w.memberAdmin, plain)).token))?.next_position).toBeNull();
    // A cancelled plan disappears from the card.
    await sql`update public.member_appointments set status = 'CANCELLED', ended_reason = 'ทดสอบ' where id = ${apptId}`;
    expect((await scan(null, (await issue(w.memberAdmin, elect)).token))?.next_position).toBeNull();
  });

  it('the photo follows the member\'s photo visibility', async () => {
    const { token } = await issue(w.memberAdmin, w.targetA.memberId);
    const key = `member-avatars/${w.targetA.memberId}/${'a'.repeat(32)}.webp`;
    await sql`update public.member_profiles set photo_object_path = ${key}, photo_visibility = 'DIRECTORY' where member_id = ${w.targetA.memberId}`;
    expect(await photo(token)).toBe(key);
    expect((await scan(null, token))?.has_photo).toBe(true);
    await sql`update public.member_profiles set photo_visibility = 'PRIVATE' where member_id = ${w.targetA.memberId}`;
    expect(await photo(token)).toBeNull();
    expect((await scan(null, token))?.has_photo).toBe(false);
  });
});
