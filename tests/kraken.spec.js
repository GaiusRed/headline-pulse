import { test, expect, denseModel, mountView } from './fixtures.js';

const desktop = { width: 1920, height: 1080 };

test('eight arms, one link per URL, and gaze follows the selected arm in each order', async ({ page }) => {
  await page.setViewportSize(desktop);
  const model = denseModel();
  model.motion = 'still';
  await mountView(page, 'kraken', model);
  const links = page.locator('main a');
  const regions = () => page.locator('canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const light = (x, y, w, h) => ctx.getImageData(x, y, w, h).data.reduce((sum, v) => sum + v, 0);
    return [light(20, 70, 700, 110), light(1200, 830, 700, 130), light(860, 460, 200, 100)];
  });
  for (const sort of ['categorized', 'weights', 'random']) {
    if (sort === 'weights') model.stories.sort((a, b) => a.rank - b.rank);
    if (sort === 'random') model.stories.reverse();
    await page.evaluate(({ sort, stories }) => instance.update({ ...model, sort, stories }), { sort, stories: model.stories });
    expect(await links.evaluateAll(all => all.map(a => a.href))).toEqual(model.stories.map(s => s.url));
    expect(await links.evaluateAll(all => all.map(a => {
      const r = a.getBoundingClientRect();
      return Math.floor((a.offsetTop + r.height / 2) / 255) + (r.x > 960 ? 4 : 0);
    }))).toEqual(Array.from({ length: 80 }, (_, i) => Math.floor(i / 10)));
    const initial = await regions();
    await links.first().hover();
    const hover = await regions();
    expect(hover[0]).toBeGreaterThan(initial[0]);
    expect(hover[1]).toBe(initial[1]);
    expect(hover[2]).not.toBe(initial[2]);
    await page.mouse.move(0, 0);
    await links.last().focus();
    const focus = await regions();
    expect(focus[1]).toBeGreaterThan(initial[1]);
    expect(focus[0]).toBe(initial[0]);
    await links.last().blur();
  }
});

test('activity drives behavior without moving titles', async ({ page }) => {
  await page.setViewportSize(desktop);
  await mountView(page, 'kraken', { ...denseModel(), motion: 'still' });
  const frames = await page.evaluate(() => {
    const ctx = document.querySelector('canvas').getContext('2d');
    return ['Normal', 'Quiet', 'Increasing', 'Breaking', 'Burst', 'Normal'].map(state => {
      const byFeed = new Map([[model.stories[0].feedUrl, state === 'Burst' ? 5 : 0]]);
      instance.update({ ...model, activity: { ...model.activity, state, byFeed } });
      const light = ctx.getImageData(860, 290, 200, 260).data.reduce((sum, v) => sum + v, 0);
      return { light, positions: [...document.links].map(a => [a.offsetLeft, a.offsetTop]) };
    });
  });
  expect(new Set(frames.map(f => f.light)).size).toBe(5);
  expect(frames.at(-1)).toEqual(frames[0]);
  for (const frame of frames) expect(frame.positions).toEqual(frames[0].positions);
});

test('a short feed keeps its own arm and the ninth feed starts below the first eight', async ({ page }) => {
  await page.setViewportSize(desktop);
  const model = denseModel();
  model.stories.splice(1, 9);
  model.stories.push({ ...model.stories[0], feedIndex: 8, feedUrl: 'https://more.org', url: 'https://more.org/news' });
  await mountView(page, 'kraken', model);
  const anchors = page.locator('main a');
  await expect(anchors).toHaveCount(72);
  expect(await anchors.nth(1).evaluate(a => a.offsetTop)).toBeGreaterThan(255);
  expect(await anchors.last().evaluate(a => a.offsetTop)).toBeGreaterThan(1020);
});

test('@phone labels wrap on either side below the illustrated header', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mountView(page, 'kraken');
  const links = page.locator('main a');
  await expect(links).toHaveCount(80);
  expect(await links.evaluateAll(all => all.every((a, i) => {
    const r = a.getBoundingClientRect();
    return a.offsetTop >= 250 && (i % 2 ? r.left > 160 : r.right < 160) &&
      a.scrollHeight <= a.clientHeight + 1 && [...a.children].every(el => el.scrollHeight <= el.clientHeight + 1);
  }))).toBe(true);
});

