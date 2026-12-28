import { test as base, expect } from '@playwright/test';

export const cdn = 'https://cdn.jsdelivr.net/npm/animejs@5.1.0/dist/bundles/anime.umd.min.js';
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(cdn, route => route.fulfill({
      path: 'node_modules/animejs/dist/bundles/anime.umd.min.js',
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
    }));
    await use(page);
  },
});

export { expect };
