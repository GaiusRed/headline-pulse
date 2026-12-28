import { test, expect, cdn } from './fixtures.js';

const longTitle = 'Observatory releases first images of a newborn star emerging from the dust behind a distant spiral galaxy';
const view = page => page.getByRole('combobox', { name: 'View' });

async function start(page) {
  await page.clock.install();
  const titles = [longTitle, ...Array.from({ length: 15 }, (_, i) => 'Article ' + i)];
  let reads = 0;
  await page.route(/^https:\/\/(?!cdn\.jsdelivr\.net\/)/, route => {
    if (!route.request().url().includes('hn.algolia.com')) return route.fulfill({ body: '<rss><channel/></rss>' });
    reads++;
    return route.fulfill({ json: { hits: titles.map(title => ({ title, url: 'https://example.org/' + title })) } });
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link').first()).toHaveText(longTitle);
  return { titles, reads: () => reads };
}

for (const failure of ['blocked', 'corrupt', 'module']) {
  test(failure + ' failure preserves links', async ({ page }) => {
    await page.route(failure === 'module' ? '**/pulse.js' : cdn, route => failure === 'corrupt'
      ? route.fulfill({ body: 'window.anime = {}', contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } })
      : route.abort());
    const { titles } = await start(page);
    await page.waitForLoadState('networkidle');
    titles.unshift('Fresh');
    await page.clock.fastForward(5000);
    await expect(page.getByRole('link').first()).toHaveAttribute('href', 'https://example.org/Fresh');
    await expect(page.locator('main svg')).toHaveCount(0);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}

test('last selection wins', async ({ page }) => {
  let delayed;
  await page.route('**/spotlight.js', route => { delayed = route; });
  const { reads } = await start(page);
  await expect(page.locator('.pulse svg')).toBeVisible();
  await view(page).selectOption('spotlight');
  await expect.poll(() => !!delayed).toBe(true);
  await view(page).selectOption('pulse');
  await delayed.continue();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.pulse svg')).toHaveCount(1);
  expect(reads()).toBe(1);
  await view(page).selectOption('spotlight');
  await expect(page.locator('.spotlight svg')).toBeVisible();
  await view(page).selectOption('pulse');
  await expect(page.locator('.pulse svg')).toBeVisible();
  await page.clock.fastForward(12000);
  await expect(page.getByRole('link').first()).toHaveText(longTitle);
  expect(reads()).toBe(2);
});

test('paused switching freezes rotation and polling until resume', async ({ page }) => {
  const { reads } = await start(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await view(page).selectOption('spotlight');
  await expect(page.locator('.spotlight svg')).toBeVisible();
  await expect(page.getByRole('link')).toHaveText(longTitle);
  await page.clock.fastForward(15000);
  await expect(page.getByRole('link')).toHaveText(longTitle);
  expect(reads()).toBe(1);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(reads).toBe(2);
  await page.reload();
  await expect(view(page)).toHaveValue('spotlight');
});

test('Spotlight advances after 12 seconds and prioritizes a fresh lead', async ({ page }) => {
  const { titles } = await start(page);
  await view(page).selectOption('spotlight');
  const link = page.locator('.spotlight a');
  await expect(link).toHaveText(longTitle);
  await page.clock.fastForward(12000);
  await expect(link).toHaveText('Article 0');
  titles.unshift('Fresh');
  await page.clock.fastForward(5000);
  await page.waitForLoadState('networkidle');
  await expect(link).toHaveText('Article 0');
  await page.clock.fastForward(7000);
  await expect(link).toHaveText('Fresh');
});

test('focused stories hold position through refresh and hover', async ({ page }) => {
  const { titles } = await start(page);
  await expect(page.locator('.pulse svg')).toBeVisible();
  const lead = page.getByText(longTitle);
  await lead.focus();
  const box = await lead.boundingBox();
  titles.unshift('New');
  await page.clock.fastForward(5000);
  await page.waitForLoadState('networkidle');
  await expect(lead).toBeFocused();
  expect(await lead.boundingBox()).toEqual(box);
  await lead.hover();
  await page.keyboard.press('Tab');
  await view(page).focus();
  expect(await lead.boundingBox()).toEqual(box);
  await page.mouse.move(0, 0);
  await expect(page.getByRole('link').first()).toHaveText('New');
});

for (const reduced of [false, true]) {
  test(reduced ? 'reduced motion is immediate' : 'a burst moves once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const { titles } = await start(page);
    await expect(page.locator('.pulse svg')).toBeVisible();
    await page.evaluate(() => {
      window.moves = 0;
      const animate = window.anime.animate;
      window.anime.animate = (...args) => {
        window.moves++;
        return animate(...args);
      };
    });
    titles.unshift('First', 'Second');
    await page.clock.fastForward(5000);
    await expect(page.getByRole('link').first()).toHaveText('First');
    titles.push('Below the fold');
    await page.clock.fastForward(5000);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.moves)).toBe(reduced ? 0 : 1);
    for (const [width, height] of [[1920, 1080], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const boxes = await page.locator('main a').evaluateAll(links => links.map(a => a.getBoundingClientRect().toJSON()));
      expect(boxes.length).toBeGreaterThan(2);
      const visibleOverlaps = boxes.filter((rect, i) => rect.right > width || rect.bottom > height ||
        (i && rect.top < boxes[i - 1].bottom)).length;
      expect(visibleOverlaps).toBe(0);
    }
  });
}

test('pause discards a pending read before switching views', async ({ page }) => {
  const { reads } = await start(page);
  let pending;
  await page.route('https://hn.algolia.com/**', route => { pending = route; }, { times: 1 });
  await page.clock.fastForward(5000);
  await expect.poll(() => !!pending).toBe(true);
  await page.getByRole('button', { name: 'Pause' }).click();
  await pending.fulfill({ json: { hits: [] } });
  await page.waitForLoadState('networkidle');
  await view(page).selectOption('spotlight');
  await expect(page.locator('.spotlight a')).toHaveText(longTitle);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(reads).toBe(2);
});

test('shrinking Pulse keeps the last focused headline in view until blur', async ({ page }) => {
  await start(page);
  const last = page.locator('.pulse a').last();
  await last.focus();
  const focused = page.getByText(await last.textContent(), { exact: true });
  await page.setViewportSize({ width: 320, height: 330 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(focused).toBeFocused();
  await expect(focused).toBeInViewport();
  await view(page).focus();
  await expect(focused).toHaveCount(0);
  await expect(page.getByText(longTitle)).toBeInViewport();
});

test('paused Pulse clears stories when their source is removed', async ({ page }) => {
  await start(page);
  await expect(page.locator('.pulse svg')).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pulse a')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});

test('resize keeps focus and fits the lead inside the halo', async ({ page }) => {
  await start(page);
  const link = page.locator('.pulse a').first();
  await link.focus();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.locator('.pulse a').first()).toHaveCSS('font-size', '32px');
  await expect(link).toBeFocused();
  await view(page).selectOption('spotlight');
  const box = await page.locator('.spotlight a').boundingBox();
  expect(Math.hypot(box.width, box.height)).toBeLessThan(236);
});

test('a burst cannot replace a focused Spotlight article', async ({ page }) => {
  const { titles } = await start(page);
  await view(page).selectOption('spotlight');
  const link = page.locator('.spotlight a');
  await link.focus();
  titles.unshift(...Array.from({ length: 11 }, (_, i) => 'New ' + i));
  await page.clock.fastForward(12000);
  await page.waitForLoadState('networkidle');
  await expect(link).toBeFocused();
  await expect(link).toHaveText(longTitle);
  await view(page).focus();
  await page.clock.fastForward(12000);
  await expect(link).toHaveText('New 0');
});
