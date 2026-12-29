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
  const frames = new Set(), destinations = [];
  const first = page.locator('main a').first();
  const start = await first.boundingBox();
  for (let choice = 0; choice < 1; choice += .125) {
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
    expect(await first.boundingBox()).toEqual(start);
    await page.clock.fastForward(4000);
    destinations.push(await sky(page));
  }
  expect(frames.size).toBe(8);
  const wormhole = destinations.pop();
  expect(new Set(destinations).size).toBe(1);
  expect(wormhole === destinations[0]).toBe(false);
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  expect(await sky(page) === wormhole).toBe(true);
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

test('an orbit leaves the label and primary star fixed', async ({ page }) => {
  await page.setViewportSize({ width: 1540, height: 1302 });
  await freeze(page);
  const data = denseModel();
  data.stories[0].title += ' unique';
  await mountView(page, 'warp', data);
  const visibleLinks = await page.locator('main a').evaluateAll(links =>
    links.filter(a => a.getBoundingClientRect().bottom <= innerHeight).length);
  expect(visibleLinks).toBe(80);
  const leader = page.locator('main a[data-rank="1"]');
  const before = await leader.boundingBox();
  await leader.evaluate(link => {
    const center = link.offsetLeft + link.offsetWidth / 2;
    const ctx = document.querySelector('main canvas').getContext('2d');
    const arc = ctx.arc.bind(ctx);
    const glow = ctx.createRadialGradient.bind(ctx);
    window.primary = [];
    window.companion = [];
    ctx.arc = (x, y, ...args) => {
      companion.push([x, y]);
      arc(x, y, ...args);
    };
    ctx.createRadialGradient = (x, y, r, u, v, radius) => {
      if (Math.abs(x - center) < 1 && Math.abs(y - link.offsetTop) < 20) primary.push([x, y]);
      return glow(x, y, r, u, v, radius);
    };
    instance.highlight(['unique']);
  });
  await page.clock.fastForward(128);
  await page.clock.fastForward(896);
  const { primary, companion } = await page.evaluate(() => ({ primary, companion }));
  expect(primary).toHaveLength(2);
  expect(primary[0]).toEqual(primary[1]);
  expect(companion).toHaveLength(2);
  expect(companion[0]).not.toEqual(companion[1]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('main')).toHaveAttribute('data-motion', 'still');
  const still = await sky(page);
  await page.clock.fastForward(2000);
  expect(await sky(page)).toBe(still);
  await page.evaluate(() => instance.highlight([]));
  expect(await sky(page) === still).toBe(false);
  await leader.focus();
  await page.evaluate(() => {
    instance.update({ ...model, stories: [...model.stories].reverse(),
      arrivals: new Set(model.stories.map(story => story.url)) });
    companion.length = 0;
    instance.highlight(['e', 'a', 'i', 'o', 'u']);
  });
  expect(await page.evaluate(() => companion.length)).toBe(80);
  expect(await leader.boundingBox()).toEqual(before);
});
