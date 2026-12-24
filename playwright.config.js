const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/e2e', testMatch: '**/*.spec.js', fullyParallel: false, workers: 1,
  timeout: 90000, expect: { timeout: 10000 }, reporter: 'list', outputDir: './test-results',
  use: { baseURL: 'http://127.0.0.1:3087', viewport: { width: 1440, height: 1000 }, trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {} },
  webServer: { command: 'node tests/e2e/bio-server.js', url: 'http://127.0.0.1:3087/health', reuseExistingServer: false, timeout: 30000 },
});
