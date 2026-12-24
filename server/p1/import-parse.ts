import * as XLSX from 'xlsx';
import { snake } from './input';
import { ApiError } from './core';
import { parseMember } from './member-input';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 1000;
export type ImportMode = 'CREATE_ONLY' | 'UPDATE';

/**
 * Template columns. Header cells may use the key or the Thai label. Contacts are only
 * accepted in CREATE_ONLY (an update import never replaces someone's contact list).
 */
export const IMPORT_COLUMNS = [
  { key: 'member_code', th: 'รหัสสมาชิก', note: 'เฉพาะโหมดปรับปรุง' },
  { key: 'expected_version', th: 'เวอร์ชัน', note: 'เฉพาะโหมดปรับปรุง (จากไฟล์ส่งออก)' },
  { key: 'honorific', th: 'คำนำหน้า' },
  { key: 'first_name_th', th: 'ชื่อ (ไทย)', note: 'จำเป็นเมื่อเพิ่มใหม่' },
  { key: 'last_name_th', th: 'นามสกุล (ไทย)', note: 'จำเป็นเมื่อเพิ่มใหม่' },
  { key: 'first_name_en', th: 'ชื่อ (อังกฤษ)' },
  { key: 'last_name_en', th: 'นามสกุล (อังกฤษ)' },
  { key: 'nickname', th: 'ชื่อเล่น' },
  { key: 'member_type', th: 'ประเภทสมาชิก', note: 'STUDENT / FACULTY_ADVISOR / ALUMNI_ADVISOR / ALUMNI / OTHER' },
  { key: 'status', th: 'สถานะ', note: 'ACTIVE / INACTIVE / ALUMNI (เฉพาะเพิ่มใหม่)' },
  { key: 'joined_on', th: 'วันที่เข้าร่วม', note: 'YYYY-MM-DD (ค.ศ.)' },
  { key: 'faculty_code', th: 'รหัสคณะ' },
  { key: 'major_code', th: 'รหัสสาขา' },
  { key: 'degree_level', th: 'ระดับการศึกษา', note: 'BACHELOR / MASTER / DOCTORATE / OTHER' },
  { key: 'year_of_study', th: 'ชั้นปี' },
  { key: 'admission_year', th: 'ปีที่เข้าศึกษา (ค.ศ.)' },
  { key: 'student_id', th: 'รหัสนักศึกษา', note: 'ข้อมูลส่วนบุคคล — ต้องมีสิทธิ์ดูข้อมูลส่วนบุคคล' },
  { key: 'kku_email', th: 'อีเมล KKU' },
  { key: 'personal_email', th: 'อีเมลส่วนตัว' },
  { key: 'phone', th: 'เบอร์โทร' },
  { key: 'line', th: 'LINE ID' },
] as const;
export type ImportKey = (typeof IMPORT_COLUMNS)[number]['key'];

const CONTACT_COLUMNS: Partial<Record<ImportKey, string>> = {
  kku_email: 'KKU_EMAIL',
  personal_email: 'PERSONAL_EMAIL',
  phone: 'PHONE',
  line: 'LINE',
};

export interface RowError {
  row: number;
  field: string;
  message: string;
}

/** Reads the first sheet of a CSV/XLSX buffer as trimmed strings. Formulas are never evaluated. */
export function readSheet(buf: Buffer, filename: string): string[][] {
  const lower = filename.toLowerCase();
  const isCsv = lower.endsWith('.csv');
  const isXlsx = lower.endsWith('.xlsx');
  if (!isCsv && !isXlsx) throw new ApiError(400, 'VALIDATION', 'รองรับเฉพาะไฟล์ .csv หรือ .xlsx');
  if (isXlsx && !(buf[0] === 0x50 && buf[1] === 0x4b)) throw new ApiError(400, 'VALIDATION', 'ไฟล์ .xlsx ไม่ถูกต้อง');
  let wb: XLSX.WorkBook;
  try {
    wb = isCsv
      ? XLSX.read(buf.toString('utf8').replace(/^﻿/, ''), { type: 'string', raw: true, dense: true })
      : XLSX.read(buf, { type: 'buffer', dense: true, cellFormula: false, cellHTML: false, sheetRows: IMPORT_MAX_ROWS + 2 });
  } catch {
    throw new ApiError(400, 'VALIDATION', 'อ่านไฟล์ไม่สำเร็จ กรุณาใช้ไฟล์จากแม่แบบ');
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new ApiError(400, 'VALIDATION', 'ไม่พบข้อมูลในไฟล์');
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: false });
  return rows.map((r) => r.map((c) => String(c ?? '').trim()));
}

/** Maps header cells (key or Thai label, case-insensitive) to column keys. */
export function mapHeaders(header: string[]): { map: (ImportKey | null)[]; unknown: string[] } {
  const lookup = new Map<string, ImportKey>();
  for (const c of IMPORT_COLUMNS) {
    lookup.set(c.key, c.key);
    lookup.set(c.th.toLowerCase(), c.key);
  }
  const seen = new Set<ImportKey>();
  const unknown: string[] = [];
  const map = header.map((h) => {
    const k = lookup.get(h.trim().toLowerCase()) ?? null;
    if (!k) {
      if (h.trim()) unknown.push(h.trim().slice(0, 40));
      return null;
    }
    if (seen.has(k)) throw new ApiError(400, 'VALIDATION', `หัวคอลัมน์ "${h.slice(0, 40)}" ซ้ำ`);
    seen.add(k);
    return k;
  });
  return { map, unknown };
}

