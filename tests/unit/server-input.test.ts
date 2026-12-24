// Request validation (server/p1/input.ts, member-input.ts) and the import parser (import-parse.ts).
// Server modules read env at import time; give them inert values so .env is never used.
import * as XLSX from 'xlsx';
import { beforeAll, describe, expect, it } from 'vitest';

process.env.DATABASE_URL = 'postgres://unit:unit@127.0.0.1:1/unit';
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:1';
process.env.VITE_SUPABASE_ANON_KEY = 'unit-test';

type InputMod = typeof import('../../server/p1/input');
type MemberMod = typeof import('../../server/p1/member-input');
type ImportMod = typeof import('../../server/p1/import-parse');
let I: InputMod;
let M: MemberMod;
let P: ImportMod;
beforeAll(async () => {
  I = await import('../../server/p1/input');
  M = await import('../../server/p1/member-input');
  P = await import('../../server/p1/import-parse');
});

const fieldErrors = (fn: () => unknown): Record<string, string> => {
  try {
    fn();
  } catch (e) {
    return (e as { fieldErrors?: Record<string, string> }).fieldErrors ?? {};
  }
  return {};
};

describe('Input', () => {
  it('rejects non-object bodies', () => {
    expect(() => I.Input.from(null)).toThrow();
    expect(() => I.Input.from([])).toThrow();
    expect(() => I.Input.from('x')).toThrow();
  });

  it('trims, maps empty to null, snake-cases output keys and collects every error', () => {
    const input = I.Input.from({ nameTh: '  ฝ่าย  ', descriptionTh: '', sortOrder: '12', when: '2026-02-30', who: 'nope' });
    input.text('nameTh', { max: 10, required: true });
    input.text('descriptionTh', { max: 10 });
    input.int('sortOrder', { min: 0, max: 100 });
    input.date('when');
    input.uuid('who');
    expect(input.out).toEqual({ name_th: 'ฝ่าย', description_th: null, sort_order: 12 });
    expect(Object.keys(input.errors).sort()).toEqual(['when', 'who']);
    expect(() => input.done()).toThrow();
  });

  it('an omitted optional key stays absent (so updates keep stored values)', () => {
    const input = I.Input.from({ nameTh: 'x' });
    input.text('descriptionTh', { max: 10 });
    input.int('sortOrder', { min: 0, max: 5 });
    expect('description_th' in input.out).toBe(false);
    expect('sort_order' in input.out).toBe(false);
  });

  it('control characters are refused', () => {
    const input = I.Input.from({ nameTh: 'a\u0000b' });
    input.text('nameTh', { max: 10 });
    expect(input.errors.nameTh).toBeDefined();
  });

  it('booleans must be real booleans; versions must be positive integers', () => {
    const input = I.Input.from({ flag: 'true', version: '0' });
    input.bool('flag');
    input.version();
    expect(Object.keys(input.errors).sort()).toEqual(['flag', 'version']);
  });

  it('dates must exist on the calendar', () => {
    expect(I.isCalendarDate('2028-02-29')).toBe(true);
    expect(I.isCalendarDate('2026-02-29')).toBe(false);
    expect(I.isCalendarDate('2026-13-01')).toBe(false);
    expect(I.qDate({ d: '2026-04-31' }, 'd')).toBeNull();
  });

  it('query helpers bound their inputs', () => {
    expect(I.qInt({ page: '999' }, 'page', 1, 50, 1)).toBe(1);
    expect(I.qInt({ page: '3' }, 'page', 1, 50, 1)).toBe(3);
    expect(I.qUuid({ id: 'not-a-uuid' }, 'id')).toBeNull();
    expect(() => I.uuidParam('../etc')).toThrow();
  });
});

describe('parseMember', () => {
  const base = { firstNameTh: 'สมมติ', lastNameTh: 'ทดลอง', memberType: 'STUDENT' };

  it('create requires names and type; update refuses status and member code', () => {
    expect(Object.keys(fieldErrors(() => M.parseMember({}, 'create'))).sort()).toEqual(['firstNameTh', 'lastNameTh', 'memberType']);
    expect(fieldErrors(() => M.parseMember({ status: 'ARCHIVED' }, 'update')).status).toBeDefined();
    expect(fieldErrors(() => M.parseMember({ memberCode: 'KKUS-000001', nickname: 'x' }, 'update')).status).toBeDefined();
  });

  it('a Buddhist-era admission year gets the specific hint', () => {
    expect(fieldErrors(() => M.parseMember({ ...base, academic: { admissionYear: 2568 } }, 'create'))['academic.admissionYear']).toContain(
      'พ.ศ.'
    );
    expect(fieldErrors(() => M.parseMember({ ...base, academic: { admissionYear: 1800 } }, 'create'))['academic.admissionYear']).toContain(
      '1950'
    );
  });

  it('contacts: one primary, no duplicate kinds, value must match the kind', () => {
    const errs = fieldErrors(() =>
      M.parseMember(
        {
          ...base,
          contacts: [
            { kind: 'PHONE', value: '0812345678', visibility: 'PRIVATE', isPrimary: true },
            { kind: 'PHONE', value: '0899999999', visibility: 'PRIVATE', isPrimary: true },
            { kind: 'KKU_EMAIL', value: 'someone@gmail.com', visibility: 'PRIVATE' },
          ],
        },
        'create'
      )
    );
    expect(errs['contacts.1.kind']).toBeDefined();
    expect(errs['contacts.2.value']).toBeDefined();
    expect(errs.contacts).toBeDefined();
  });
});

