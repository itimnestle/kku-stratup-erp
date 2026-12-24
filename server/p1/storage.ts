import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../env';
import { ApiError } from './core';

export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;
const OUTPUT_SIZE = 640;

/** Real content signature, not the client's MIME claim. SVG and everything else is refused. */
export function sniffImage(buf: Buffer): 'png' | 'jpeg' | 'webp' | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/**
 * Validates and re-encodes an uploaded photo: decode (rejects malformed/polyglot files),
 * auto-rotate, square-crop to 640px, encode WebP. Re-encoding drops EXIF (incl. GPS).
 */
export async function normalizePhoto(buf: Buffer): Promise<Buffer> {
  if (buf.length === 0 || buf.length > PHOTO_MAX_BYTES) {
    throw new ApiError(400, 'VALIDATION', 'ไฟล์รูปต้องมีขนาดไม่เกิน 2 MB');
  }
  if (!sniffImage(buf)) {
    throw new ApiError(400, 'VALIDATION', 'รองรับเฉพาะไฟล์ PNG, JPEG หรือ WebP');
  }
  // Loaded on first upload only: keeps the native module off every cold start.
  const { default: sharp } = await import('sharp');
  try {
    const img = sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || meta.width < 64 || meta.height < 64) {
      throw new ApiError(400, 'VALIDATION', 'รูปต้องมีขนาดอย่างน้อย 64×64 พิกเซล');
    }
    return await img.rotate().resize(OUTPUT_SIZE, OUTPUT_SIZE, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'VALIDATION', 'ไฟล์รูปเสียหายหรืออ่านไม่ได้');
  }
}

/** Server-generated immutable key: member-avatars/<member uuid>/<random>.webp */
export function newPhotoKey(memberId: string): string {
  return `member-avatars/${memberId}/${randomBytes(16).toString('hex')}.webp`;
}

const KEY_RE = /^member-avatars\/[0-9a-f-]{36}\/[0-9a-f]{32}\.webp$/;

interface PhotoStore {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

class LocalStore implements PhotoStore {
  private readonly root = path.resolve(env.storageLocalDir);
  private file(key: string) {
    if (!KEY_RE.test(key)) throw new Error('bad key');
    return path.join(this.root, ...key.split('/'));
  }
  async put(key: string, data: Buffer) {
    const f = this.file(key);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, data, { flag: 'wx' });
  }
  async get(key: string) {
    try {
      return await fs.readFile(this.file(key));
    } catch {
      return null;
    }
  }
  async remove(key: string) {
    await fs.rm(this.file(key), { force: true });
  }
}

/** Private Supabase Storage bucket, reached only from the server with the service key. */
class SupabaseStore implements PhotoStore {
  private base = `${env.supabaseUrl}/storage/v1/object/${env.storageBucket}`;
  private headers() {
    return { Authorization: `Bearer ${env.supabaseServiceRoleKey}`, apikey: env.supabaseServiceRoleKey };
  }
  private objectPath(key: string) {
    if (!KEY_RE.test(key)) throw new Error('bad key');
    return key.replace(/^member-avatars\//, '');
  }
  async put(key: string, data: Buffer) {
    const res = await fetch(`${this.base}/${this.objectPath(key)}`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'image/webp', 'x-upsert': 'false' },
      body: new Uint8Array(data),
    });
    if (!res.ok) throw new Error(`storage put ${res.status}`);
  }
  async get(key: string) {
    const res = await fetch(`${this.base}/${this.objectPath(key)}`, { headers: this.headers() });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }
  async remove(key: string) {
    await fetch(`${env.supabaseUrl}/storage/v1/object/${env.storageBucket}`, {
      method: 'DELETE',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [this.objectPath(key)] }),
    });
  }
}

export const photoStore: PhotoStore =
  env.storageDriver === 'supabase' && env.supabaseServiceRoleKey ? new SupabaseStore() : new LocalStore();
