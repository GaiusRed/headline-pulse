import { test, expect, cdn, dense } from './fixtures.js';

import { checkLayouts } from './density.js';

test('all 23 layouts preserve usable titles and sources in monitor and phone viewports', checkLayouts);

test('empty, short and additional feeds remain in configured order', async ({ page, context }) => {
  await context.route('https://example.org/**', route => route.fulfill({ body: 'Article' }));
  const { feeds } = await dense(page);
  feeds[0] = [];
  feeds[1].length = 2;
  await page.clock.install();
  let label = 'Custom';
  await page.route('https://custom.example/', route => route.fulfill({
    body: `<rss><channel><title>${label}</title><item><title>&lt;script&gt;</title><link>https://example.org/new</link></item></channel></rss>`,
  }));
  await page.goto('/');
  await page.locator('#settings').click();
  await page.locator('#url').fill('https://custom.example/');
  await page.getByRole('button', { name: 'Add feed' }).click();
  await page.locator('#close').click();
  const main = page.locator('main.geode');
  await expect(main.locator('a')).toHaveCount(63);
  await expect(main.locator('a[data-feed="0"]')).toHaveCount(0);
  await expect(main.locator('a[data-feed="1"]')).toHaveCount(2);
  const link = main.getByRole('link', { name: '<script>', exact: true });
  await expect(link).toHaveAccessibleDescription('Custom');
  label = '&lt;img&gt;';
  await page.clock.fastForward(5000);
  await expect(link).toHaveAccessibleDescription('<img>');
  await expect(link.locator('img,script')).toHaveCount(0);
  expect(await link.evaluate(a => a.getAnimations().length)).toBe(0);
  for (const selector of ['.title', '.publisher']) {
    const opened = page.waitForEvent('popup');
    await link.locator(selector).click();
    const popup = await opened;
    await expect(popup).toHaveURL('https://example.org/new');
    await popup.close();
  }
});

const longTitle = 'Observatory releases first images of a newborn star emerging from the dust behind a distant spiral galaxy';
const leader = page => page.locator('main a[data-rank="1"], main:not(.surface) a:first-child');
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
  await expect(leader(page)).toHaveAccessibleName(longTitle);
  return { titles, reads: () => reads };
}

for (const failure of ['blocked', 'corrupt', 'module']) {
  test(failure + ' failure preserves links', { tag: '@phone' }, async ({ page }) => {
    await page.route(failure === 'module' ? '**/geode.js' : cdn, route => failure === 'corrupt'
      ? route.fulfill({ body: 'window.anime = {}', contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } })
      : route.abort());
    const { titles, reads } = await start(page);
    await page.waitForLoadState('networkidle');
    const lead = leader(page);
    await lead.focus();
    await page.clock.fastForward(5000);
    await page.waitForLoadState('networkidle');
    await expect.poll(reads).toBe(2);
    await page.clock.runFor(50);
    await expect(lead).toBeFocused();
    await view(page).focus();
    titles.unshift('Fresh');
    await page.clock.fastForward(5000);
    await expect(leader(page)).toHaveAttribute('href', 'https://example.org/Fresh');
    await expect(leader(page)).toHaveAccessibleDescription('example.org via Hacker News');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}

test('focused stories hold position through refresh and hover', async ({ page }) => {
  const { titles } = await start(page);
  await expect(page.locator('.geode a').first()).toBeVisible();
  const lead = page.getByRole('link', { name: longTitle });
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
  await expect(leader(page)).toHaveAccessibleName('New');
});

for (const reduced of [false, true]) {
  test(reduced ? 'reduced motion is immediate' : 'a burst moves once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const { titles } = await start(page);
    await expect(page.locator('.geode a').first()).toBeVisible();
    await page.evaluate(() => {

      window.slides = [];
      const slide = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.matches('a')) window.slides.push(options.duration);

        return slide.call(this, frames, options);
      };
    });
    titles.unshift('First', 'Second');
    await page.clock.fastForward(5000);
    await expect(leader(page)).toHaveAccessibleName('First');
    const moves = await page.evaluate(() => window.slides);
    if (reduced) expect(moves).toEqual([]);
    else {
      expect(moves.length).toBeGreaterThan(0);
      expect(moves.length).toBeLessThanOrEqual(8);
    }
    titles.push('Below the fold');
    await page.clock.fastForward(5000);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.slides)).toEqual(moves);
  });
}

test('pause discards a pending read', async ({ page }) => {
  const { reads } = await start(page);
  let pending;
  await page.route('https://hn.algolia.com/**', route => { pending = route; }, { times: 1 });
  await page.clock.fastForward(5000);
  await expect.poll(() => !!pending).toBe(true);
  await page.getByRole('button', { name: 'Pause' }).click();
  await pending.fulfill({ json: { hits: [] } });
  await page.waitForLoadState('networkidle');
  await expect(leader(page)).toHaveAccessibleName(longTitle);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(reads).toBe(2);
});

