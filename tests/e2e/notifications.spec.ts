// PWA install basics and notifications, end to end on the local stack (synthetic identities only).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const DOMAIN = 'demo.kku-startup.test';

async function signIn(page: Page, who: string) {
  await page.goto('/login');
  await page.getByTestId(`local-login-${who}`).click();
  // The app keeps a live notification stream open, so "network idle" never happens:
  // wait for the sign-in panel to go away and the signed-in view to settle instead.
  await expect(page.locator('[data-testid^="local-login-"]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('status').filter({ hasText: 'กำลังโหลด' })).toHaveCount(0, { timeout: 15_000 });
}

async function tokenFor(request: APIRequestContext, who: string): Promise<string> {
  const r = await request.post('/api/v1/dev/login', { data: { email: `${who}@${DOMAIN}` } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).data.access_token as string;
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

test.describe('installable app (PWA)', () => {
  test('manifest, icons, offline page and service worker are served correctly', async ({ request, page }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/manifest+json');
    const m = await res.json();
    expect(m).toMatchObject({ short_name: 'KKU STARTUP', display: 'standalone', start_url: '/home?source=pwa', scope: '/', lang: 'th' });
    const sizes = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const icon of [...m.icons, ...m.screenshots]) expect((await request.get(icon.src)).status()).toBe(200);
    expect((await request.get('/offline.html')).status()).toBe(200);

    await page.goto('/login');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
    const scope = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return reg.scope;
    });
    expect(scope).toMatch(/\/$/);
  });

  test('private API responses never enter the service-worker caches', async ({ page }) => {
    await signIn(page, 'core');
    await page.goto('/directory');
    await expect(page.getByRole('heading', { level: 1, name: 'สมุดรายชื่อ' })).toBeVisible();
    await page.waitForTimeout(1500);
    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const key of await caches.keys()) {
        for (const req of await (await caches.open(key)).keys()) urls.push(new URL(req.url).pathname);
      }
      return urls;
    });
    expect(cached.some((u) => u.startsWith('/api/'))).toBe(false);
  });
});

test.describe('notifications', () => {
  test('a broadcast reaches an open app instantly: red banner, bell badge, inbox row, read on open', async ({ page, request }) => {
    await signIn(page, 'core');
    await expect(page.getByRole('heading', { level: 1, name: 'หน้าแรก' })).toBeVisible();
    const core = await tokenFor(request, 'core');
    await request.post('/api/v1/notifications/read', { headers: auth(core), data: {} });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'หน้าแรก' })).toBeVisible();
    await page.waitForTimeout(1000); // live stream connects

    const admin = await tokenFor(request, 'admin');
    const title = `ประชุมใหญ่ชมรม (ทดสอบ ${Date.now()})`;
    const sent = await request.post('/api/v1/notifications/broadcasts', {
      headers: auth(admin),
      data: { audience: 'ALL', priority: 'HIGH', title, body: 'วันศุกร์นี้ 18:00 น. ห้องประชุมชมรม', link: '/organization/chart' },
    });
    expect(sent.status()).toBe(200);
    expect((await sent.json()).data.recipients).toBeGreaterThan(0);

    const banner = page.getByTestId('notification-banner').filter({ hasText: title });
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await expect(banner).toHaveAttribute('data-priority', 'HIGH');
    await expect(banner).toHaveAttribute('role', 'alert');
    await expect(page).toHaveTitle(/^\(\d+\) /);
    // Important banners stay until handled.
    await page.waitForTimeout(1500);
    await expect(banner).toBeVisible();

    await banner.getByRole('button', { name: 'เปิดดู' }).click();
    await expect(page).toHaveURL(/\/organization\/chart$/);
    await expect(banner).toHaveCount(0);

    await page.goto('/notifications');
    const row = page.getByTestId('notification-row').filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row).not.toHaveAttribute('data-unread', /.*/);
  });

  test('normal notifications show a banner that leaves on its own, and the inbox can mark all read', async ({ page, request }) => {
    await signIn(page, 'core');
    await page.goto('/notifications');
    await expect(page.getByRole('heading', { level: 1, name: 'การแจ้งเตือน' })).toBeVisible();
    const core = await tokenFor(request, 'core');
    const r = await request.post('/api/v1/notifications/test', { headers: auth(core) });
    expect(r.status()).toBe(200);
    const banner = page.getByTestId('notification-banner').filter({ hasText: 'ทดสอบการแจ้งเตือน' }).first();
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('notification-row').filter({ hasText: 'ทดสอบการแจ้งเตือน' }).first()).toHaveAttribute('data-unread', 'true');
    await page.getByRole('button', { name: 'อ่านทั้งหมดแล้ว' }).click();
    await expect(page.locator('[data-testid="notification-row"][data-unread]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'อ่านทั้งหมดแล้ว' })).toBeDisabled();
  });

  test('a department head sends a department announcement from the composer', async ({ page }) => {
    await signIn(page, 'head.tec');
    await page.goto('/notifications');
    await page.getByRole('tab', { name: 'ส่งประกาศ' }).click();
    const audience = page.getByRole('combobox', { name: /^ส่งถึง/ });
    await expect(audience.locator('option')).toHaveCount(1); // own department only
    await page.getByRole('textbox', { name: /^หัวข้อ/ }).fill('นัดประชุมฝ่าย (ทดสอบ)');
    await page.getByRole('textbox', { name: /^รายละเอียด/ }).fill('พรุ่งนี้ 17:30 น. ออนไลน์');
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'ส่งประกาศ' }).click();
    await expect(page.getByText(/ส่งถึง \d+ คนแล้ว|ยังไม่มีผู้รับในกลุ่มนี้/)).toBeVisible();
    await expect(page.getByText('นัดประชุมฝ่าย (ทดสอบ)').last()).toBeVisible();
  });

  test('core members cannot broadcast (no tab, API refuses)', async ({ page, request }) => {
    await signIn(page, 'core');
    await page.goto('/notifications');
    await expect(page.getByRole('tab', { name: 'ส่งประกาศ' })).toHaveCount(0);
    const core = await tokenFor(request, 'core');
    const r = await request.post('/api/v1/notifications/broadcasts', {
      headers: auth(core),
      data: { audience: 'ALL', title: 'ไม่ควรส่งได้', body: 'x' },
    });
    expect(r.status()).toBe(403);
  });

  test('push registration only accepts real push services', async ({ request }) => {
    const core = await tokenFor(request, 'core');
    const bad = await request.post('/api/v1/push/subscriptions', {
      headers: auth(core),
      data: { endpoint: 'https://internal.example/hook', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } },
    });
    expect(bad.status()).toBe(400);
    const summary = await (await request.get('/api/v1/notifications/summary', { headers: auth(core) })).json();
    expect(summary.data.push.enabled).toBe(true);
    expect(summary.data.push.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
  });

  test('@phone the header bell shows the unread count', async ({ page, request }) => {
    await signIn(page, 'core');
    const core = await tokenFor(request, 'core');
    await request.post('/api/v1/notifications/test', { headers: auth(core) });
    const bell = page.getByTestId('notification-bell');
    await expect(bell).toBeVisible();
    await expect(bell).toHaveAccessibleName(/ยังไม่อ่าน \d+ รายการ/, { timeout: 10_000 });
    await bell.click();
    await expect(page.getByRole('heading', { level: 1, name: 'การแจ้งเตือน' })).toBeVisible();
  });
});
