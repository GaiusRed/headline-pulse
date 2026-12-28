import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
export default defineConfig({
  testDir: './tests',
  testIgnore: 'live.spec.js',
  use: { baseURL },
  webServer: {
    command: 'python -m http.server 4173 --bind 127.0.0.1 --directory site',
    url: baseURL,
  },
});
