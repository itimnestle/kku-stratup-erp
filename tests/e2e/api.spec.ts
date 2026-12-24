// API-level acceptance checks against the running local stack (synthetic identities only).
// AT-15 photo safety and AT-18 restricted export, plus anonymous/forged access.
import { expect, test, type APIRequestContext } from '@playwright/test';
import sharp from 'sharp';

const DOMAIN = 'demo.kku-startup.test';

async function tokenFor(request: APIRequestContext, who: string): Promise<string> {
  const r = await request.post('/api/v1/dev/login', { data: { email: `${who}@${DOMAIN}` } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).data.access_token as string;
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

test.describe('API acceptance', () => {
  test('anonymous and forged tokens are refused', async ({ request }) => {
    expect((await request.get('/api/v1/members')).status()).toBe(401);
    const forged = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4Iiwicm9sZSI6ImF1dGhlbnRpY2F0ZWQifQ.c2lnbmF0dXJl';
    expect((await request.get('/api/v1/members', { headers: auth(forged) })).status()).toBe(401);
  });

  test('AT-15 photo: valid image accepted; fake MIME, SVG and oversize rejected; others cannot fetch it', async ({ request }) => {
    const core = await tokenFor(request, 'core');
    const session = await (await request.get('/api/v1/session', { headers: auth(core) })).json();
    const memberId = session.data.member.id as string;

    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#c0361a' } }).png().toBuffer();
    const ok = await request.post('/api/v1/me/photo', {
      headers: auth(core),
      multipart: { photo: { name: 'me.png', mimeType: 'image/png', buffer: png } },
    });
    expect(ok.status()).toBe(200);

    const fake = await request.post('/api/v1/me/photo', {
      headers: auth(core),
      multipart: { photo: { name: 'evil.png', mimeType: 'image/png', buffer: Buffer.from('<?php echo 1; ?>') } },
    });
    expect(fake.status()).toBe(400);

    const svg = await request.post('/api/v1/me/photo', {
      headers: auth(core),
      multipart: {
        photo: { name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') },
      },
    });
    expect(svg.status()).toBe(400);

    const big = await request.post('/api/v1/me/photo', {
      headers: auth(core),
      multipart: { photo: { name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024 + 10)]) } },
    });
    expect(big.status()).toBe(400);

    // The stored image is re-encoded (WebP) and served only through the authorized proxy.
    const own = await request.get(`/api/v1/members/${memberId}/photo`, { headers: auth(core) });
    expect(own.status()).toBe(200);
    expect(own.headers()['content-type']).toBe('image/webp');
    const alumni = await tokenFor(request, 'alumni');
    expect((await request.get(`/api/v1/members/${memberId}/photo`, { headers: auth(alumni) })).status()).toBe(404);
    expect((await request.get(`/api/v1/members/${memberId}/photo`)).status()).toBe(401);
  });

  test('AT-18 export: sensitive columns need explicit permission; cells are formula-safe', async ({ request }) => {
    const head = await tokenFor(request, 'head.tec');
    const denied = await request.post('/api/v1/members/export', {
      headers: auth(head),
      data: { format: 'csv', fields: ['member_code', 'student_id'] },
    });
    expect(denied.status()).toBe(403);

    const unknown = await request.post('/api/v1/members/export', {
      headers: auth(head),
      data: { format: 'csv', fields: ['member_code', 'password'] },
    });
    expect(unknown.status()).toBe(400);

    const basic = await request.post('/api/v1/members/export', {
      headers: auth(head),
      data: { format: 'csv', fields: ['member_code', 'first_name_th'] },
    });
    expect(basic.status()).toBe(200);
    const csv = await basic.text();
    expect(csv.charCodeAt(0)).toBe(0xfeff); // UTF-8 BOM for Excel
    for (const line of csv.slice(1).split(/\r?\n/).filter(Boolean)) {
      for (const cell of line.split(',')) expect(cell.replace(/^"/, '')).not.toMatch(/^[=+\-@]/);
    }

    const core = await tokenFor(request, 'core');
    expect(
      (await request.post('/api/v1/members/export', { headers: auth(core), data: { format: 'csv', fields: ['member_code'] } })).status()
    ).toBe(403);

    const admin = await tokenFor(request, 'admin');
    const sensitive = await request.post('/api/v1/members/export', {
      headers: auth(admin),
      data: { format: 'csv', fields: ['member_code', 'student_id'] },
    });
    expect(sensitive.status()).toBe(200);
  });

  test('a core member cannot read the registry or audit log directly', async ({ request }) => {
    const core = await tokenFor(request, 'core');
    expect((await request.get('/api/v1/members', { headers: auth(core) })).status()).toBe(403);
    expect((await request.get('/api/v1/admin/audit-logs', { headers: auth(core) })).status()).toBe(403);
    expect((await request.get('/api/v1/admin/accounts', { headers: auth(core) })).status()).toBe(403);
  });
});