test('burst ink darkens the water once and dissipates without replay on a fresh read', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-29T00:01:00Z'));
  await page.setViewportSize(desktop);
  await mountView(page, 'kraken');
  const burst = ink => page.evaluate(ink => {
    const activity = { ...model.activity, state: 'Burst', ink };
    instance.update({ ...model, activity, arrivals: new Set(model.stories.slice(0, 5).map(s => s.url)) });
  }, ink);
  // The transparent canvas gains opacity where dark ink covers open water.
  const water = () => page.locator('canvas').evaluate(canvas =>
    canvas.getContext('2d').getImageData(575, 465, 100, 80).data.reduce((sum, v, i) =>
      sum + (i % 4 === 3 ? v : -v), 0));
  await burst(true);
  await page.clock.fastForward(1500);
  const bloom = await water();
  await page.clock.fastForward(4000);
  const cleared = await water();
  expect(bloom).toBeGreaterThan(cleared + 100000);
  await page.locator('main a').first().hover();
  await burst(true);
  await page.evaluate(() => instance.pause());
  await page.mouse.move(0, 0);
  await page.evaluate(() => instance.resume());
  await page.clock.fastForward(1500);
  expect(bloom).toBeGreaterThan(await water() + 100000);
  await burst(false);
  await page.clock.fastForward(1500);
  expect(bloom).toBeGreaterThan(await water() + 100000);
});

test('pearls stay separate from burst and gaze', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mountView(page, 'kraken');
  const capture = () => page.evaluate(() => {
    const ctx = document.querySelector('canvas').getContext('2d');
    const light = (x, y, w, h) => ctx.getImageData(x, y, w, h).data.reduce((sum, value) => sum + value, 0);
    const first = document.links[0];
    return {
      armAssignments: [...document.links].map(a => [a.href, a.offsetLeft, a.offsetTop]),
      pearl: light(first.offsetLeft, first.offsetTop + first.offsetHeight - 8, first.offsetWidth, 34),
      gaze: light(860, 460, 200, 100),
      water: light(575, 465, 100, 80),
    };
  });
  const before = await capture();
  await page.evaluate(() => instance.highlight(['galaxy']));
  const after = await capture();
  expect(after.armAssignments).toEqual(before.armAssignments);
  expect(after.pearl).toBeGreaterThan(before.pearl);
  expect(after.gaze).toEqual(before.gaze);
  expect(after.water).toEqual(before.water);
  await page.locator('main a').first().focus();
  expect((await capture()).gaze).not.toEqual(before.gaze);
  await page.locator('main a').first().blur();
  await page.evaluate(() => instance.highlight([]));
  expect(await capture()).toEqual(before);
});

test('the ocean descends, freezes while hidden and returns to sunlight', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-29T00:01:00Z'));
  await mountView(page, 'kraken');
  const surface = () => page.locator('canvas').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, 8).data;
    return pixels.reduce((sum, value, i) => sum + (i % 4 === 1 ? value : 0), 0) * 4 / pixels.length;
  });
  const hide = hidden => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  const sun = await surface();
  await page.clock.fastForward(60000);
  const twilight = await surface();
  await page.clock.fastForward(60000);
  const abyss = await surface();
  expect(sun).toBeGreaterThan(twilight + 15);
  expect(twilight).toBeGreaterThan(abyss + 15);
  await hide(true);
  await page.clock.fastForward(120000);
  await hide(false);
  expect(await surface()).toEqual(abyss);
  await page.clock.fastForward(120000);
  expect(await surface()).toBeGreaterThan(sun - 10);
});

test('a whale keeps its silhouette when the dive crosses into midnight', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.clock.install({ time: new Date('2026-12-29T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-29T00:01:00Z'));
  // Schedule a school just before the 60-second boundary.
  await page.addInitScript(() => { Math.random = () => .31; });
  await mountView(page, 'kraken');
  await page.clock.fastForward(59000);
  await page.clock.fastForward(3000);
  const bodyGreen = await page.locator('canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    return ctx.getImageData(canvas.width / 2, Math.round(canvas.height * .17), 1, 1).data[1];
  });
  expect(bodyGreen).toBeLessThan(45);
});
