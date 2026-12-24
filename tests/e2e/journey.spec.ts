// QA-05 happy path in the browser: registrar adds a member with an appointment → invitation →
// the invitee signs in (first sign-in) and accepts → own profile → visible in the directory →
// counted on the dashboard. Every identity is synthetic (reserved .test domain) and unique per run.
import { expect, test, type Page } from '@playwright/test';

const DOMAIN = 'demo.kku-startup.test';

async function signInAs(page: Page, localPart: string) {
  await page.goto('/login');
  await page.getByTestId(`local-login-${localPart}`).click();
  // The app keeps a live notification stream open, so "network idle" never happens:
  // wait for the sign-in panel to go away and the signed-in view to settle instead.
  await expect(page.locator('[data-testid^="local-login-"]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('status').filter({ hasText: 'กำลังโหลด' })).toHaveCount(0, { timeout: 15_000 });
}

test('member → appointment → invitation → acceptance → directory → dashboard', async ({ browser, request }) => {
  const stamp = `${Date.now() % 1_000_000}`;
  const surname = `เส้นทางทดสอบ${stamp}`;
  const localPart = `e2e.${stamp}`;
  const email = `${localPart}@${DOMAIN}`;

  // 1. Registrar adds the member and appoints them in the current term, in one form.
  const registrar = await browser.newContext();
  const rp = await registrar.newPage();
  await signInAs(rp, 'registrar');
  await rp.goto('/core-team/new');
  await rp.getByLabel('ชื่อ (ไทย)').fill('สมมติ');
  await rp.getByLabel('นามสกุล (ไทย)').fill(surname);
  await rp.getByLabel('ชื่อเล่น').fill('ทดสอบ');
  await rp.getByText('แต่งตั้งตำแหน่งพร้อมกับเพิ่มสมาชิก').click();
  await rp.getByRole('combobox', { name: /^ตำแหน่ง/ }).selectOption({ label: 'สมาชิกฝ่ายเทคโนโลยี' });
  await rp.getByRole('button', { name: 'เพิ่มสมาชิก' }).click();
  await expect(rp).toHaveURL(/\/core-team\/[0-9a-f-]{36}$/);
  const memberId = rp.url().split('/').pop()!;
  await expect(rp.getByText('สมาชิกฝ่ายเทคโนโลยี').first()).toBeVisible();

  // 2. Invitation (API as the same registrar; the link carries the one-time token).
  const token = (await (await request.post('/api/v1/dev/login', { data: { email: `registrar@${DOMAIN}` } })).json()).data.access_token;
  const inv = await request.post('/api/v1/admin/invitations', {
    headers: { Authorization: `Bearer ${token}` },
    data: { memberId, email },
  });
  expect(inv.status()).toBe(201);
  const link = new URL((await inv.json()).data.link);

  // 3. The invitee opens the link signed out, signs in for the first time and accepts.
  expect((await request.post('/api/v1/dev/login', { data: { email, create: true } })).ok()).toBeTruthy();
  const invitee = await browser.newContext();
  const ip = await invitee.newPage();
  await ip.goto(link.pathname + link.search);
  await ip.getByTestId(`local-login-${localPart}`).click();
  await expect(ip.locator('#access-title')).toHaveText('ยืนยันคำเชิญเรียบร้อย');
  expect(ip.url()).not.toContain('token='); // the one-time token leaves the address bar/history
  await ip.getByRole('button', { name: 'ไปที่โปรไฟล์ของฉัน' }).click();
  await expect(ip.getByRole('heading', { level: 1, name: 'โปรไฟล์ของฉัน' })).toBeVisible();
  await expect(ip.getByText(surname).first()).toBeVisible();

  // The same link cannot be used again.
  const reuse = await invitee.newPage();
  await reuse.goto(link.pathname + link.search);
  await expect(reuse.locator('#access-title')).toHaveText('ใช้คำเชิญนี้ไม่ได้');

  // 4. Another member finds them in the directory.
  const core = await browser.newContext();
  const cp = await core.newPage();
  await signInAs(cp, 'core');
  await cp.goto('/directory');
  await cp.getByRole('searchbox').first().fill(surname);
  await expect(cp.getByText(surname).first()).toBeVisible();

  // 5. The dashboard counts them (registrar sees the registry total move past zero for TEC).
  await rp.goto('/dashboard');
  await expect(rp.getByRole('heading', { level: 1, name: 'แดชบอร์ด' })).toBeVisible();
  await expect(rp.getByText('ฝ่ายเทคโนโลยี').first()).toBeVisible();

  await Promise.all([registrar.close(), invitee.close(), core.close()]);
});
