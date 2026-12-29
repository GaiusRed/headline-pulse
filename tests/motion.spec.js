import { test, expect, cdn, mountView } from './fixtures.js';

async function scene(page) {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  await mountView(page, 'surface');
  await page.evaluate(async () => {
    instance.destroy();
    const { mountSurface } = await import('/visualizations/surface.js');
    window.samples = [];
    window.instance = mountSurface(document.querySelector('main'), ({ stories }) => ({
      boxes: stories.map(({ url }, i) => ({ url, x: 0, y: i * 70, width: 300, height: 70 })),
      height: 9000, events: ['rain', 'fog'],
      draw(ctx, t, frame) {
        samples.push({ ...frame, t, height: ctx.canvas.height });
      },
    }));
    instance.update(model);
  });
}

async function draws(page, ms = 1000) {
  await page.evaluate(() => samples.length = 0);
  await page.clock.runFor(ms);
  return page.evaluate(() => samples.length);
}

test('live caps apply during a hold and pause outlives visibility changes', async ({ page }) => {
  await scene(page);
  await page.locator('a').first().focus();
  for (const fps of [15, 30, 60]) {
    await page.evaluate(fps => instance.update({ ...model, fps }), fps);
    expect(Math.abs(await draws(page) - fps)).toBeLessThanOrEqual(1);
  }
  await page.evaluate(() => {
    instance.pause();
    for (const value of [true, false]) {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  expect(await draws(page)).toBe(0);
  await page.evaluate(() => instance.resume());
  expect(await draws(page)).toBeGreaterThan(0);
  await page.evaluate(() => instance.destroy());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await draws(page)).toBe(0);
});

test('reduced motion interrupts an event and still art follows the viewport', async ({ page }) => {
  await scene(page);
  await page.evaluate(() => {
    Math.random = () => 0;
    instance.update({ ...model, motion: 'cinematic', fps: 15 });
  });
  await page.clock.runFor(20500);
  expect(await page.evaluate(() => samples.at(-1)?.event)).toBe('rain');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.runFor(100);
  await expect.poll(() => page.evaluate(() => samples.at(-1)?.motion)).toBe('still');
  expect(await page.evaluate(() => samples.at(-1).event)).toBeFalsy();
  expect(await draws(page)).toBe(0);
  await page.evaluate(() => scrollTo(0, 3000));
  await page.clock.runFor(100);
  await expect.poll(() => page.evaluate(() => samples.at(-1)?.top)).toBeGreaterThan(2800);
  expect(await page.evaluate(() => samples.at(-1).height)).toBeLessThanOrEqual(720);
});

test('a blocked CDN draws one still with readable links', async ({ page }) => {
  await page.route(cdn, route => route.abort());
  await scene(page);
  expect(await page.evaluate(() => samples.map(s => s.motion))).toEqual(['still']);
  expect(await draws(page)).toBe(0);
  await expect(page.locator('a:visible')).toHaveCount(80);
});

test('slow frames reduce resolution before stopping ambient work', async ({ page }) => {
  await scene(page);
  await page.evaluate(() => {
    let cost = 0;
    performance.now = () => cost += 80;
  });
  await page.clock.runFor(3000);
  const frames = await page.evaluate(() => samples);
  expect(frames.some(s => s.quality < 1 && s.height < frames[0].height)).toBe(true);
  expect(frames.at(-1).motion).toBe('still');
  expect(await draws(page)).toBe(0);
});

test('a late CDN load starts the scene and reduction cancels arrival cues', async ({ page }) => {
  await scene(page);
  await page.evaluate(() => {
    const library = window.anime;
    window.anime = undefined;
    instance.update({ ...model, fps: 15 });
    window.anime = library;
    window.dispatchEvent(new Event('load'));
  });
  expect(await draws(page)).toBeGreaterThan(0);
  await page.evaluate(() => instance.update({ ...model, arrivals: new Set([model.stories[0].url]) }));
  const offset = () => page.locator('.arrival').evaluate(a => a.style.outlineOffset);
  expect(await offset()).not.toBe('');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(offset).toBe('');
});

test('80 matches share one frame loop and a bounded accent', async ({ page }) => {
  await scene(page);
  await page.evaluate(() => {
    const frames = new Set();
    const request = window.requestAnimationFrame;
    const cancel = window.cancelAnimationFrame;
    window.requestAnimationFrame = callback => {
      const id = request(t => { frames.delete(id); callback(t); });
      frames.add(id);
      return id;
    };
    window.cancelAnimationFrame = id => { frames.delete(id); cancel(id); };
    window.frameCount = () => frames.size;
    window.timerCount = 0;
    const schedule = window.setTimeout;
    window.setTimeout = (...args) => { timerCount++; return schedule(...args); };
  });
  const sample = async highlights => {
    await page.evaluate(highlights => instance.update({ ...model, highlights }), highlights);
    await page.clock.runFor(500);
    return page.evaluate(() => ({ frames: frameCount(), timers: timerCount }));
  };
  const one = await sample(['newborn']);
  const all = await sample(['a', 'e', 'i', 'o', 'u']);
  await expect(page.locator('main a[data-highlighted]')).toHaveCount(80);
  expect(all).toEqual(one);
  expect(all.frames).toBe(1);
  expect(await page.evaluate(() => samples.at(-1).accent)).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => instance.destroy());
  expect(await page.evaluate(() => frameCount())).toBe(0);
});

test('paused layout changes repaint highlights without starting the clock', async ({ page }) => {
  await scene(page);
  const frames = await page.evaluate(() => {
    instance.pause();
    instance.highlight(['e']);
    samples.length = 0;
    instance.update({ ...model, highlights: ['e'], stories: model.stories.slice(0, 8) });
    return samples.length;
  });
  expect(frames).toBe(1);
  expect(await draws(page)).toBe(0);
});