const FAC = '11111111-1111-4111-8111-111111111111';
const MAJ = '22222222-2222-4222-8222-222222222222';

describe('import parsing', () => {
  const lookups = () => ({
    faculties: new Map([['SCI', FAC]]),
    majors: new Map([['SCI/CS', { id: MAJ, facultyId: FAC }]]),
  });

  it('maps header keys and Thai labels, reports unknown columns, rejects duplicates', () => {
    const { map, unknown } = P.mapHeaders(['first_name_th', 'นามสกุล (ไทย)', 'Mystery', '']);
    expect(map).toEqual(['first_name_th', 'last_name_th', null, null]);
    expect(unknown).toEqual(['Mystery']);
    expect(() => P.mapHeaders(['first_name_th', 'ชื่อ (ไทย)'])).toThrow();
  });

  it('builds a create payload with academic ids and private contacts', () => {
    const { payload, errors } = P.buildRow(
      { first_name_th: 'สมมติ', last_name_th: 'ทดลอง', member_type: 'student', faculty_code: 'sci', major_code: 'cs', phone: '0812345678' },
      2,
      'CREATE_ONLY',
      lookups()
    );
    expect(errors).toEqual([]);
    expect(payload).toMatchObject({
      first_name_th: 'สมมติ',
      member_type: 'STUDENT',
      academic: { faculty_id: FAC, major_id: MAJ },
      contacts: [{ kind: 'PHONE', value: '0812345678', visibility: 'PRIVATE', is_primary: true }],
    });
  });

  it('every row error names a template column', () => {
    const { payload, errors } = P.buildRow(
      { first_name_th: '', member_type: 'ROBOT', faculty_code: 'XXX', admission_year: '2568', kku_email: 'x@gmail.com', line: 'bad id' },
      7,
      'CREATE_ONLY',
      lookups()
    );
    expect(payload).toBeNull();
    const columns = new Set<string>(P.IMPORT_COLUMNS.map((c) => c.key));
    for (const e of errors) {
      expect(e.row).toBe(7);
      expect(columns.has(e.field), `${e.field} is a template column`).toBe(true);
    }
    expect(errors.map((e) => e.field)).toEqual(
      expect.arrayContaining(['first_name_th', 'last_name_th', 'member_type', 'faculty_code', 'admission_year', 'kku_email', 'line'])
    );
  });

  it('UPDATE mode needs member code and version, and refuses contacts and status', () => {
    const { errors } = P.buildRow({ nickname: 'ใหม่', phone: '0812345678', status: 'ACTIVE' }, 3, 'UPDATE', lookups());
    expect(errors.map((e) => e.field).sort()).toEqual(['expected_version', 'member_code', 'phone', 'status']);
    const ok = P.buildRow({ member_code: 'KKUS-000123', expected_version: '4', nickname: 'ใหม่' }, 4, 'UPDATE', lookups());
    expect(ok.errors).toEqual([]);
    expect(ok.payload).toMatchObject({ nickname: 'ใหม่', member_code: 'KKUS-000123', expected_version: 4 });
  });

  it('columnOf maps nested parse paths back to columns', () => {
    expect(P.columnOf('academic.facultyId')).toBe('faculty_code');
    expect(P.columnOf('academic.yearOfStudy')).toBe('year_of_study');
    expect(P.columnOf('private.studentId')).toBe('student_id');
    expect(P.columnOf('contacts.1.value', ['phone', 'line'])).toBe('line');
    expect(P.columnOf('firstNameTh')).toBe('first_name_th');
  });

  it('readSheet: CSV with BOM, formulas kept as text, wrong extension/magic refused', () => {
    const csv = Buffer.from('﻿first_name_th,nickname\nสมมติ,=1+1\n', 'utf8');
    expect(P.readSheet(csv, 'members.csv')).toEqual([
      ['first_name_th', 'nickname'],
      ['สมมติ', '=1+1'],
    ]);
    expect(() => P.readSheet(csv, 'members.txt')).toThrow();
    expect(() => P.readSheet(Buffer.from('not a zip'), 'members.xlsx')).toThrow();
  });

  it('readSheet: XLSX formulas are read as their cached value, never evaluated', () => {
    const ws = XLSX.utils.aoa_to_sheet([['first_name_th'], ['สมมติ']]);
    ws.B2 = { t: 'n', f: 'WEBSERVICE("http://x")', v: 0 };
    ws['!ref'] = 'A1:B2';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'S');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const rows = P.readSheet(buf, 'm.xlsx');
    expect(rows[1]).toEqual(['สมมติ', '0']);
  });
});
