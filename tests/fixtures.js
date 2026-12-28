import { defaults } from '../site/feeds.js';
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

export async function dense(page) {
  let count = 0;
  const titles = [
    'Observatory releases first images of a newborn star emerging from the dust of a distant galaxy',
    'Passenger rail service returns after months of repairs',
    'Universities open new research centres along the coast',
    'New satellite maps reveal how rapidly the coastline is changing',
    'A long road home for the last families displaced by the storm',
    'Volunteers prepare for a busy holiday season',
    'The race to restore a historic theatre before opening night',
    'Schools bring back the tradition of growing food on campus',
    'An ambitious plan to recover the lost sounds of a city',
    'How engineers built a bridge across a shifting river',
    'Exhibition opens tomorrow', 'Evening update',
  ];
  const feeds = defaults.map(({ category }, i) => titles.map((title, j) => ({
    title: titles[(j + i) % titles.length],
    url: 'https://example.org/' + category + '/' + j,
    created_at: new Date(Date.UTC(2026, 11, 28, 0, -j)).toISOString(),
  })));
  for (const [i, source] of defaults.entries()) {
    await page.route(source.api ?? source.url, route => {
      count++;
      if (source.api) return route.fulfill({ json: { hits: feeds[i] } });
      const items = feeds[i].map(({ title, url, created_at }) =>
        `<item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${created_at}</pubDate></item>`).join('');
      return route.fulfill({ body: `<rss><channel>${items}</channel></rss>` });
    });
  }
  return { feeds, reads: () => count };
}
