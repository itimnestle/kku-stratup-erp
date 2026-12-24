// Pure helpers shared by client and server (src/shared/p1.ts).
import { describe, expect, it } from 'vitest';
import { addDays, contactHref, escapeCell, inRange, isValidContact, lastDayOf, memberDisplayName } from '../../src/shared/p1';

describe('escapeCell (spreadsheet formula injection)', () => {
  it.each([
    ['=HYPERLINK("http://x")', `'=HYPERLINK("http://x")`],
    ['+1+2', `'+1+2`],
    ['-2+3', `'-2+3`],
    ['@SUM(A1)', `'@SUM(A1)`],
    ['\tTAB', `'\tTAB`],
    ['ชื่อปกติ', 'ชื่อปกติ'],
    ['a=b', 'a=b'],
  ])('%j → %j', (input, expected) => {
    expect(escapeCell(input)).toBe(expected);
  });

  it('drops control characters and renders null/undefined as empty', () => {
    expect(escapeCell('a\u0000b\u0007c')).toBe('abc');
    expect(escapeCell(null)).toBe('');
    expect(escapeCell(undefined)).toBe('');
    expect(escapeCell(42)).toBe('42');
  });

  it('a control character cannot hide a leading formula sign', () => {
    expect(escapeCell('\u0001=1+1')).toBe(`'=1+1`);
  });
});

describe('half-open date ranges [startsOn, endsOn)', () => {
  it('lastDayOf / addDays cross month and leap-year boundaries in UTC', () => {
    expect(lastDayOf('2026-03-01')).toBe('2026-02-28');
    expect(lastDayOf('2028-03-01')).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('inRange includes the start and excludes the end', () => {
    expect(inRange('2026-06-01', '2026-06-01', '2027-06-01')).toBe(true);
    expect(inRange('2027-05-31', '2026-06-01', '2027-06-01')).toBe(true);
    expect(inRange('2027-06-01', '2026-06-01', '2027-06-01')).toBe(false);
    expect(inRange('2026-05-31', '2026-06-01', '2027-06-01')).toBe(false);
  });
});

describe('contact validation and safe links', () => {
  it('rejects surrounding/inner whitespace and over-long values for every kind', () => {
    expect(isValidContact('PHONE', ' 0812345678')).toBe(false);
    expect(isValidContact('LINE', 'my id')).toBe(false);
    expect(isValidContact('PORTFOLIO', 'https://' + 'a'.repeat(495) + '.com')).toBe(false);
  });

  it('links are https-only on the expected host; anything else is shown as text', () => {
    expect(contactHref('PORTFOLIO', 'javascript:alert(1)')).toBeNull();
    expect(contactHref('PORTFOLIO', 'http://example.com')).toBeNull();
    expect(contactHref('LINKEDIN', 'https://evil.example/in/x')).toBeNull();
    expect(contactHref('INSTAGRAM', '@kku.startup')).toBe('https://instagram.com/kku.startup');
    expect(contactHref('GITHUB', 'octo-cat')).toBe('https://github.com/octo-cat');
    expect(contactHref('LINE', 'someid')).toBeNull();
    expect(contactHref('PHONE', '+66812345678')).toBe('tel:+66812345678');
    expect(contactHref('KKU_EMAIL', 'demo@kkumail.com')).toBe('mailto:demo@kkumail.com');
  });
});

describe('memberDisplayName', () => {
  it('adds the honorific and nickname when present', () => {
    expect(memberDisplayName({ firstNameTh: 'สมมติ', lastNameTh: 'ทดลอง' })).toBe('สมมติ ทดลอง');
    expect(memberDisplayName({ firstNameTh: 'สมมติ', lastNameTh: 'ทดลอง', nickname: 'ตัวอย่าง', honorific: 'ผศ.ดร.' })).toBe(
      'ผศ.ดร. สมมติ ทดลอง (ตัวอย่าง)'
    );
  });
});
