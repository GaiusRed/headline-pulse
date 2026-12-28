import { test, expect, dense } from './fixtures.js';

async function start(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  const data = await dense(page);
  await page.goto('/');
  await expect(page.locator('.pulse a')).toHaveCount(80);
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
  await expect(page.locator('#view')).toHaveValue('pulse');
  await expect.poll(reads).toBe(16);
  const first = ['pulse', await advance(page, 1)];
  while (first.length < 6) first.push(await advance(page));
  expect(new Set(first).size).toBe(6);
  const second = [];
  while (second.length < 6) second.push(await advance(page));
  expect(new Set(second).size).toBe(6);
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
  await expect(page.locator('#view')).toHaveValue('pulse');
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
  await expect(page.locator('#view')).toHaveValue('pulse');
  await page.focus('#view');
  await advance(page);
});

test('a changed duration resets dwell and a manual choice starts a fresh round', async ({ page }) => {
  await start(page);
  await page.clock.fastForward(9000);
  await seconds(page, 3);
  await page.clock.fastForward(2999);
  await expect(page.locator('#view')).toHaveValue('pulse');
  const chosen = await advance(page, 1);
  await page.selectOption('#view', chosen);
  await page.click('#settings');
  await page.clock.fastForward(15000);
  await closeSettings(page);
  await expect(page.locator('#view')).toHaveValue(chosen);
  const round = [chosen];
  while (round.length < 6) round.push(await advance(page, 3000));
  expect(new Set(round).size).toBe(6);
  await page.reload();
  await expect(page.locator('main')).toHaveClass(chosen);
});

const alternatives = /visualizations\/(tapestry|river|exchange|constellation|broadsheet)\.js/;

test('failed rounds try one alternative per interval without spending a turn on the current view', async ({ page }) => {
  await start(page);
  let attempts = 0;
  await page.route(alternatives, route => {
    attempts++;
    return route.abort();
  });
  for (let i = 1; i <= 11; i++) {
    await page.clock.fastForward(10000);
    await expect.poll(() => attempts).toBe(i);
    await expect(page.locator('#status')).toContainText('unavailable');
    await expect(page.locator('#view')).toHaveValue('pulse');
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
    await expect(page.locator('.pulse a')).toHaveCount(80);
    const choice = pending.request().url().includes('river.js') ? 'exchange' : 'river';
    if (action === 'manual') await page.selectOption('#view', choice);
    if (action === 'disable') await seconds(page, 0);
    if (action === 'pause') await page.click('#pause');
    await pending.continue();
    await page.waitForLoadState('networkidle');
    if (action === 'manual') {
      await expect(page.locator('main')).toHaveClass(choice);
      await advance(page);
      await page.click('#settings');
      await page.selectOption('#interval', '15000');
      await page.reload();
      await expect(page.locator('main')).toHaveClass(choice);
    } else {
      await page.clock.fastForward(30000);
      await expect(page.locator('main')).toHaveClass('pulse');
      if (action === 'pause') {
        await page.click('#pause');
        await page.clock.fastForward(1);
        await expect(page.locator('#view')).not.toHaveValue('pulse');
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
  await expect(page.locator('#view')).toHaveValue('pulse');
  expect(await advance(page, 1)).not.toBe(failed);
  await page.selectOption('#view', failed);
  await expect(page.locator('main')).toHaveClass(failed);
});
