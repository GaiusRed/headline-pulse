import { test, expect, dense } from './fixtures.js';
import { defaults } from '../site/feeds.js';

test.use({ viewport: { width: 1920, height: 1080 } });

async function start(page, view) {
  const { feeds } = await dense(page);
  await page.clock.install();
  await page.addInitScript(settings => localStorage.setItem('headline-pulse', JSON.stringify(settings)),
    { view, sources: defaults.map(source => source.url) });
  await page.goto('/');
  await expect(page.locator('.' + view + ' a')).toHaveCount(80);
  return feeds[0];
}

test('Exchange compares each move with the last ranking and clears the arrows', async ({ page }) => {
  const feed = await start(page, 'exchange');
  const links = page.locator('section').first().locator('a');
  const arrows = page.locator('main').getByText(/↑|↓/);
  await expect(arrows).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    [feed[0], feed[1]] = [feed[1], feed[0]];
    await page.clock.fastForward(5000);
    await expect(links.first()).toHaveAccessibleName(feed[0].title);
    await expect(links.first()).toContainText('↑');
    await expect(links.nth(1)).toContainText('↓');
    await expect(arrows).toHaveCount(0);
  }
});

test('River slides a promotion left and stops the current after the move', async ({ page }) => {
  const feed = await start(page, 'river');
  const lane = page.locator('section').first();
  const links = lane.locator('a');
  expect(await links.evaluateAll(nodes => nodes.map(a => a.getBoundingClientRect().left)))
    .toEqual([120, 300, 480, 660, 840, 1020, 1200, 1380, 1560, 1740]);
  [feed[0], feed[1]] = [feed[1], feed[0]];
  await page.clock.fastForward(5000);
  await expect(links.first()).toHaveAccessibleName(feed[0].title);
  expect(await links.first().evaluate(a => a.getAnimations()[0].effect.getKeyframes()[0].transform))
    .toBe('translateX(180px)');
  expect(await lane.locator('.stories').evaluate(list => list.getAnimations().length)).toBe(1);
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await links.last().boundingBox()).y).toBeGreaterThan((await links.first().boundingBox()).y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('the start of a long title remains readable at the top edge', async ({ page }) => {
  const feed = await start(page, 'exchange');
  feed[0].title = 'Long headline '.repeat(40);
  await page.clock.fastForward(5000);
  const title = page.locator('.title').first();
  await expect(title).toHaveText(feed[0].title);
  await page.locator('main a').first().focus();
  expect((await title.boundingBox()).y).toBeGreaterThanOrEqual(0);
});