test('paused Geode clears stories when their source is removed', async ({ page }) => {
  await start(page);
  await expect(page.locator('.geode a').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.geode a')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});

test('slow imports cannot override a newer pick or restore a removed feed', async ({ page }) => {
  await start(page);
  await expect(page.locator('main.geode a')).toHaveCount(10);
  let pending;
  await page.route('**/warp.js', route => { pending = route; });
  await view(page).selectOption('warp');
  await expect.poll(() => !!pending).toBe(true);
  await expect(page.locator('.geode a')).toHaveCount(10);
  await view(page).selectOption('kraken');
  await expect(page.locator('main.kraken a')).toHaveCount(10);
  await page.locator('#settings').click();
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await expect(page.locator('a[href]')).toHaveCount(0);
  await pending.continue();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main')).toContainClass('kraken');
  await expect(page.locator('a[href]')).toHaveCount(0);
});

test('pause settles a handoff and permits instant changes without reads', async ({ page }) => {
  const { reads } = await start(page);
  await expect(page.locator('.geode a')).toHaveCount(10);
  await view(page).selectOption('neon');
  await page.locator('main.neon').waitFor({ state: 'attached' });
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
  await page.locator('#pause').click();
  await expect(page.locator('[inert]')).toHaveCount(0);
  await view(page).selectOption('warp');
  await expect(page.locator('main.warp a')).toHaveCount(10);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.clock.fastForward(10000);
  expect(reads()).toBe(1);
});

test('a long headline stays readable at the top edge on focus', async ({ page }) => {
  const { feeds } = await dense(page);
  feeds[0][0].title = 'Long headline '.repeat(40).trim();
  await page.goto('/#pulse');
  const link = page.getByRole('link', { name: feeds[0][0].title });
  await link.focus();
  const title = page.locator('.reading-panel > div');
  await expect(title).toHaveText(feeds[0][0].title);
  expect((await title.boundingBox()).y).toBeGreaterThanOrEqual(60);
  expect(await title.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
});

test('paused Cutout keeps the remaining stories when the leader feed is removed', async ({ page }) => {
  await dense(page);
  await page.goto('/#cutout');
  await expect(page.locator('main.cutout a')).toHaveCount(80);
  await page.click('#pause');
  await page.click('#settings');
  await page.getByRole('button', { name: /Remove The Straits Times/ }).click();
  await expect(page.locator('main a')).toHaveCount(70);
  await expect(page.locator('main a[data-rank="1"]')).toHaveCount(1);
});

test('sidebar resize settles at the same anchor and preserves controls', async ({ page }) => {
  await dense(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1032, height: 650 });
  await page.goto('/#pulse');
  const link = page.locator('main.pulse a').nth(6);
  await link.evaluate(a => new Promise(resolve => {
    window.addEventListener('scroll', () => resolve(), { once: true });
    scrollBy(0, a.getBoundingClientRect().top - 60);
  }));
  for (const width of [1120, 1032, 1439, 1441, 1032]) {
    await page.setViewportSize({ width, height: 650 });
    const picker = await page.locator('#views').isVisible() ? '#views button' : '#view';
    for (const control of await page.locator(picker + ', #sort, #settings, #pause').all()) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    await expect.poll(async () => Math.abs((await link.boundingBox()).y - 60)).toBeLessThan(2);
  }
});

test('changing the limit stays inside the available width when a scrollbar returns', async ({ page }) => {
  await dense(page);
  await page.setViewportSize({ width: 1032, height: 872 });
  await page.goto('/#cutout');
  await expect(page.locator('main.cutout a')).toHaveCount(80);
  await page.click('#pause');
  await page.click('#settings');
  await page.getByRole('slider').press('ArrowLeft');
  await expect(page.locator('main a')).toHaveCount(72);
  // Simulate the non-overlay scrollbar in headless browsers.
  await page.addStyleTag({ content: 'html:not(:has(dialog[open])) body { padding-right: 17px; }' });
  await page.click('#close');
  await expect.poll(() => page.locator('main').evaluate(main => {
    const edge = main.getBoundingClientRect().right;
    return [...main.querySelectorAll('a')].every(a => a.getBoundingClientRect().right <= edge);
  })).toBe(true);
});

test('max per feed updates the paused scene and restores cached articles', async ({ page }) => {
  const { reads } = await dense(page);
  await page.goto('/#pulse');
  const links = page.locator('main.pulse a');
  await expect(links).toHaveCount(80);
  await page.click('#pause');
  await page.click('#settings');
  const slider = page.getByRole('slider', { name: 'Max per feed' });
  await slider.press('Home');
  await expect(links).toHaveCount(8);
  await expect(page.locator('output[for="max-per-feed"]')).toHaveText('1');
  await slider.press('End');
  await expect(links).toHaveCount(80);
  await expect(page.locator('main a.arrival')).toHaveCount(0);
  expect(reads()).toBe(8);
});
