import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
export default defineConfig({
  testDir: './tests',
  testIgnore: 'live.spec.js',
  use: { baseURL },
  projects: [
    { name: 'desktop', testIgnore: ['mobile.spec.js', 'live.spec.js'] },
    ...[
      ['iPhone SE', 320, 568],
      ['iPhone 13', 390, 844],
      ['Pixel 7', 412, 839],
      ['iPad Mini', 768, 1024],
    ].map(([name, width, height]) => ({
      name,
      grep: name === 'iPhone 13' || name === 'Pixel 7' ? /mobile\.spec\.js|@phone/ : /mobile\.spec\.js/,
      use: { ...devices[name], viewport: { width, height } },
    })),
  ],
  webServer: {
    command: 'python -m http.server 4173 --bind 127.0.0.1 --directory site',
    url: baseURL,
  },
});
