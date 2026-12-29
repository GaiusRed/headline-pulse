import { test, expect, denseModel, mountView } from './fixtures.js';

test('facet clarity follows weight and bevel light leaves type stationary and readable', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  await mountView(page, 'geode');
  const read = () => page.locator('main a').evaluateAll(links => {
    const canvas = document.querySelector('main canvas');
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const top = canvas.getBoundingClientRect().top;
    const faces = document.querySelectorAll('main svg g');
    const luminance = color => {
      const [r, g, b] = color.match(/\d+/g).map(Number).map(n =>
        n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4);
      return .2126 * r + .7152 * g + .0722 * b + .05;
    };
    return links.map((link, i) => {
      const { x, y, width, height } = link.getBoundingClientRect();
      const face = luminance(getComputedStyle(faces[i].firstElementChild).fill);
      const ink = luminance(getComputedStyle(link).color);
      let lit = false;
      for (let row = Math.ceil(y - top); row < Math.floor(y + height - top); row++) {
        for (let col = Math.ceil(x); col < Math.floor(x + width); col++) {
          if (pixels[(row * canvas.width + col) * 4 + 3]) lit = true;
        }
      }
      return { x, y, width, height, lit, contrast: Math.max(face / ink, ink / face),
        frost: Number(getComputedStyle(faces[i].lastElementChild).opacity),
        rank: Number(link.dataset.rank), size: parseFloat(link.style.fontSize) };
    }).sort((a, b) => a.rank - b.rank);
  });
  const initial = await read();
  expect(initial).toHaveLength(80);
  for (const i of [0, 39]) {
    expect(initial[i].frost).toBeLessThan(initial[i + 39].frost);
    expect(initial[i].size).toBeGreaterThan(initial[i + 39].size);
  }
  expect(initial.every(p => !p.lit && p.contrast >= 4.5 && p.width >= 44 && p.height >= 44 &&
    p.y + p.height <= 1080 && p.x >= 0 && p.x + p.width <= 1920)).toBe(true);
  await page.evaluate(() => instance.update({ ...model, stories: structuredClone(model.stories) }));
  await page.clock.fastForward(7140);
  expect(await read()).toEqual(initial);
  await page.clock.fastForward(14280);
  expect(await read()).toEqual(initial);
});

test('sparse facets wrap long touch headlines and publishers @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = denseModel();
  data.stories.length = 3;
  data.stories[0].title = 'abc世界'.repeat(50);
  data.stories[0].publisher = 'News'.repeat(25);
  await mountView(page, 'geode', data);
  const links = page.locator('main a');
  await expect(links).toHaveCount(3);
  expect(await links.evaluateAll(nodes => nodes.every(link =>
    link.scrollHeight <= link.clientHeight && link.scrollWidth <= link.clientWidth &&
    link.getBoundingClientRect().right <= 320))).toBe(true);
});

test('uneven rows keep every target inside its facet', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  data.stories.length = 77;
  await mountView(page, 'geode', data);
  expect(await page.locator('main a').evaluateAll(links =>
    links.every(a => parseFloat(a.style.height) >= 44 && parseFloat(a.style.width) >= 44))).toBe(true);
});

test('arrival light reaches the neighboring face and fades', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 810 });
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  const data = denseModel();
  data.stories.length = 3;
  data.arrivals = [data.stories[0].url];
  await mountView(page, 'geode', data);
  const edge = () => page.locator('canvas').evaluate(canvas =>
    canvas.getContext('2d').getImageData(2, canvas.height / 2, 1, 1).data[3]);
  const initial = await edge();
  await page.clock.runFor(650);
  const crest = await edge();
  await page.clock.runFor(700);
  expect(crest).toBeGreaterThan(initial + 100);
  expect(crest).toBeGreaterThan(await edge() + 100);
});

test('veins preserve facet clarity with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1540, height: 1302 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const data = denseModel();
  data.stories[0].title += ' crystal';
  await mountView(page, 'geode', data);
  const read = () => page.evaluate(() => {
    const canvas = document.querySelector('main canvas');
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let gold = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 240 && pixels[i + 1] > 180 && pixels[i + 2] < 130 && pixels[i + 3] > 200) gold++;
    }
    return { gold, polygons: [...document.querySelectorAll('main svg g path:first-child')].map(p => p.getAttribute('d')) };
  });
  const before = await read();
  expect.soft(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(1302);
  expect(before.gold).toBe(0);
  await page.evaluate(() => instance.highlight(['crystal']));
  const after = await read();
  expect(after.polygons).toEqual(before.polygons);
  expect(after.gold).toBeGreaterThan(100);
  await page.evaluate(() => instance.highlight(['e', 'a', 'i', 'o', 'u']));
  expect((await read()).gold).toBeGreaterThan(after.gold * 10);
  await page.evaluate(() => instance.highlight([]));
  expect(await read()).toEqual(before);
});
