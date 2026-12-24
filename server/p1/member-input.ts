import {
  CONTACT_KINDS,
  CONTACT_VISIBILITIES,
  DEGREE_LEVELS,
  MEMBER_STATUSES,
  MEMBER_TYPES,
  PROFILE_TEXT_FIELDS,
  VISIBILITIES,
  isValidContact,
  type ContactKind,
} from '../../src/shared/p1';
import { ApiError } from './core';
import { Input } from './input';

const STUDENT_ID_RE = /^[0-9A-Za-z-]{1,50}$/;

function nested(input: Input, key: string): Input | null {
  if (!input.has(key)) return null;
  const v = input.raw(key);
  if (v === null || typeof v !== 'object' || Array.isArray(v)) {
    input.fail(key, 'รูปแบบไม่ถูกต้อง');
    return null;
  }
  return new Input(v as Record<string, unknown>);
}

function merge(parent: Input, prefix: string, child: Input) {
  for (const [k, msg] of Object.entries(child.errors)) parent.fail(`${prefix}.${k}`, msg);
}

export function parseProfile(input: Input, key = 'profile'): Record<string, unknown> | undefined {
  const p = nested(input, key);
  if (!p) return undefined;
  for (const [field, max] of Object.entries(PROFILE_TEXT_FIELDS)) {
    p.text(camel(field), { max, out: field });
  }
  for (const v of ['identityVisibility', 'photoVisibility', 'skillsVisibility', 'academicVisibility']) {
    p.oneOf(v, VISIBILITIES);
  }
  merge(input, key, p);
  return p.out;
}

export function parseAcademic(input: Input): Record<string, unknown> | undefined {
  const a = nested(input, 'academic');
  if (!a) return undefined;
  a.uuid('facultyId');
  a.uuid('majorId');
  a.oneOf('degreeLevel', DEGREE_LEVELS);
  a.int('yearOfStudy', { min: 1, max: 10 });
  // A Buddhist-era year (e.g. 2568) is the most common mistake; say so before the range check.
  const rawYear = Number(a.raw('admissionYear'));
  if (Number.isInteger(rawYear) && rawYear > 2400 && rawYear < 2700) a.fail('admissionYear', 'ใช้ปี ค.ศ. (เช่น 2025) ไม่ใช่ พ.ศ.');
  a.int('admissionYear', { min: 1950, max: 2100 });
  if (a.out.major_id && !a.out.faculty_id) a.fail('majorId', 'ต้องเลือกคณะก่อนเลือกสาขา');
  merge(input, 'academic', a);
  return a.out;
}

export function parsePrivate(input: Input): Record<string, unknown> | undefined {
  const p = nested(input, 'private');
  if (!p) return undefined;
  p.text('studentId', { max: 50, pattern: STUDENT_ID_RE, patternMessage: 'รหัสนักศึกษาใช้ได้เฉพาะตัวเลข ตัวอักษร และ -' });
  p.text('internalNote', { max: 2000 });
  merge(input, 'private', p);
  return p.out;
}

export function parseContacts(raw: unknown, errors: (k: string, m: string) => void, prefix = 'contacts') {
  if (!Array.isArray(raw)) {
    errors(prefix, 'รูปแบบไม่ถูกต้อง');
    return [];
  }
  if (raw.length > CONTACT_KINDS.length) {
    errors(prefix, 'ช่องทางติดต่อมากเกินไป');
    return [];
  }
  const seen = new Set<string>();
  let primaries = 0;
  const out: Record<string, unknown>[] = [];
  raw.forEach((item, i) => {
    const c = Input.from(item);
    c.oneOf('kind', CONTACT_KINDS, { required: true });
    c.text('value', { max: 500, required: true });
    c.oneOf('visibility', CONTACT_VISIBILITIES);
    c.bool('isPrimary');
    const kind = c.out.kind as ContactKind | undefined;
    const value = c.out.value as string | undefined;
    if (kind && value && !isValidContact(kind, value)) c.fail('value', 'รูปแบบช่องทางติดต่อไม่ถูกต้อง');
    if (kind && seen.has(kind)) c.fail('kind', 'ประเภทช่องทางซ้ำ');
    if (kind) seen.add(kind);
    if (c.out.is_primary) primaries++;
    for (const [k, m] of Object.entries(c.errors)) errors(`${prefix}.${i}.${k}`, m);
    out.push({ visibility: 'PRIVATE', is_primary: false, ...c.out });
  });
  if (primaries > 1) errors(prefix, 'เลือกช่องทางหลักได้เพียงช่องทางเดียว');
  return out;
}

export function parseSkill(raw: unknown, errors: (k: string, m: string) => void, prefix = 'skill') {
  const s = Input.from(raw);
  s.uuid('skillId', { required: true });
  s.int('proficiency', { min: 1, max: 5, required: true });
  s.num('yearsExperience', { min: 0, max: 80 });
  s.httpsUrl('evidenceUrl', { max: 500 });
  s.text('note', { max: 1000 });
  for (const [k, m] of Object.entries(s.errors)) errors(`${prefix}.${k}`, m);
  return s.out;
}

/** Admin create/update payload. */
export function parseMember(body: unknown, mode: 'create' | 'update') {
  const input = Input.from(body);
  const create = mode === 'create';
  input.text('firstNameTh', { max: 100, required: create });
  input.text('lastNameTh', { max: 100, required: create });
  input.text('firstNameEn', { max: 100 });
  input.text('lastNameEn', { max: 100 });
  input.text('nickname', { max: 100 });
  input.text('honorific', { max: 50 });
  input.oneOf('memberType', MEMBER_TYPES, { required: create });
  if (create) input.oneOf('status', MEMBER_STATUSES.filter((s) => ['ACTIVE', 'INACTIVE', 'ALUMNI'].includes(s)));
  input.date('joinedOn');
  if (!create && (input.has('status') || input.has('memberCode'))) {
    input.fail('status', 'เปลี่ยนสถานะผ่านเมนู "เปลี่ยนสถานะ" เท่านั้น และรหัสสมาชิกแก้ไขไม่ได้');
  }
  const payload: Record<string, unknown> = { ...input.out };
  const profile = parseProfile(input);
  const academic = parseAcademic(input);
  const priv = parsePrivate(input);
  if (profile) payload.profile = profile;
  if (academic) payload.academic = academic;
  if (priv) payload.private = priv;
  if (input.has('contacts')) payload.contacts = parseContacts(input.raw('contacts'), (k, m) => input.fail(k, m));
  if (create && input.has('skills')) {
    const raw = input.raw('skills');
    if (!Array.isArray(raw) || raw.length > 50) input.fail('skills', 'รูปแบบไม่ถูกต้อง');
    else payload.skills = raw.map((s, i) => parseSkill(s, (k, m) => input.fail(k, m), `skills.${i}`));
  }
  if (input.out.member_type === 'STUDENT' && create && !academic?.faculty_id) {
    // Students normally have academic data, but records may be created first and completed later.
  }
  input.done();
  if (!create && Object.keys(payload).length === 0) {
    throw new ApiError(400, 'VALIDATION', 'ไม่มีข้อมูลที่เปลี่ยนแปลง');
  }
  return payload;
}

export function camel(snakeKey: string): string {
  return snakeKey.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
}
