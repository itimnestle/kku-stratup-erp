import { Router } from 'express';
import multer from 'multer';
import { ApiError, h, ok, rateLimit, withActor, type Tx, jb } from '../core';
import { Input, uuidParam } from '../input';
import { parseContacts, parseProfile, parseSkill } from '../member-input';
import { newPhotoKey, normalizePhoto, photoStore, PHOTO_MAX_BYTES } from '../storage';
import { loadMemberDetail } from './members';

export const me = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: PHOTO_MAX_BYTES, files: 1, fields: 0 } });

/** Signed-in state: account status, effective permissions, linked member summary. */
me.get(
  '/session',
  rateLimit('session', 120, 60_000),
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ ensureUserAccount: account }] = await tx`select app.ensure_user_account()`;
      const [{ myAccess: access }] = await tx`select app.my_access()`;
      const [term] = await tx`
        select id, code, name_th, name_en, starts_on, ends_on, status
        from public.academic_terms where status = 'CURRENT'`;
      let member = null;
      const memberId = (access as { account?: { memberId?: string } })?.account?.memberId;
      if (memberId) {
        [member] = await tx`
          select m.id, m.member_code, m.first_name_th, m.last_name_th, m.nickname, m.honorific, m.status, m.member_type,
                 (mp.photo_object_path is not null) as has_photo
          from public.members m left join public.member_profiles mp on mp.member_id = m.id
          where m.id = ${memberId}`;
      }
      return { account, access, member: member ?? null, currentTerm: term ?? null };
    });
    ok(res, data);
  })
);

me.post(
  '/auth/accept-invitation',
  rateLimit('accept-invitation', 10, 15 * 60_000),
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.text('token', { max: 64, required: true, pattern: /^[0-9a-f]{64}$/, patternMessage: 'ลิงก์คำเชิญไม่ถูกต้อง' });
    const { token } = input.done() as { token: string };
    const result = await withActor(req, async (tx) => {
      const [{ acceptInvitation }] = await tx`select app.accept_invitation(${token})`;
      return acceptInvitation;
    });
    ok(res, result);
  })
);

async function myMemberId(tx: Tx): Promise<string> {
  const [{ myMemberId: id }] = await tx`select app.my_member_id()`;
  if (!id) throw new ApiError(403, 'FORBIDDEN', 'บัญชีนี้ยังไม่ได้เชื่อมกับทะเบียนสมาชิก');
  return id as string;
}

me.get(
  '/me/profile',
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      const detail = await loadMemberDetail(tx, id, { self: true });
      if (!detail) throw new ApiError(403, 'FORBIDDEN', 'ยังไม่มีสิทธิ์ดูโปรไฟล์ — รอการแต่งตั้งหรือมอบสิทธิ์');
      return detail;
    });
    ok(res, data);
  })
);

me.patch(
  '/me/profile',
  h(async (req, res) => {
    const input = Input.from(req.body);
    const version = input.version();
    input.text('nickname', { max: 100 });
    const payload: Record<string, unknown> = { ...input.out };
    const profile = parseProfile(input);
    if (profile) payload.profile = profile;
    for (const k of Object.keys(req.body ?? {})) {
      if (!['version', 'nickname', 'profile'].includes(k)) input.fail(k, 'แก้ไขช่องนี้เองไม่ได้ (ติดต่อผู้ดูแลทะเบียน)');
    }
    input.done();
    const result = await withActor(req, async (tx) => {
      const [{ updateOwnProfile }] = await tx`select app.update_own_profile(${version}, ${jb(payload)}::jsonb)`;
      return { version: updateOwnProfile };
    });
    ok(res, result);
  })
);

me.put(
  '/me/contacts',
  h(async (req, res) => {
    const input = Input.from(req.body);
    const contacts = parseContacts(input.raw('contacts'), (k, m) => input.fail(k, m));
    input.done();
    await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      await tx`select app.set_member_contacts(${id}, ${jb(contacts)}::jsonb)`;
    });
    ok(res, { saved: contacts.length });
  })
);

