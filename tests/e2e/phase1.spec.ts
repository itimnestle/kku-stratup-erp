// Phase 1 end-to-end flows on the local stack with synthetic demo identities.
import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, who: string) {
  await page.goto('/login');
  await page.getByTestId(`local-login-${who}`).click();
  // The app keeps a live notification stream open, so "network idle" never happens:
  // wait for the sign-in panel to go away and the signed-in view to settle instead.
  await expect(page.locator('[data-testid^="local-login-"]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('status').filter({ hasText: 'กำลังโหลด' })).toHaveCount(0, { timeout: 15_000 });
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

test.describe('access states', () => {
  test('signed-out users see the login page with the local demo panel', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByText('โหมดทดสอบในเครื่อง (ข้อมูลสมมติ)')).toBeVisible();
    await expect(page.getByTestId('local-login-admin')).toBeVisible();
  });

  test('a pending account waits for confirmation and sees no data', async ({ page }) => {
    await signIn(page, 'pending');
    await expect(page.locator('#access-title')).toHaveText(/รอ/);
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });

  test('a blocked account is told so', async ({ page }) => {
    await signIn(page, 'blocked');
    await expect(page.locator('#access-title')).toHaveText('บัญชีนี้ถูกระงับการใช้งาน');
  });

  test('an outsider (not invited, other domain) is refused', async ({ page }) => {
    await signIn(page, 'outsider');
    await expect(page.locator('#access-title')).toHaveText('บัญชีนี้ยังไม่ได้รับเชิญ');
  });
});

test.describe('role-based navigation', () => {
  test('super admin sees admin tools and every admin section loads', async ({ page }) => {
    await signIn(page, 'admin');
    await expect(heading(page, 'หน้าแรก')).toBeVisible();
    await page.goto('/dashboard');
    await expect(heading(page, 'แดชบอร์ด')).toBeVisible();
    for (const [path, title] of [
      ['/admin/users', 'บัญชีผู้ใช้'],
      ['/admin/invitations', 'คำเชิญ'],
      ['/admin/roles', 'บทบาทและสิทธิ์'],
      ['/admin/import', 'นำเข้า/ส่งออก'],
      ['/admin/audit', 'บันทึกการใช้งาน'],
    ] as const) {
      await page.goto(path);
      await expect(heading(page, title)).toBeVisible();
      await expect(page.getByText('ไม่มีสิทธิ์เข้าถึงส่วนนี้')).toHaveCount(0);
    }
  });

  test('a core member has no admin menu and is refused on admin URLs', async ({ page }) => {
    await signIn(page, 'core');
    await expect(heading(page, 'หน้าแรก')).toBeVisible();
    await expect(page.getByRole('link', { name: 'บัญชีผู้ใช้' })).toHaveCount(0);
    // The dashboard is an admin screen: no menu entry, and its URL lands on Home.
    await expect(page.getByRole('link', { name: 'แดชบอร์ด' })).toHaveCount(0);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/home$/);
    await page.goto('/admin/users');
    await expect(page.getByText('ไม่มีสิทธิ์เข้าถึงส่วนนี้')).toBeVisible();
    await page.goto('/core-team');
    await expect(page.getByText('ไม่มีสิทธิ์เข้าถึงส่วนนี้')).toBeVisible();
  });
});

test.describe('sign out', () => {
  const tokens = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith('-auth-token')));

  test('the rail button signs out even when the auth server cannot be reached', async ({ page }) => {
    await signIn(page, 'admin');
    await page.getByRole('button', { name: 'ออกจากระบบ' }).last().click();
    await expect(page.getByTestId('local-login-admin')).toBeVisible();
    expect(await tokens(page)).toEqual([]);
  });

  test('the menu sheet signs out on a phone @phone', async ({ page }) => {
    await signIn(page, 'core');
    await expect(page).toHaveURL(/\/home$/);
    await page.getByRole('navigation', { name: 'เมนูหลัก' }).last().getByRole('button', { name: 'เมนู' }).click();
    await page.getByRole('dialog', { name: 'เมนูทั้งหมด' }).getByRole('button', { name: 'ออกจากระบบ' }).click();
    await expect(page.getByTestId('local-login-core')).toBeVisible();
    expect(await tokens(page)).toEqual([]);
  });
});

test.describe('members', () => {
  test('registrar adds a synthetic member and lands on the record', async ({ page }) => {
    await signIn(page, 'registrar');
    await page.goto('/core-team/new');
    await expect(heading(page, 'เพิ่มสมาชิก')).toBeVisible();
    const surname = `ทดสอบอีทูอี${Date.now() % 100000}`;
    await page.getByLabel('ชื่อ (ไทย)').fill('สมมติ');
    await page.getByLabel('นามสกุล (ไทย)').fill(surname);
    await page.getByRole('button', { name: 'เพิ่มสมาชิก' }).click();
    await expect(page).toHaveURL(/\/core-team\/[0-9a-f-]{36}$/);
    await expect(heading(page, 'ข้อมูลสมาชิก')).toBeVisible();
    await expect(page.getByText(surname).first()).toBeVisible();
  });

  test('required fields are reported next to the inputs', async ({ page }) => {
    await signIn(page, 'registrar');
    await page.goto('/core-team/new');
    await page.getByRole('button', { name: 'เพิ่มสมาชิก' }).click();
    await expect(page).toHaveURL(/\/core-team\/new$/);
    await expect(page.getByText('กรุณากรอกชื่อ')).toBeVisible();
    // The first invalid field receives focus so the user lands on the problem.
    await expect(page.getByLabel('ชื่อ (ไทย)')).toBeFocused();
  });

  test('a member opens My profile and sees their completion', async ({ page }) => {
    await signIn(page, 'core');
    await page.goto('/my-profile');
    await expect(heading(page, 'โปรไฟล์ของฉัน')).toBeVisible();
    await expect(page.getByText(/%/).first()).toBeVisible();
  });
});

