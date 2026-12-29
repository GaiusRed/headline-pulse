import { test, expect, denseModel, mountView, cdn } from './fixtures.js';

async function freeze(page) {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
}

test('clear street, readable signs in every weather and during a train crossing', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await freeze(page);
  const external = [];
  page.on('request', request => {
    if (!request.url().startsWith('http://127.0.0.1:') && request.url() !== cdn) external.push(request.url());
  });
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = navigator.geolocation.watchPosition = () => window.located = true;
  });
  await mountView(page, 'neon');
  const signs = () => page.locator('main a').evaluateAll(links => links.map(a => {
    const r = a.getBoundingClientRect();
    return [r.left, r.right, r.bottom, r.height, getComputedStyle(a.querySelector('.title')).opacity];
  }));
  const initial = await signs();
  expect(initial).toHaveLength(80);
  for (const [left, right, bottom, height, opacity] of initial) {
    expect((right < 850 || left > 1070) && bottom <= 1080 && height >= 44 && opacity === '1').toBe(true);
  }
  const frames = new Set();
  for (let i = 0; i < 6; i++) {
    await page.evaluate(async i => {
      instance.destroy();
      const { mount } = await import('/visualizations/neon.js');
      window.instance = mount(document.querySelector('main'));
      Math.random = () => 0;
      instance.update(model);
      Math.random = () => i / 6 + .01;
    }, i);
    await page.clock.fastForward(41000);
    await page.clock.fastForward(3000);
    frames.add(await page.locator('main canvas').evaluate(canvas => {
      const copy = document.createElement('canvas');
      copy.getContext('2d').drawImage(canvas, 810, 0, 300, 1020, 0, 0, 300, 150);
      return copy.toDataURL();
    }));
    expect(await signs()).toEqual(initial);
  }
  expect(frames.size).toBe(6);
  expect(external).toEqual([]);
  expect(await page.evaluate(() => window.located)).toBeFalsy();
});

test('sparse signs wrap below the skyline @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = denseModel();
  data.stories.length = 2;
  data.stories[0].title = 'longnews'.repeat(42);
  data.stories[0].publisher = 'publisher'.repeat(10);
  await mountView(page, 'neon', data);
  const links = page.locator('main a');
  await expect(links).toHaveCount(2);
  expect(await links.evaluateAll(nodes => nodes.every(a =>
    a.offsetTop > 100 && a.scrollHeight <= a.clientHeight && a.scrollWidth <= a.clientWidth))).toBe(true);
});

test('the glow travels inward only on a new sign', async ({ page }) => {
  await freeze(page);
  const data = denseModel();
  data.stories.length = 2;
  data.arrivals = [data.stories[0].url];
  await mountView(page, 'neon', data);
  const radii = [];
  for (const ms of [160, 400, 600]) {
    await page.clock.fastForward(ms);
    radii.push(await page.evaluate(() => {
      const canvas = document.querySelector('main canvas');
      const ctx = canvas.getContext('2d');
      return [...document.querySelectorAll('main a')].map(a => {
        const x = a.offsetLeft + Math.floor(a.offsetWidth / 2);
        const y = a.offsetTop + Math.floor(a.offsetHeight / 2);
        const row = ctx.getImageData(x, y, Math.floor(a.offsetWidth / 2), 1).data;
        for (let i = 0; i < row.length; i += 4) {
          if (row[i] > 220 && row[i + 3] > 10) return i / 4;
        }
        return 0;
      });
    }));
  }
  expect(radii[0][0]).toBeGreaterThan(radii[1][0]);
  expect(radii[1][0]).toBeGreaterThan(0);
  expect(radii[2][0]).toBe(0);
  expect(radii.map(r => r[1])).toEqual([0, 0, 0]);
});

test('marquee bulbs leave letters readable', async ({ page }) => {
  await freeze(page);
  const data = denseModel();
  data.stories.length = 2;
  data.stories[0].feedIndex = 1;
  data.arrivals = [data.stories[0].url];
  data.highlights = ['star'];
  await page.addInitScript(() => Math.random = () => 0);
  await mountView(page, 'neon', data);
  await page.evaluate(() => Math.random = () => .4);
  const contrast = () => page.locator('a.arrival').evaluate(a => {
    const ctx = document.querySelector('canvas').getContext('2d');
    const rgb = color => color.match(/\d+/g).map(Number);
    const luminance = channels => {
      const [r, g, b] = channels.map(n => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4);
      return .2126 * r + .7152 * g + .0722 * b + .05;
    };
    const backing = rgb(getComputedStyle(document.querySelector('main svg path[fill^="rgb"]')).fill);
    const ink = Math.min(...Array.from(a.children, n => luminance(rgb(getComputedStyle(n).color))));
    const row = ctx.getImageData(a.offsetLeft, a.offsetTop + a.offsetHeight / 2, a.offsetWidth, 1).data;
    let minimum = Infinity;
    for (let i = 0; i < row.length; i += 4) {
      const alpha = row[i + 3] / 255;
      const background = backing.map((n, j) => n * (1 - alpha) + row[i + j] * alpha);
      minimum = Math.min(minimum, ink / luminance(background));
    }
    return minimum;
  });
  const samples = [];
  for (const ms of [50, 110, 400, 41000, 1000, 2000]) {
    await page.clock.fastForward(ms);
    samples.push(await contrast());
  }
  const minimumContrast = Math.min(...samples);
  expect(minimumContrast).toBeGreaterThanOrEqual(4.5);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('main')).toHaveAttribute('data-motion', 'still');
  const bulbs = () => page.locator('main canvas').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, 400, 20).data;
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 240 && pixels[i + 1] > 210 && pixels[i + 2] < 220 && pixels[i + 3] > 200) lit++;
    }
    return lit;
  });
  expect(await bulbs()).toBeGreaterThan(50);
  await page.evaluate(() => instance.highlight([]));
  expect(await bulbs()).toBe(0);
});

test('a landmark survives layout changes between street events', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  await page.addInitScript(() => { Math.random = () => 0; });
  await mountView(page, 'neon');
  await page.clock.fastForward(41000);
  await page.clock.fastForward(7000);
  expect(await page.evaluate(() => {
    const canvas = document.querySelector('main canvas');
    const before = canvas.toDataURL();
    window.dispatchEvent(new Event('resize'));
    return canvas.toDataURL() === before;
  })).toBe(true);
});
