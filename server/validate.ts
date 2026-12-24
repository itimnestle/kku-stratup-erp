import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './auth';

export type Body = Record<string, unknown>;

/** Express 4 does not catch rejected promises; forward them to the error handler. */
export const h =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

export function asBody(value: unknown): Body {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Invalid request body');
  }
  return value as Body;
}

function rawString(body: Body, key: string): string {
  const raw = body[key];
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') throw new HttpError(400, `${key} must be a string`);
  return raw.trim();
}

/** Required trimmed string, clamped to `max`. */
export function text(body: Body, key: string, max: number): string {
  const value = rawString(body, key).slice(0, max);
  if (!value) throw new HttpError(400, `กรุณากรอก ${key}`);
  return value;
}

/** Optional trimmed string; empty becomes null. */
export function optText(body: Body, key: string, max: number): string | null {
  return rawString(body, key).slice(0, max) || null;
}

/** Optional URL; forced to http(s). */
export function optUrl(body: Body, key: string, max = 500): string | null {
  const value = optText(body, key, max);
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) throw new HttpError(400, `${key} ต้องเป็นลิงก์ http(s)`);
  return `https://${value}`.slice(0, max);
}

export function url(body: Body, key: string, max = 500): string {
  const value = optUrl(body, key, max);
  if (!value) throw new HttpError(400, `กรุณากรอก ${key}`);
  return value;
}

export function oneOf<T extends string>(body: Body, key: string, allowed: readonly T[]): T {
  const value = body[key];
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new HttpError(400, `${key} ไม่ถูกต้อง`);
  }
  return value as T;
}

export function optOneOf<T extends string>(
  body: Body,
  key: string,
  allowed: readonly T[]
): T | null {
  const value = body[key];
  if (value === undefined || value === null || value === '') return null;
  return oneOf(body, key, allowed);
}

export function bool(body: Body, key: string): boolean {
  return body[key] === true;
}

export function int(body: Body, key: string, min: number, max: number): number {
  const value = Number(body[key]);
  if (!Number.isFinite(value)) throw new HttpError(400, `${key} ต้องเป็นตัวเลข`);
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function optInt(body: Body, key: string, min: number, max: number): number | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  return int(body, key, min, max);
}

/** Money in baht, positive, two decimals. */
export function money(body: Body, key: string, allowZero = false): number {
  const value = Number(body[key]);
  if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) {
    throw new HttpError(400, 'จำนวนเงินไม่ถูกต้อง');
  }
  if (value > 9_999_999_999) throw new HttpError(400, 'จำนวนเงินมากเกินไป');
  return Math.round(value * 100) / 100;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function dateOnly(body: Body, key: string): string {
  const value = rawString(body, key);
  if (!DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new HttpError(400, `${key} ต้องเป็นวันที่`);
  }
  return value;
}

export function optDateOnly(body: Body, key: string): string | null {
  return rawString(body, key) ? dateOnly(body, key) : null;
}

export function dateTime(body: Body, key: string): string {
  const value = rawString(body, key);
  const ms = Date.parse(value);
  if (!value || Number.isNaN(ms)) throw new HttpError(400, `${key} ต้องเป็นวันเวลา`);
  return new Date(ms).toISOString();
}

export function optDateTime(body: Body, key: string): string | null {
  return rawString(body, key) ? dateTime(body, key) : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidParam(value: string | undefined): string {
  if (!value || !UUID_RE.test(value)) throw new HttpError(404, 'ไม่พบรายการ');
  return value;
}

export function optUuid(body: Body, key: string): string | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || !UUID_RE.test(raw)) throw new HttpError(400, `${key} ไม่ถูกต้อง`);
  return raw;
}

export function uuidList(body: Body, key: string, max = 20): string[] {
  const raw = body[key];
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new HttpError(400, `${key} ต้องเป็นรายการ`);
  const ids = [...new Set(raw)].slice(0, max);
  for (const id of ids) {
    if (typeof id !== 'string' || !UUID_RE.test(id)) throw new HttpError(400, `${key} ไม่ถูกต้อง`);
  }
  return ids as string[];
}

export function notFound(): never {
  throw new HttpError(404, 'ไม่พบรายการ');
}
