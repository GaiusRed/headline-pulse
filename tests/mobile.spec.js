import { checkLayouts } from './density.js';
import { test, expect, dense } from './fixtures.js';

test('all 23 layouts preserve usable titles and sources in monitor and phone viewports', checkLayouts);

async function start(page) {
  const data = await dense(page);
  await page.goto('/');
  await expect(page.locator('.geode a')).toHaveCount(80);
  return data;
}

async function midway(page) {
  const link = page.locator('main a').nth(22);
  await link.evaluate(a => new Promise(resolve => {
    addEventListener('scroll', () => resolve(), { once: true });
    scrollBy(0, a.getBoundingClientRect().top - 55);
  }));
  await expect.poll(async () => Math.abs((await link.boundingBox()).y - 55)).toBeLessThan(2);
  return link;
}

test('long highlights wrap within Settings', async ({ page }) => {
  await start(page);
  await page.locator('#settings').tap();
  const term = 'x'.repeat(150);
  await page.getByLabel('Highlights').fill(term);
  await page.getByRole('button', { name: 'Add', exact: true }).tap();
  const remove = page.getByRole('button', { name: `Remove ${term} highlight` });
  await expect(remove).toBeVisible();
  expect(await page.locator('dialog').evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  await remove.tap();
  await expect(remove).toHaveCount(0);
});

test('Settings scrolls independently and returns to the same story', async ({ page }) => {
  await start(page);
  const link = await midway(page);
  await expect(page.locator('#settings')).toBeInViewport();
  await page.locator('#settings').tap();
  const interval = page.getByLabel('Refresh interval');
  await interval.selectOption({ label: '30 seconds' });
  await page.locator('#url').focus();
  await page.locator('#sources li').last().scrollIntoViewIfNeeded();
  expect(await page.locator('dialog').evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  const shuffle = page.locator('#shuffle');
  await shuffle.tap();
  await shuffle.fill('10');
  await page.locator('#close').tap();
  await expect.poll(async () => Math.abs((await link.boundingBox()).y - 55)).toBeLessThan(2);
  await page.reload();
  await page.locator('#settings').tap();
  await expect(interval.locator(':checked')).toHaveText('30 seconds');
  await expect(shuffle).toHaveValue('10');
});

test('pause and foreground return resume polling without replaying missed reads', async ({ page }) => {
  await page.clock.install();
  const { reads } = await start(page);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now() + 60000)));
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(reads).toBe(16);
  const pause = page.locator('#pause');
  await pause.tap();
  await page.clock.fastForward(60000);
  expect(reads()).toBe(16);
  await pause.tap();
  await expect.poll(reads).toBe(24);
});

test('rotation preserves the first visible article and keyboard focus', async ({ page }) => {
  await start(page);
  const link = await midway(page);
  await link.evaluate(a => a.focus({ preventScroll: true }));
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await expect.poll(async () => Math.abs((await link.boundingBox()).y - 55)).toBeLessThan(2);
  await expect(link).toBeFocused();
});

test('touch defers bursts and restores the next survivor when the anchor disappears', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { feeds, reads } = await start(page);
  const link = await midway(page);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  const next = await page.locator('main a').nth(23).getAttribute('href');
  const opened = [];
  page.on('popup', popup => opened.push(popup));
  await link.dispatchEvent('touchstart');
  await link.dispatchEvent('touchmove');
  await page.evaluate(() => new Promise(resolve => {
    addEventListener('scroll', () => resolve(), { once: true });
    scrollBy(0, 15);
  }));
  feeds[2].splice(2, 1);
  feeds[0].shift();
  await page.clock.fastForward(5000);
  await expect.poll(reads).toBe(16);
  await page.waitForLoadState('networkidle');
  await page.clock.runFor(50);
  await expect(link).not.toHaveAttribute('href', next);
  await link.dispatchEvent('touchend');
  await page.clock.runFor(100);
  await page.evaluate(() => new Promise(resolve => {
    addEventListener('scroll', () => resolve(), { once: true });
    scrollBy(0, 5);
  }));
  await page.clock.runFor(100);
  await expect(link).not.toHaveAttribute('href', next);
  await page.clock.runFor(200);
  expect(opened).toHaveLength(0);
  await expect(link).toHaveAttribute('href', next);
  expect(Math.abs((await link.boundingBox()).y - 35)).toBeLessThan(2);
});