test.describe('organization and directory', () => {
  test('org chart renders the current term', async ({ page }) => {
    await signIn(page, 'president');
    await page.goto('/organization/chart');
    await expect(heading(page, 'โครงสร้างองค์กร')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'คณะกรรมการบริหาร' })).toBeVisible();
    await expect(page.getByText('ประธานชมรม').first()).toBeVisible();
  });

  test('the skills page left the menu; members who open its old link land on the directory', async ({ page }) => {
    await signIn(page, 'core');
    await expect(page.getByRole('link', { name: 'ทักษะ' })).toHaveCount(0);
    await page.goto('/skills');
    await expect(page).toHaveURL(/\/directory$/);
  });

  test('directory profile is drawn as a member badge', async ({ page }) => {
    await signIn(page, 'core');
    await page.goto('/directory');
    await page.locator('main a.card').first().click();
    await expect(page.getByRole('article', { name: 'บัตรสมาชิก' })).toBeVisible();
    await expect(page.getByText(/^KKUS-\d+$/).first()).toBeVisible();
  });

  test('directory search narrows the list', async ({ page }) => {
    await signIn(page, 'core');
    await page.goto('/directory');
    await expect(heading(page, 'สมุดรายชื่อ')).toBeVisible();
    const search = page.getByRole('searchbox').first();
    await search.fill('zzzz-no-such-person');
    await expect(page.getByText(/ไม่พบ/).first()).toBeVisible();
  });
});

test.describe('home', () => {
  test('home greets the member, searches the directory and opens services', async ({ page }) => {
    await signIn(page, 'core');
    await expect(page).toHaveURL(/\/home$/);
    const services = page.getByRole('navigation', { name: 'บริการ' });
    await expect(services.getByRole('link', { name: 'สมุดรายชื่อ' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'ค้นหาสมาชิก' }).fill('ภูมิ');
    await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
    await expect(page).toHaveURL(/\/directory\?q=/);
    await expect(heading(page, 'สมุดรายชื่อ')).toBeVisible();
  });
});

test.describe('legacy modules', () => {
  test('an appointed member opens club work without the old membership application', async ({ page }) => {
    await signIn(page, 'core');
    for (const [path, title] of [['/tasks', 'งาน'], ['/events', 'กิจกรรม'], ['/announcements', 'ประกาศ']] as const) {
      await page.goto(path);
      await expect(heading(page, title)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'ใบสมัครสมาชิก' })).toHaveCount(0);
    }
  });

  test('the executive board runs club work as committee', async ({ page }) => {
    await signIn(page, 'president');
    await page.goto('/events');
    await expect(heading(page, 'กิจกรรม')).toBeVisible();
    await expect(page.getByRole('button', { name: 'สร้างกิจกรรม' }).first()).toBeVisible();
  });

  test('alumni see no club-work buttons and get a plain message instead of the application form', async ({ page }) => {
    await signIn(page, 'alumni');
    await expect(page.getByRole('navigation', { name: 'บริการ' }).getByRole('link', { name: 'กิจกรรม' })).toHaveCount(0);
    await page.goto('/events');
    await expect(page.getByText('ส่วนนี้สำหรับสมาชิกปัจจุบัน')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'ใบสมัครสมาชิก' })).toHaveCount(0);
  });
});

test.describe('phone layout @phone', () => {
  test('bottom bar carries the primary destinations @phone', async ({ page }) => {
    await signIn(page, 'core');
    const bar = page.getByRole('navigation', { name: /หลัก|เมนู/ }).last();
    await expect(bar).toBeVisible();
    await bar.getByRole('link', { name: 'สมุดรายชื่อ' }).click();
    await expect(heading(page, 'สมุดรายชื่อ')).toBeVisible();
  });

  test('app shell: pinned bar takes the title, back returns to the same scroll spot, re-tap scrolls up @phone', async ({ page }) => {
    await signIn(page, 'admin');
    const bar = page.getByRole('navigation', { name: 'เมนูหลัก' }).last();
    await bar.getByRole('link', { name: 'สมุดรายชื่อ' }).click();
    await expect(heading(page, 'สมุดรายชื่อ')).toBeVisible();
    await expect(page.locator('main a.card').nth(4)).toBeVisible();
    await page.mouse.wheel(0, 700);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    // The large title has scrolled away: the pinned bar now names the screen.
    await expect(page.locator('main p[aria-hidden="false"]', { hasText: 'สมุดรายชื่อ' })).toBeVisible();
    const y = await page.evaluate(() => window.scrollY);
    await page.locator('main a.card').nth(4).click();
    await expect(page).toHaveURL(/\/directory\/[^/]+$/);
    await page.getByRole('link', { name: /^กลับไป/ }).click();
    await expect(page).toHaveURL(/\/directory$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
    // Tapping the tab you are already on goes back to the top.
    await bar.getByRole('link', { name: 'สมุดรายชื่อ' }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });
});
