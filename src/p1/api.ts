import { getAccessToken } from '../lib/supabase';

/** Phase 1 API client (/api/v1). Errors carry the server's code and per-field messages. */
export class V1Error extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors: Record<string, string> = {},
    public requestId?: string
  ) {
    super(message);
  }
}

export const V1_MUTATED = 'v1:mutated';
/** Fired after any photo upload/removal so every avatar on screen refetches. */
export const V1_PHOTO_CHANGED = 'v1:photo-changed';
let photoRevision = 0;
export const currentPhotoRevision = () => photoRevision;

export interface Page<T> {
  data: T[];
  pagination: { total: number; page: number; pageSize: number };
}

async function request(method: string, path: string, body?: BodyInit | null, json = true): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && body !== null && json) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, { method, headers, body: body ?? undefined });
  } catch {
    throw new V1Error(0, 'NETWORK', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง');
  }
  if (!res.ok) {
    let err = new V1Error(res.status, 'ERROR', `เกิดข้อผิดพลาด (${res.status})`);
    try {
      const data = (await res.json()) as { error?: { code: string; message: string; fieldErrors?: Record<string, string> }; requestId?: string };
      if (data.error) err = new V1Error(res.status, data.error.code, data.error.message, data.error.fieldErrors ?? {}, data.requestId);
    } catch {
      /* non-JSON body */
    }
    throw err;
  }
  if (method !== 'GET') {
    if (/\/photo$/.test(path)) {
      photoRevision += 1;
      window.dispatchEvent(new Event(V1_PHOTO_CHANGED));
    }
    window.dispatchEvent(new Event(V1_MUTATED));
  }
  return res;
}

async function jsonOf<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

/** Unwraps `{ data }`. */
export async function v1<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await request(method, path, body === undefined ? undefined : JSON.stringify(body));
  return (await jsonOf<{ data: T }>(res)).data;
}

/** Keeps `{ data, pagination }` for list endpoints. */
export async function v1Page<T>(path: string): Promise<Page<T>> {
  return jsonOf<Page<T>>(await request('GET', path));
}

export const get = <T>(path: string) => v1<T>('GET', path);
export const post = <T>(path: string, body: unknown = {}) => v1<T>('POST', path, body);
export const patch = <T>(path: string, body: unknown) => v1<T>('PATCH', path, body);
export const put = <T>(path: string, body: unknown) => v1<T>('PUT', path, body);
export const del = <T>(path: string) => v1<T>('DELETE', path);

/** multipart/form-data upload (photo, import file). */
export async function upload<T>(path: string, form: FormData, method = 'POST'): Promise<T> {
  return (await jsonOf<{ data: T }>(await request(method, path, form, false))).data;
}

/** Fetches a file (export/template) and hands it to the browser as a download. */
export async function download(method: 'GET' | 'POST', path: string, body?: unknown): Promise<void> {
  const res = await request(method, path, body === undefined ? undefined : JSON.stringify(body));
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Authorized binary GET (member photos) → object URL, or null on 404. */
export async function blobUrl(path: string): Promise<string | null> {
  try {
    const res = await request('GET', path);
    return URL.createObjectURL(await res.blob());
  } catch (e) {
    if (e instanceof V1Error && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'เกิดข้อผิดพลาดที่ไม่คาดคิด';
}

export function fieldErrorsOf(error: unknown): Record<string, string> {
  return error instanceof V1Error ? error.fieldErrors : {};
}
