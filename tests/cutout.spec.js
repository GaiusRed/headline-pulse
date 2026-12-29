import { test, expect, denseModel, mountView } from './fixtures.js';

async function centered(page) {
  const sheet = await page.locator('main').boundingBox();
  const lead = await page.locator('[data-rank="1"]').boundingBox();
  expect(Math.abs(lead.x + lead.width / 2 - sheet.x - sheet.width / 2)).toBeLessThan(1);
  expect(Math.abs(lead.y + lead.height / 2 - sheet.y - sheet.height / 2)).toBeLessThan(1);
  return lead;
}

test('leader stays centered in all sorts and exchanges without duplicates', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  data.photos = false;
  data.motion = 'still';
  await mountView(page, 'cutout', data);
  for (const sort of ['categorized', 'weights', 'random']) {
    await page.evaluate(sort => {
      model.sort = sort;
      if (sort === 'weights') model.stories.sort((a, b) => a.rank - b.rank);
      if (sort === 'random') model.stories.reverse();
      instance.update({ ...model });
    }, sort);
    const lead = await centered(page);
    expect(lead.width).toBeGreaterThan(lead.height * 2);
    const rects = await page.locator('main a').evaluateAll(nodes => nodes.map(a => a.getBoundingClientRect()));
    expect(rects).toHaveLength(80);
    expect(rects.filter(r => r.bottom > 1080 || r.width < 44 || r.height < 44 ||
      rects.some(q => q !== r && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top))).toEqual([]);
  }
  await page.evaluate(() => {
    const stories = model.stories.map(s => s.rank <= 2 ? { ...s, rank: 3 - s.rank } : s);
    instance.update({ ...model, stories });
  });
  await expect(page.locator('[data-rank="1"]')).toHaveAttribute('href', data.stories[10].url);
  expect(await page.locator('main a').evaluateAll(nodes => new Set(nodes.map(a => a.href)).size)).toBe(80);
  await centered(page);
});

test('full-width lead and unbroken touch headlines in a sparse feed @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = denseModel();
  data.stories.length = 4;
  data.stories[0].title = '世界 News '.repeat(32).trim();
  data.stories[2].publisher = 'LongSource'.repeat(15);
  await mountView(page, 'cutout', data);
  expect((await centered(page)).width).toBeGreaterThanOrEqual(300);
  await expect(page.getByRole('link', { name: data.stories[0].title })).toHaveCount(1);
  expect(await page.locator('main a, main .title, main .publisher').evaluateAll(nodes =>
    nodes.every(n => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight))).toBe(true);
});

test('one roller inks arrivals in page order then clears', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  data.photos = false;
  data.arrivals = [data.stories[1].url, data.stories.at(-1).url];
  await mountView(page, 'cutout', data);
  const ink = () => page.locator('canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    return [...document.querySelectorAll('main a')].filter(a =>
      ctx.getImageData(a.offsetLeft + 10, a.offsetTop + 10, 1, 1).data[3]).map(a => a.href);
  });
  await page.clock.runFor(500);
  expect(await ink()).toEqual(data.arrivals.slice(0, 1));
  await page.clock.runFor(450);
  expect(await ink()).toEqual(data.arrivals);
  await page.clock.runFor(350);
  expect(await ink()).toEqual([]);
});

test('blocked photos give their space back to adjacent articles', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  const requests = [];
  await page.route('https://picsum.photos/**', route => requests.push(route));
  await mountView(page, 'cutout', data);
  await expect.poll(() => requests.length).toBe(5);
  const area = () => page.locator('main a').evaluateAll(nodes =>
    nodes.reduce((sum, a) => sum + a.clientWidth * a.clientHeight, 0));
  const before = await area();
  await Promise.all(requests.map(route => route.abort()));
  await expect.poll(area).toBeGreaterThan(before);
});

test('editor marks survive clipping', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1540, height: 1302 });
  const data = denseModel();
  data.photos = false;
  data.stories[9].title = 'New edition '.repeat(50) + 'Casino';
  await mountView(page, 'cutout', data);
  const boxes = () => page.locator('main a').evaluateAll(nodes => nodes.map(a => a.getBoundingClientRect()));
  const before = await boxes();
  await page.evaluate(() => instance.highlight(['Casino']));
  const link = page.locator('main a[data-highlighted]');
  const title = link.locator('.title');
  expect(await title.evaluate(t => t.scrollHeight > t.clientHeight)).toBe(true);
  expect(await link.evaluate(a => getComputedStyle(a, '::before').content)).toContain('✱');
  await expect(link.locator('mark')).toHaveCSS('background-color', 'rgb(255, 245, 51)');
  await page.evaluate(() => instance.highlight(['e', 'a', 'i', 'o', 'u']));
  await expect(link).toHaveCount(80);
  expect(await boxes()).toEqual(before);
  await page.evaluate(() => instance.highlight([]));
  await expect(link).toHaveCount(0);
  expect(await boxes()).toEqual(before);
});

test('article count changes the page length around the centered leader', async ({ page }) => {
  await page.setViewportSize({ width: 1032, height: 872 });
  await mountView(page, 'cutout', { ...denseModel(), photos: false, motion: 'still' });
  const heights = [];
  for (const count of [8, 48, 80]) {
    await page.evaluate(count => instance.update({ ...model, stories: model.stories.slice(0, count) }), count);
    const [lead, scene] = await page.evaluate(() => [document.querySelector('[data-rank="1"]'),
      document.querySelector('main')].map(node => {
      const { y, height } = node.getBoundingClientRect();
      return { centerY: y + height / 2, height };
    }));
    expect(Math.abs(lead.centerY - scene.centerY)).toBeLessThanOrEqual(1);
    heights.push(scene.height);
  }
  expect(heights[0]).toBeLessThan(heights[1]);
  expect(heights[1]).toBeLessThan(heights[2]);
});
