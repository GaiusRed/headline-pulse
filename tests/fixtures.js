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
    await page.route('https://picsum.photos/**', route => route.abort());
    await use(page);
  },
});

export { expect };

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

export async function dense(page) {
  let count = 0;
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

export function denseModel() {
  const stories = defaults.flatMap((source, feedIndex) => Array.from({ length: 10 }, (_, i) => {
    const rank = 1 + i * defaults.length + feedIndex;
    return {
      title: titles[(i + feedIndex) % titles.length],
      publisher: source.api ? 'example.org via Hacker News' : source.publisher ?? source.label,
      url: 'https://example.org/' + source.category + '/' + i,
      feedIndex, feedUrl: source.url, rank, power: (80 - rank) / 79,
      color: ['#ff9082', '#faca66', '#5bdbc4', '#aa9afa', '#ffa6df', '#77cafc', '#a4ec86', '#fcad74'][feedIndex],
    };
  }));
  const activity = { bins: Array(60).fill(null), minute: 0, burst: 0, byFeed: [], state: 'Normal', ink: false };
  return { stories, arrivals: [], sort: 'categorized', activity, motion: 'normal', fps: 30, photos: true,
    highlights: [], density: 'auto' };
}

export async function mountView(page, id, model = denseModel()) {
  await page.route('**/view-test', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/style.css"><script src="${cdn}"></script><nav></nav><main></main>`,
  }));
  await page.goto('/view-test');
  await page.evaluate(async ({ id, model }) => {
    model.arrivals = new Set(model.arrivals);
    model.activity.byFeed = new Map(model.activity.byFeed);
    window.model = model;
    const view = await import('/visualizations/' + id + '.js');
    const main = document.querySelector('main');
    window.instance = id === 'surface' ? view.mountSurface(main, ({ stories, measure }, width) => {
      let height = 0;
      const boxes = stories.map(story => {
        const y = height;
        height += Math.max(44, measure(story, width));
        return { url: story.url, x: 0, y, width, height: height - y };
      });
      return { boxes, height };
    }) : view.mount(main);
    window.instance.update(model);
  }, { id, model });
}
