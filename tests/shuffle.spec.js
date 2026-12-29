import { test, expect, dense } from './fixtures.js';

async function start(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  const data = await dense(page);
  await page.goto('/');
  await expect(page.locator('.geode a')).toHaveCount(80);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await seconds(page, 10);
  return data;
}

async function seconds(page, value) {
  await page.click('#settings');
  await page.fill('#shuffle', String(value));
  await closeSettings(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse')).shuffleSeconds)).toBe(value);
}

async function closeSettings(page) {
  await page.evaluate(() => {
    window.settingsClosed = new Promise(resolve => {
      document.querySelector('dialog').addEventListener('close', () => resolve(), { once: true });
    });
  });
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.settingsClosed);
}

async function advance(page, ms = 10000) {
  const picker = page.locator('#view');
  const before = await picker.inputValue();
  await page.clock.fastForward(ms);
  await expect(picker).not.toHaveValue(before);
  return picker.inputValue();
}

test('shuffle gives each view a turn per round and keeps polling independent', { tag: '@phone' }, async ({ page }) => {
  const { reads } = await start(page);
  await page.clock.fastForward(9999);
  await expect(page.locator('#view')).toHaveValue('geode');
  await expect.poll(reads).toBe(16);
  const first = ['geode', await advance(page, 1)];
  while (first.length < 8) first.push(await advance(page));
  expect(new Set(first).size).toBe(8);
  const second = [];
  while (second.length < 8) second.push(await advance(page));
  expect(new Set(second).size).toBe(8);
  await seconds(page, 0);
  await page.clock.fastForward(60000);
  await expect(page.locator('#view')).toHaveValue(second.at(-1));
});

test('overlapping holds preserve the remaining time until the last reader releases', async ({ page }) => {
  await start(page);
  await page.clock.fastForward(4000);
  const link = page.locator('main a').first();
  await link.hover();
  await page.clock.fastForward(15000);
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await page.mouse.move(1, 1);
  await page.clock.fastForward(15000);
  await link.dispatchEvent('touchstart');
  await page.click('#pause');
  await page.click('#settings');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.keyboard.press('Escape');
  await page.click('#pause');
  await page.clock.fastForward(15000);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(15000);
  await link.dispatchEvent('touchend');
  await page.clock.fastForward(150);
  await page.clock.fastForward(5999);
  await expect(page.locator('#view')).toHaveValue('geode');
  await advance(page, 1);
});

test('a mouse-focused headline remains readable after the pointer leaves', async ({ page }) => {
  await start(page);
  const link = page.locator('main a').first();
  await link.evaluate(a => a.addEventListener('click', e => e.preventDefault()));
  await link.click();
  await page.mouse.move(1, 1);
  await expect(link).toBeFocused();
  await page.clock.fastForward(15000);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#view')).toHaveValue('geode');
  await page.focus('#view');
  await advance(page);
});

test('a changed duration resets dwell and a manual choice starts a fresh round', async ({ page }) => {
  await start(page);
  await page.clock.fastForward(9000);
  await seconds(page, 3);
  await page.clock.fastForward(2999);
  await expect(page.locator('#view')).toHaveValue('geode');
  const chosen = await advance(page, 1);
  await page.selectOption('#view', chosen);
  await page.click('#settings');
  await page.clock.fastForward(15000);
  await closeSettings(page);
  await expect(page.locator('#view')).toHaveValue(chosen);
  const round = [chosen];
  while (round.length < 8) round.push(await advance(page, 3000));
  expect(new Set(round).size).toBe(8);
  await page.reload();
  await expect(page.locator('main')).toContainClass(chosen);
});

const alternatives = /visualizations\/(cutout|pinboard|warp|blueprint|neon|pulse|kraken)\.js/;

test('failed rounds try one alternative per interval without spending a turn on the current view', async ({ page }) => {
  await start(page);
  let attempts = 0;
  await page.route(alternatives, route => {
    attempts++;
    return route.abort();
  });
  for (let i = 1; i <= 15; i++) {
    await page.clock.fastForward(10000);
    await expect.poll(() => attempts).toBe(i);
    await expect(page.locator('#status')).toContainText('unavailable');
    await expect(page.locator('#view')).toHaveValue('geode');
  }
});

