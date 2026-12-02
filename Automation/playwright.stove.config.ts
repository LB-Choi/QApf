import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './stove/tests', fullyParallel: true, forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'stove-report', open: 'never' }]],
  outputDir: 'stove-results',
  use: { baseURL: 'http://127.0.0.1:4317', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node stove/server.cjs', url: 'http://127.0.0.1:4317/api/account', reuseExistingServer: false },
});