export interface Lookups {
  faculties: Map<string, string>; // code → id
  majors: Map<string, { id: string; facultyId: string }>; // `${facultyCode}/${majorCode}` → ids
}

/**
 * Converts one sheet row into the camelCase body parseMember validates, then into the
 * snake_case payload create_member/update_member expect. Blank cells mean "not provided".
 */
export function buildRow(
  cells: Partial<Record<ImportKey, string>>,
  rowNo: number,
  mode: ImportMode,
  lookups: Lookups
): { payload: Record<string, unknown> | null; errors: RowError[] } {
  const errors: RowError[] = [];
  const err = (field: string, message: string) => errors.push({ row: rowNo, field, message });
  const v = (k: ImportKey) => (cells[k] ?? '').trim() || undefined;

  const body: Record<string, unknown> = {};
  const put = (target: Record<string, unknown>, key: string, value: unknown) => {
    if (value !== undefined) target[key] = value;
  };
  put(body, 'honorific', v('honorific'));
  put(body, 'firstNameTh', v('first_name_th'));
  put(body, 'lastNameTh', v('last_name_th'));
  put(body, 'firstNameEn', v('first_name_en'));
  put(body, 'lastNameEn', v('last_name_en'));
  put(body, 'nickname', v('nickname'));
  put(body, 'memberType', v('member_type')?.toUpperCase());
  put(body, 'joinedOn', v('joined_on'));
  if (mode === 'CREATE_ONLY') put(body, 'status', v('status')?.toUpperCase());
  else if (v('status')) err('status', 'เปลี่ยนสถานะผ่านหน้าสมาชิกเท่านั้น');

  const academic: Record<string, unknown> = {};
  const facultyCode = v('faculty_code')?.toUpperCase();
  const majorCode = v('major_code')?.toUpperCase();
  if (facultyCode) {
    const id = lookups.faculties.get(facultyCode);
    if (!id) err('faculty_code', 'ไม่พบรหัสคณะนี้');
    else academic.facultyId = id;
  }
  if (majorCode) {
    if (!facultyCode) err('major_code', 'ต้องระบุรหัสคณะก่อนรหัสสาขา');
    else {
      const m = lookups.majors.get(`${facultyCode}/${majorCode}`);
      if (!m) err('major_code', 'ไม่พบรหัสสาขานี้ในคณะที่ระบุ');
      else academic.majorId = m.id;
    }
  }
  put(academic, 'degreeLevel', v('degree_level')?.toUpperCase());
  put(academic, 'yearOfStudy', v('year_of_study'));
  put(academic, 'admissionYear', v('admission_year'));
  if (Object.keys(academic).length) body.academic = academic;
  if (v('student_id')) body.private = { studentId: v('student_id') };

  const contacts: Record<string, unknown>[] = [];
  const contactCols: ImportKey[] = [];
  for (const [col, kind] of Object.entries(CONTACT_COLUMNS) as [ImportKey, string][]) {
    const value = v(col);
    if (!value) continue;
    if (mode === 'UPDATE') err(col, 'โหมดปรับปรุงไม่แก้ช่องทางติดต่อ — ให้แก้ที่หน้าสมาชิก');
    else {
      contacts.push({ kind, value, visibility: 'PRIVATE', isPrimary: contacts.length === 0 });
      contactCols.push(col);
    }
  }
  if (contacts.length) body.contacts = contacts;

  let payload: Record<string, unknown> | null = null;
  try {
    payload = parseMember(body, mode === 'CREATE_ONLY' ? 'create' : 'update');
  } catch (e) {
    if (e instanceof ApiError && e.fieldErrors) {
      for (const [k, m] of Object.entries(e.fieldErrors)) err(columnOf(k, contactCols), m);
    } else if (e instanceof ApiError) {
      err('row', e.message);
    } else throw e;
  }

  if (mode === 'UPDATE') {
    const code = v('member_code');
    const version = Number(v('expected_version'));
    if (!code || !/^KKUS-\d{6}$/.test(code)) err('member_code', 'ต้องระบุรหัสสมาชิกรูปแบบ KKUS-000000');
    if (!Number.isInteger(version) || version < 1) err('expected_version', 'ต้องระบุเวอร์ชันจากไฟล์ส่งออก');
    if (payload) payload = { ...payload, member_code: code, expected_version: version };
  }
  return { payload: errors.length ? null : payload, errors };
}

/**
 * Maps a parseMember field path (camelCase, nested) back to the template column the user sees,
 * so every row error names a column key: `academic.facultyId` → `faculty_code`,
 * `contacts.1.value` → the second filled contact column, `firstNameTh` → `first_name_th`.
 */
export function columnOf(path: string, contactCols: readonly ImportKey[] = []): string {
  const parts = path.split('.');
  if (parts[0] === 'contacts' && parts.length > 1) return contactCols[Number(parts[1])] ?? 'contacts';
  if (parts[0] === 'private') return 'student_id';
  if (parts[0] === 'academic' && parts[1]) {
    if (parts[1] === 'facultyId') return 'faculty_code';
    if (parts[1] === 'majorId') return 'major_code';
    return snake(parts[1]);
  }
  return snake(parts[0]);
}
