import { defineConfig } from 'vitest/config';

// Vitest 設定檔：執行資料完整性比對與核心工具層單元測試，排除 Playwright E2E 目錄
export default defineConfig({
  test: {
    include: ['tests/**/*.spec.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**', 'dist/**'],
    environment: 'node',
    testTimeout: 30_000,
  },
});