for (const action of ['disable', 'manual', 'pause']) {
  test(action + ' takes precedence over an in-flight automatic import', async ({ page }) => {
    await start(page);
    let pending;
    await page.route(alternatives, route => { pending = route; }, { times: 1 });
    await page.clock.fastForward(10000);
    await expect.poll(() => !!pending).toBe(true);
    await page.clock.fastForward(30000);
    await expect(page.locator('.geode a')).toHaveCount(80);
    const choice = pending.request().url().includes('warp.js') ? 'neon' : 'warp';
    if (action === 'manual') await page.selectOption('#view', choice);
    if (action === 'disable') await seconds(page, 0);
    if (action === 'pause') await page.click('#pause');
    await pending.continue();
    await page.waitForLoadState('networkidle');
    if (action === 'manual') {
      await expect(page.locator('main')).toContainClass(choice);
      await advance(page);
      await page.click('#settings');
      await page.selectOption('#interval', '15000');
      await page.reload();
      await expect(page.locator('main')).toContainClass(choice);
    } else {
      await page.clock.fastForward(30000);
      await expect(page.locator('main')).toContainClass('geode');
      if (action === 'pause') {
        await page.click('#pause');
        await page.clock.fastForward(1);
        await expect(page.locator('#view')).not.toHaveValue('geode');
      }
    }
  });
}

test('a failed automatic import costs one full dwell and permits manual retry', async ({ page }) => {
  await start(page);
  await page.route(alternatives, route => route.abort(), { times: 1 });
  await page.clock.fastForward(10000);
  await expect(page.locator('#status')).toContainText('unavailable');
  const failed = (await page.textContent('#status')).split(' ')[0].toLowerCase();
  await page.clock.fastForward(9999);
  await expect(page.locator('#view')).toHaveValue('geode');
  expect(await advance(page, 1)).not.toBe(failed);
  await page.selectOption('#view', failed);
  await expect(page.locator('main')).toContainClass(failed);
});

test('ten rounds release timers, frames, artwork and object URLs', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    const frames = new Set();
    const timers = new Set();
    const urls = new Set();
    const listeners = new Set();
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if ((this === window || this === document) && options?.signal) {
        listeners.add(listener);
        options.signal.addEventListener('abort', () => listeners.delete(listener), { once: true });
      }
      return add.call(this, type, listener, options);
    };
    for (const [schedule, cancel, pending] of [
      ['requestAnimationFrame', 'cancelAnimationFrame', frames],
      ['setTimeout', 'clearTimeout', timers],
    ]) {
      const request = window[schedule], clear = window[cancel];
      window[schedule] = (callback, ...args) => {
        const id = request((...values) => {
          pending.delete(id);
          callback(...values);
        }, ...args);
        pending.add(id);
        return id;
      };
      window[cancel] = id => { pending.delete(id); clear(id); };
    }
    const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
    URL.createObjectURL = blob => {
      const url = create(blob);
      urls.add(url);
      return url;
    };
    URL.revokeObjectURL = url => { urls.delete(url); revoke(url); };
    window.resources = () => ({
      timers: timers.size, frames: frames.size, listeners: listeners.size, urls: urls.size,
      canvases: document.querySelectorAll('canvas').length, nodes: document.querySelectorAll('*').length,
    });
  });
  await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({ highlights: ['rail'] })));
  await start(page);
  let baseline;
  for (let i = 0; i < 80; i++) {
    if (await page.inputValue('#view') === 'geode') {
      await page.clock.runFor(50);
      const sample = await page.evaluate(() => resources());
      expect(sample.canvases).toBe(1);
      expect(sample.urls).toBe(0);
      if (baseline) expect(sample).toEqual(baseline);
      baseline = sample;
      await advance(page, 9950);
    } else await advance(page);
  }
});