me.put(
  '/me/skills/:skillId',
  h(async (req, res) => {
    const skillId = uuidParam(req.params.skillId);
    const errors: Record<string, string> = {};
    const skill = parseSkill({ ...(req.body ?? {}), skillId }, (k, m) => (errors[k] = m));
    if (Object.keys(errors).length) throw new ApiError(400, 'VALIDATION', 'กรุณาตรวจสอบข้อมูลที่กรอก', errors);
    await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      await tx`select app.set_member_skill(${id}, ${jb(skill)}::jsonb)`;
    });
    ok(res, { saved: true });
  })
);

me.delete(
  '/me/skills/:skillId',
  h(async (req, res) => {
    const skillId = uuidParam(req.params.skillId);
    await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      await tx`select app.remove_member_skill(${id}, ${skillId})`;
    });
    ok(res, { removed: true });
  })
);

/**
 * Photo upload for self, or (members/:id/photo) an admin with members.update in scope.
 * Order: validate → store new immutable object → DB pointer in a transaction → delete old.
 * A failed transaction removes the new object, so no orphan and no lost old photo.
 */
async function replacePhoto(req: Parameters<typeof withActor>[0], memberId: string | null, file: Buffer | null) {
  const data = file ? await normalizePhoto(file) : null;
  let newKey: string | null = null;
  try {
    const oldKey = await withActor(req, async (tx) => {
      const id = memberId ?? (await myMemberId(tx));
      if (data) {
        newKey = newPhotoKey(id);
        await photoStore.put(newKey, data);
      }
      const [{ setMemberPhoto }] = await tx`select app.set_member_photo(${id}, ${newKey})`;
      return setMemberPhoto as string | null;
    });
    if (oldKey && oldKey !== newKey) await photoStore.remove(oldKey).catch(() => {});
    return { hasPhoto: Boolean(newKey) };
  } catch (error) {
    if (newKey) await photoStore.remove(newKey).catch(() => {});
    throw error;
  }
}

function singleFile(req: Parameters<typeof withActor>[0], res: Parameters<Parameters<typeof h>[0]>[1]) {
  return new Promise<Buffer>((resolve, reject) => {
    upload.single('photo')(req, res, (err: unknown) => {
      if (err) {
        const code = (err as { code?: string }).code;
        return reject(new ApiError(400, 'VALIDATION', code === 'LIMIT_FILE_SIZE' ? 'ไฟล์รูปต้องมีขนาดไม่เกิน 2 MB' : 'อัปโหลดไฟล์ไม่สำเร็จ'));
      }
      const file = (req as { file?: { buffer: Buffer } }).file;
      if (!file) return reject(new ApiError(400, 'VALIDATION', 'กรุณาเลือกไฟล์รูป'));
      resolve(file.buffer);
    });
  });
}

me.post(
  '/me/photo',
  rateLimit('photo', 20, 10 * 60_000),
  h(async (req, res) => ok(res, await replacePhoto(req, null, await singleFile(req, res))))
);
me.delete('/me/photo', h(async (req, res) => ok(res, await replacePhoto(req, null, null))));

me.post(
  '/members/:id/photo',
  rateLimit('photo', 20, 10 * 60_000),
  h(async (req, res) => ok(res, await replacePhoto(req, uuidParam(req.params.id), await singleFile(req, res))))
);
me.delete('/members/:id/photo', h(async (req, res) => ok(res, await replacePhoto(req, uuidParam(req.params.id), null))));

/** Authorized photo stream. Same 404 whether the photo is missing or not visible. */
me.get(
  '/members/:id/photo',
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const key = await withActor(req, async (tx) => {
      const [{ photoPathFor }] = await tx`select app.photo_path_for(${id})`;
      return photoPathFor as string | null;
    });
    const data = key ? await photoStore.get(key) : null;
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบรูป');
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.send(data);
  })
);
