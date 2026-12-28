import { defineConfig, devices } from '@playwright/test';

if (!process.env.PAGES_URL) throw new Error('Set PAGES_URL to the deployed GitHub Pages URL.');

export default defineConfig({
  testDir: './tests',
  testMatch: 'live.spec.js',
  outputDir: 'playwright-report/live',
  projects: [
    { name: 'desktop' },
    { name: 'iPhone 13', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } },
    { name: 'Pixel 7', use: { ...devices['Pixel 7'], viewport: { width: 412, height: 839 } } },
  ],
  timeout: 90000,
  expect: { timeout: 20000 },
});
