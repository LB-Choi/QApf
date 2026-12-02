import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests', outputDir: './test-results', fullyParallel: true,
  forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4318', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node nexon-server.cjs', url: 'http://127.0.0.1:4318', reuseExistingServer: false },
});
