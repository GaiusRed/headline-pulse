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

test('roller inks only the arrival then clears', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  data.photos = false;
  data.arrivals = [data.stories[0].url];
  await mountView(page, 'cutout', data);
  const ink = () => page.locator('canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    return [...document.querySelectorAll('main a')].filter(a =>
      ctx.getImageData(a.offsetLeft + 10, a.offsetTop + 10, 1, 1).data[3]).map(a => a.href);
  });
  await page.clock.runFor(500);
  expect(await ink()).toEqual(data.arrivals);
  await page.clock.runFor(800);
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
