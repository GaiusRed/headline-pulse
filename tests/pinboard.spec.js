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

test('a highlighted note keeps its angle and pin size', async ({ page }) => {
  await page.setViewportSize({ width: 1540, height: 1302 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('nav').style.height = '60px';
  }));
  await mountView(page, 'pinboard', { ...denseModel(), photos: false });
  const snapshot = () => page.evaluate(() => ({
    angles: [...document.querySelectorAll('a')].map(a => a.style.transform),
    pins: [...document.querySelectorAll('.pin circle')].map(c => ({ radius: c.r.baseVal.value })),
    canvas: document.querySelector('canvas').toDataURL(),
  }));
  const before = await snapshot();
  await page.evaluate(() => instance.highlight(['galaxy']));
  const after = await snapshot();
  expect(after.pins).toHaveLength(80);
  expect(after.pins.map(p => p.radius)).toEqual(before.pins.map(p => p.radius));
  expect(after.angles).toEqual(before.angles);
  expect(after.canvas === before.canvas).toBe(false);
  await page.evaluate(() => instance.highlight([]));
  expect((await snapshot()).canvas === before.canvas).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(1302);
});

test('morning blinds, afternoon shadows and desk light change through the day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T08:00:00Z'));
  await mountView(page, 'pinboard', { ...denseModel(), motion: 'still', photos: false });
  const scenes = new Set();
  for (const hour of [8, 15, 21]) {
    const localTime = await page.evaluate(hour => new Date().setHours(hour), hour);
    await page.clock.setFixedTime(localTime);
    scenes.add(await page.evaluate(() => {
      instance.update(model);
      return document.querySelector('canvas').toDataURL();
    }));
  }
  expect(scenes.size).toBe(3);
});

test('a corrected publication date ages the same note', async ({ page }) => {
  await mountView(page, 'pinboard', { ...denseModel(), motion: 'still', photos: false });
  const link = page.locator('main a').first();
  const neutral = await link.evaluate(a => a.style.color);
  await page.evaluate(() => instance.update({
    ...model, stories: model.stories.map(story => ({ ...story, publishedAt: Date.now() - 86400000 })),
  }));
  expect(await link.evaluate(a => a.style.color)).not.toBe(neutral);
});

test('a dated note ages while its rank and headline stay fixed', async ({ page }) => {
  const now = Date.UTC(2026, 11, 29, 7);
  await page.clock.setFixedTime(now);
  const data = denseModel();
  data.stories.length = 1;
  data.stories[0].publishedAt = now;
  await mountView(page, 'pinboard', data);
  const link = page.locator('main a');
  const before = await link.evaluate(a => a.style.color);
  await page.clock.setFixedTime(now + 3600000);
  await page.evaluate(() => instance.update(model));
  expect(await link.evaluate(a => a.style.color)).not.toBe(before);
});
