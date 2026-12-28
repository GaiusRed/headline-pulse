import { defineConfig } from '@playwright/test';

if (!process.env.PAGES_URL) throw new Error('Set PAGES_URL to the deployed GitHub Pages URL.');

export default defineConfig({
  testDir: './tests',
  testMatch: 'live.spec.js',
  timeout: 90000,
  expect: { timeout: 20000 },
});
