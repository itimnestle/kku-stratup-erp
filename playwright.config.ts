import { defineConfig, devices } from '@playwright/test';

// E2E runs against the local stack only (`npm run dev:local`: embedded PostgreSQL + synthetic
// demo data + local auth). It never points at a real Supabase project.
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:8090';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, grepInvert: /@phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: {
    command: 'npx tsx scripts/dev-local.ts reset',
    url: `${baseURL}/api/v1/dev/users`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
