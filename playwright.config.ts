import { defineConfig, devices } from '@playwright/test';

// Playwright E2E 設定檔：以 vite preview 模擬 GitHub Pages 子路徑託管（/arkham-horror-vue/）
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/arkham-horror-vue/',
    trace: 'on-first-retry',
    screenshot: 'on',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/arkham-horror-vue/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
