import { ApiError } from './core';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar date: JS rolls 2026-02-30 over to March, so round-trip it. */
export function isCalendarDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
// Control characters other than tab/newline are never accepted in text.
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

export function uuidParam(v: string | undefined): string {
  if (!isUuid(v)) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบรายการ');
  return v;
}

/**
 * Collects field errors instead of failing on the first one, and builds the snake_case
 * payload the SQL functions expect. Only whitelisted keys ever reach the database.
 */
export class Input {
  readonly errors: Record<string, string> = {};
  readonly out: Record<string, unknown> = {};
  constructor(private readonly body: Record<string, unknown>) {}

  static from(raw: unknown): Input {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new ApiError(400, 'VALIDATION', 'รูปแบบคำขอไม่ถูกต้อง');
    }
    return new Input(raw as Record<string, unknown>);
  }

  has(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.body, key);
  }

  raw(key: string): unknown {
    return this.body[key];
  }

  fail(key: string, message: string) {
    if (!this.errors[key]) this.errors[key] = message;
  }

  private str(key: string): string | null | undefined {
    const v = this.body[key];
    if (v === undefined) return undefined;
    if (v === null) return null;
    if (typeof v !== 'string' && typeof v !== 'number') {
      this.fail(key, 'รูปแบบไม่ถูกต้อง');
      return undefined;
    }
    const s = String(v).trim();
    if (CONTROL_RE.test(s)) {
      this.fail(key, 'มีอักขระที่ไม่อนุญาต');
      return undefined;
    }
    return s === '' ? null : s;
  }

  /** Text field. `outKey` defaults to the snake_case of key. */
  text(key: string, opts: { max: number; required?: boolean; out?: string; pattern?: RegExp; patternMessage?: string }) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === undefined) {
      if (opts.required && !this.errors[key]) this.fail(key, 'จำเป็นต้องกรอก');
      return;
    }
    if (v === null) {
      if (opts.required) this.fail(key, 'จำเป็นต้องกรอก');
      else this.out[out] = null;
      return;
    }
    if (v.length > opts.max) return this.fail(key, `ยาวได้ไม่เกิน ${opts.max} ตัวอักษร`);
    if (opts.pattern && !opts.pattern.test(v)) return this.fail(key, opts.patternMessage ?? 'รูปแบบไม่ถูกต้อง');
    this.out[out] = v;
  }

  oneOf<T extends string>(key: string, allowed: readonly T[], opts: { required?: boolean; out?: string } = {}) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === undefined || v === null) {
      if (opts.required) this.fail(key, 'กรุณาเลือก');
      else if (v === null) this.out[out] = null;
      return;
    }
    if (!allowed.includes(v as T)) return this.fail(key, 'ค่าที่เลือกไม่ถูกต้อง');
    this.out[out] = v;
  }

  uuid(key: string, opts: { required?: boolean; out?: string } = {}) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === undefined || v === null) {
      if (opts.required) this.fail(key, 'กรุณาเลือก');
      else if (v === null) this.out[out] = null;
      return;
    }
    if (!UUID_RE.test(v)) return this.fail(key, 'ค่าที่เลือกไม่ถูกต้อง');
    this.out[out] = v;
  }

  date(key: string, opts: { required?: boolean; out?: string } = {}) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === undefined || v === null) {
      if (opts.required) this.fail(key, 'กรุณาระบุวันที่');
      else if (v === null) this.out[out] = null;
      return;
    }
    if (!isCalendarDate(v)) return this.fail(key, 'วันที่ไม่ถูกต้อง');
    this.out[out] = v;
  }

  int(key: string, opts: { min: number; max: number; required?: boolean; out?: string }) {
    const out = opts.out ?? snake(key);
    const raw = this.body[key];
    if (raw === undefined || raw === null || raw === '') {
      if (opts.required) this.fail(key, 'จำเป็นต้องกรอก');
      else if (raw !== undefined) this.out[out] = null;
      return;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < opts.min || n > opts.max) return this.fail(key, `ต้องเป็นจำนวนเต็ม ${opts.min}–${opts.max}`);
    this.out[out] = n;
  }

  num(key: string, opts: { min: number; max: number; out?: string }) {
    const out = opts.out ?? snake(key);
    const raw = this.body[key];
    if (raw === undefined) return;
    if (raw === null || raw === '') {
      this.out[out] = null;
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < opts.min || n > opts.max) return this.fail(key, `ต้องเป็นตัวเลข ${opts.min}–${opts.max}`);
    this.out[out] = Math.round(n * 10) / 10;
  }

  bool(key: string, out = snake(key)) {
    const v = this.body[key];
    if (v === undefined) return;
    if (typeof v !== 'boolean') return this.fail(key, 'รูปแบบไม่ถูกต้อง');
    this.out[out] = v;
  }

  httpsUrl(key: string, opts: { max: number; out?: string }) {
    this.text(key, { max: opts.max, out: opts.out, pattern: /^https:\/\/[^\s]{4,}$/, patternMessage: 'ต้องเป็นลิงก์ที่ขึ้นต้นด้วย https://' });
  }

  version(key = 'version'): number {
    const n = Number(this.body[key]);
    if (!Number.isInteger(n) || n < 1) {
      this.fail(key, 'ไม่พบเวอร์ชันของข้อมูล กรุณาโหลดหน้าใหม่');
      return 0;
    }
    return n;
  }

  /** Throws 400 with every field error collected so far. */
  done(): Record<string, unknown> {
    if (Object.keys(this.errors).length) {
      throw new ApiError(400, 'VALIDATION', 'กรุณาตรวจสอบข้อมูลที่กรอก', this.errors);
    }
    return this.out;
  }
}

export function snake(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

/** Query-string helpers (strings only; arrays/objects are rejected). */
export function q(query: Record<string, unknown>, key: string, max = 100): string | null {
  const v = query[key];
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s && s.length <= max && !CONTROL_RE.test(s) ? s : null;
}
export function qInt(query: Record<string, unknown>, key: string, min: number, max: number, fallback: number): number {
  const n = Number(q(query, key, 12));
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
export function qUuid(query: Record<string, unknown>, key: string): string | null {
  const v = q(query, key, 40);
  return v && UUID_RE.test(v) ? v : null;
}
export function qDate(query: Record<string, unknown>, key: string): string | null {
  const v = q(query, key, 10);
  return v && isCalendarDate(v) ? v : null;
}