for (const view of ['geode', 'cutout', 'pinboard', 'warp', 'blueprint', 'neon', 'pulse', 'kraken']) {
  test(view + ' keeps all stories reachable in portrait and landscape', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { feeds } = await dense(page);
    feeds.forEach(feed => { feed[2].title = '東京 Manila ' + 'x'.repeat(75); });
    await page.goto('/#' + view);
    const links = page.locator('main.' + view + ' a');
    await expect(links).toHaveCount(80);
    const { width, height } = page.viewportSize();
    for (const viewport of [{ width, height }, { width: height, height: width }]) {
      await page.setViewportSize(viewport);
      for (const enlarged of [false, true]) {
        const failures = await links.evaluateAll((links, enlarged) => {
          document.documentElement.style.fontSize = enlarged ? '130%' : '';
          const edge = document.querySelector('nav').getBoundingClientRect().bottom;
          const failed = [];
          window.dispatchEvent(new Event('resize'));
          for (const link of links) {
            link.scrollIntoView({ block: 'center' });
            if (link.getBoundingClientRect().top < edge) scrollBy(0, link.getBoundingClientRect().top - edge);
            const box = link.getBoundingClientRect();
            if (box.width < 44 || box.height < 44 || box.left < 0 || box.right > innerWidth ||
                (box.height <= innerHeight - edge && (box.top < edge - 1 || box.bottom > innerHeight + 1)) ||
                [...link.querySelectorAll('.title, .publisher')].some(line => {
                  const rect = line.getBoundingClientRect();
                  return !line.textContent || line.scrollWidth > line.clientWidth + 1 ||
                    rect.top < box.top || rect.bottom > box.bottom ||
                    !link.contains(document.elementFromPoint(rect.left + rect.width / 2, Math.max(edge + 1, rect.top + 4)));
                })) failed.push(link.href);
          }
          if (document.documentElement.scrollWidth > innerWidth) failed.push('page overflow');
          return failed;
        }, enlarged);
        expect(failures, JSON.stringify({ viewport, enlarged })).toEqual([]);
      }
    }
  });
}

test('tapping the title or publisher opens one article', async ({ page, context }) => {
  await context.route('https://example.org/**', route => route.fulfill({ body: 'Article' }));
  await start(page);
  const link = page.locator('main a').first();
  const href = await link.getAttribute('href');
  for (const selector of ['.title', '.publisher']) {
    const opened = page.waitForEvent('popup');
    await link.locator(selector).tap();
    const popup = await opened;
    await expect(popup).toHaveURL(href);
    expect(context.pages()).toHaveLength(2);
    await popup.close();
  }
});

test('rotation during a handoff keeps the visible story and picker focus', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({ interval: 60000 })));
  const { reads } = await start(page);
  const link = await midway(page);
  const href = await link.getAttribute('href');
  await page.locator('#view').focus();
  await page.selectOption('#view', 'warp');
  await page.locator('.departing').waitFor({ state: 'attached' });
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await expect(page.locator('.departing')).toHaveCount(0);
  await expect(link).toHaveAttribute('href', href);
  expect(Math.abs((await link.boundingBox()).y - 55)).toBeLessThan(2);
  await expect(page.locator('#view')).toBeFocused();
  expect(reads()).toBe(8);
});

test('a shortened story stays visible below the controls after rotation', async ({ page }) => {
  await start(page);
  const link = page.locator('main a').nth(22);
  await page.addStyleTag({ content: '@media (orientation: portrait) { main a:nth-of-type(23) { min-height: 240px; } }' });
  await link.evaluate(a => new Promise(resolve => {
    addEventListener('scroll', () => resolve(), { once: true });
    scrollBy(0, a.getBoundingClientRect().top + 80);
  }));
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await expect.poll(async () => (await link.boundingBox()).y).toBeGreaterThanOrEqual(59);
});
