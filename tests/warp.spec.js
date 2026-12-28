import { test, expect, denseModel, mountView } from './fixtures.js';

async function freeze(page) {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
}

function sky(page) {
  return page.locator('main canvas').evaluate(canvas => {
    const copy = document.createElement('canvas');
    copy.getContext('2d').drawImage(canvas, 0, 0, copy.width, copy.height);
    return copy.toDataURL();
  });
}

test('flight changes the background only', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await freeze(page);
  await mountView(page, 'warp');
  const rectangles = () => page.locator('main a').evaluateAll(links =>
    links.map(a => a.getBoundingClientRect().toJSON()));
  const initial = await rectangles();
  expect(initial).toHaveLength(80);
  expect(initial.every(r => r.bottom <= 1080 && r.height >= 44 && r.width >= 44)).toBe(true);
  const frames = new Set();
  for (const ms of [1000, 12000, 5000, 4000]) {
    await page.clock.fastForward(ms);
    frames.add(await sky(page));
    expect(await rectangles()).toEqual(initial);
  }
  expect(frames.size).toBe(4);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('main')).toHaveAttribute('data-motion', 'still');
  const still = await sky(page);
  await page.clock.fastForward(10000);
  expect(await sky(page)).toBe(still);
});

test('each encounter has distinct artwork at the same point in flight', async ({ page }) => {
  await freeze(page);
  const data = denseModel();
  data.stories.length = 2;
  data.motion = 'still';
  await mountView(page, 'warp', data);
  const frames = new Set();
  for (const choice of [0, .25, .5, .75]) {
    await page.evaluate(async choice => {
      instance.destroy();
      const { mount } = await import('/visualizations/warp.js');
      window.instance = mount(document.querySelector('main'));
      Math.random = () => 0;
      instance.update({ ...model, motion: 'normal' });
      Math.random = () => choice;
    }, choice);
    await page.clock.fastForward(40960);
    await page.clock.fastForward(3072);
    frames.add(await sky(page));
  }
  expect(frames.size).toBe(4);
});

test('sparse labels wrap full titles and publishers @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = denseModel();
  data.stories.length = 3;
  data.stories[0].title = '世界news'.repeat(60);
  data.stories[0].publisher = 'News'.repeat(20);
  await mountView(page, 'warp', data);
  const links = page.locator('main a');
  await expect(links).toHaveCount(3);
  expect(await links.evaluateAll(nodes => nodes.every(a =>
    a.scrollHeight <= a.clientHeight && a.scrollWidth <= a.clientWidth &&
    a.getBoundingClientRect().right <= 320))).toBe(true);
});

test('a real arrival changes only the brief flare', async ({ page }) => {
  await freeze(page);
  const data = denseModel();
  data.stories.length = 2;
  await mountView(page, 'warp', data);
  const samples = [];
  for (const arrival of [false, true]) {
    await page.evaluate(async arrival => {
      instance.destroy();
      const { mount } = await import('/visualizations/warp.js');
      window.instance = mount(document.querySelector('main'));
      instance.update({ ...model, arrivals: new Set(arrival ? [model.stories[0].url] : []) });
    }, arrival);
    await page.clock.fastForward(704);
    const peak = await sky(page);
    await page.clock.fastForward(1024);
    samples.push([peak, await sky(page)]);
  }
  expect(samples[0][0] === samples[1][0]).toBe(false);
  expect(samples[0][1] === samples[1][1]).toBe(true);
});

test('slow frames shed trails before the flight stops', async ({ page }) => {
  await freeze(page);
  await mountView(page, 'warp');
  await page.evaluate(() => {
    const ctx = document.querySelector('main canvas').getContext('2d');
    const curve = ctx.quadraticCurveTo.bind(ctx);
    window.trails = 0;
    ctx.quadraticCurveTo = (...args) => { trails++; curve(...args); };
    let cost = 0;
    performance.now = () => cost += 80;
  });
  await page.clock.runFor(100);
  const before = await page.evaluate(() => trails);
  await page.clock.runFor(500);
  await page.evaluate(() => window.trails = 0);
  await page.clock.runFor(100);
  const after = await page.evaluate(() => trails);
  expect(after).toBeGreaterThan(0);
  expect(after).toBeLessThan(before);
});
