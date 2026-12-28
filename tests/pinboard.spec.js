import { test, expect, denseModel, mountView } from './fixtures.js';

test('threads connect only one feed even when sorted by weight', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const model = denseModel();
  model.stories.sort((a, b) => a.rank - b.rank);
  await mountView(page, 'pinboard', { ...model, sort: 'weights', photos: false });
  const threads = await page.locator('.thread').evaluateAll(paths => {
    const links = [...document.querySelectorAll('a')];
    function feed({ x, y }) {
      const link = links.find(a => Math.abs(a.offsetLeft + a.offsetWidth / 2 - x) < 2 &&
        Math.abs(a.offsetTop - y) < 25);
      return link?.dataset.feed;
    }
    return paths.map(p => [feed(p.getPointAtLength(0)), feed(p.getPointAtLength(p.getTotalLength()))]);
  });
  expect(threads).toHaveLength(72);
  expect(threads.filter(([a, b]) => !a || a !== b)).toEqual([]);
  await expect(page.locator('main img')).toHaveCount(0);
});

test('stickers never cover links and failed prints give the space back', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const requests = [];
  await page.route('https://picsum.photos/**', route => requests.push(route));
  await mountView(page, 'pinboard');
  await expect.poll(() => requests.length).toBe(7);
  const area = () => page.locator('main a').evaluateAll(nodes =>
    nodes.reduce((sum, node) => sum + node.clientWidth * node.clientHeight, 0));
  const before = await area();
  await Promise.all(requests.map(route => route.abort()));
  await expect.poll(area).toBeGreaterThan(before);
  const links = await page.locator('main a').evaluateAll(nodes => nodes.map(a => a.getBoundingClientRect()));
  const stickers = await page.locator('.sticker').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
  expect(links).toHaveLength(80);
  expect(stickers.length).toBeGreaterThan(0);
  expect(links.filter(a => a.bottom > 1080 || a.width < 44 || a.height < 44 ||
    [...links, ...stickers].some(b => a !== b && a.left < b.right && b.left < a.right &&
      a.top < b.bottom && b.top < a.bottom))).toEqual([]);
});

test('sparse notes wrap long titles and sources @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const model = denseModel();
  model.stories.length = 3;
  model.stories[0].title = '?? news '.repeat(32);
  model.stories[1].publisher = 'Source'.repeat(25);
  await mountView(page, 'pinboard', model);
  await expect(page.getByRole('link')).toHaveCount(3);
  expect(await page.locator('a, .title, .publisher').evaluateAll(nodes => nodes.every(n =>
    n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1 &&
    n.getBoundingClientRect().right <= innerWidth))).toBe(true);
});
