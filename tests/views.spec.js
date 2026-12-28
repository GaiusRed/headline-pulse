import { test, expect, cdn, dense } from './fixtures.js';

test('Pulse fits ten attributed articles per section in the desktop viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await dense(page);
  await page.goto('/');
  await expect(page.locator('.pulse a')).toHaveCount(80);
  const sections = page.locator('main section');
  expect(await sections.evaluateAll(nodes => nodes.map(node => node.querySelectorAll('a').length))).toEqual(Array(8).fill(10));
  await expect(page.locator('main .publisher')).toHaveCount(80);
  expect(await page.locator('main a').evaluateAll(links => links.every(a => {
    const rect = a.getBoundingClientRect();
    return rect.top >= 60 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
      a.ariaDescription === a.querySelector('.publisher').textContent && !!a.ariaDescription;
  }))).toBe(true);
  await expect(sections.nth(3).locator('a').first()).toHaveAccessibleDescription('example.org via Hacker News');
  const last = page.locator('main a').last();
  await last.focus();
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(last).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1366);
});

test('empty, short and additional sections remain in configured order', async ({ page, context }) => {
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
  const sections = page.locator('.pulse section');
  await expect(sections).toHaveCount(9);
  await expect(sections.first().locator('a')).toHaveCount(0);
  await expect(sections.nth(1).locator('a')).toHaveCount(2);
  const link = sections.last().getByRole('link', { name: '<script>', exact: true });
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
  await expect(page.getByRole('link').first()).toHaveAccessibleName(longTitle);
  return { titles, reads: () => reads };
}

for (const failure of ['blocked', 'corrupt', 'module']) {
  test(failure + ' failure preserves links', { tag: '@phone' }, async ({ page }) => {
    await page.route(failure === 'module' ? '**/pulse.js' : cdn, route => failure === 'corrupt'
      ? route.fulfill({ body: 'window.anime = {}', contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } })
      : route.abort());
    const { titles, reads } = await start(page);
    await page.waitForLoadState('networkidle');
    const lead = page.getByRole('link').first();
    await lead.focus();
    await page.clock.fastForward(5000);
    await page.waitForLoadState('networkidle');
    await expect.poll(reads).toBe(2);
    await page.clock.runFor(50);
    await expect(lead).toBeFocused();
    await view(page).focus();
    titles.unshift('Fresh');
    await page.clock.fastForward(5000);
    await expect(page.getByRole('link').first()).toHaveAttribute('href', 'https://example.org/Fresh');
    await expect(page.getByRole('link').first()).toHaveAccessibleDescription('example.org via Hacker News');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}

test('focused stories hold position through refresh and hover', async ({ page }) => {
  const { titles } = await start(page);
  await expect(page.locator('.pulse a').first()).toBeVisible();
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
  await expect(page.getByRole('link').first()).toHaveAccessibleName('New');
});

for (const reduced of [false, true]) {
  test(reduced ? 'reduced motion is immediate' : 'a burst moves once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const { titles } = await start(page);
    await expect(page.locator('.pulse a').first()).toBeVisible();
    await page.evaluate(() => {
      window.moves = [];
      window.slides = [];
      const slide = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.matches('a')) window.slides.push(options.duration);
        if (this.matches('i')) window.moves.push(options.duration);
        return slide.call(this, frames, options);
      };
    });
    titles.unshift('First', 'Second');
    await page.clock.fastForward(5000);
    await expect(page.getByRole('link').first()).toHaveAccessibleName('First');
    expect(await page.evaluate(() => window.slides)).toEqual(reduced ? [] : Array(10).fill(400));
    titles.push('Below the fold');
    await page.clock.fastForward(5000);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.moves)).toEqual(reduced ? [] : [300]);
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
  await expect(page.locator('.pulse a').first()).toHaveAccessibleName(longTitle);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(reads).toBe(2);
});

test('paused Pulse clears stories when their source is removed', async ({ page }) => {
  await start(page);
  await expect(page.locator('.pulse a').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pulse a')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});

test('slow imports cannot override a newer pick or restore a removed feed', async ({ page }) => {
  await start(page);
  let pending;
  await page.route('**/river.js', route => { pending = route; });
  await view(page).selectOption('river');
  await expect.poll(() => !!pending).toBe(true);
  await expect(page.locator('.pulse a')).toHaveCount(10);
  await view(page).selectOption('tapestry');
  await expect(page.locator('main.tapestry a')).toHaveCount(10);
  await page.locator('#settings').click();
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await expect(page.locator('a[href]')).toHaveCount(0);
  await pending.continue();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main')).toHaveClass('tapestry');
  await expect(page.locator('a[href]')).toHaveCount(0);
});

test('pause settles a handoff and permits instant changes without reads', async ({ page }) => {
  const { reads } = await start(page);
  await expect(page.locator('.pulse a')).toHaveCount(10);
  await view(page).selectOption('exchange');
  await page.locator('main.exchange').waitFor({ state: 'attached' });
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
  await page.locator('#pause').click();
  await expect(page.locator('[inert]')).toHaveCount(0);
  await view(page).selectOption('river');
  await expect(page.locator('main.river a')).toHaveCount(10);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.clock.fastForward(10000);
  expect(reads()).toBe(1);
});
