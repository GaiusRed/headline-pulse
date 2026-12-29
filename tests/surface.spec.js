import { test, expect, denseModel, mountView } from './fixtures.js';

test('reading holds a reorder and the latest update reuses safe links', async ({ page }) => {
  const data = denseModel();
  data.stories[0].title = '<img src=x>';
  await mountView(page, 'surface', data);
  const links = page.locator('main a');
  await expect(links).toHaveCount(80);
  await expect(page.locator('main a > .publisher')).toHaveCount(80);
  await expect(page.locator('main img, main [tabindex]')).toHaveCount(0);
  await expect(links.first()).toHaveAccessibleName('<img src=x>');
  await expect(links.nth(30)).toHaveAccessibleDescription('example.org via Hacker News');
  await expect(links.nth(30).locator('.publisher')).toHaveText('example.org');
  await links.first().focus();
  await page.evaluate(() => {
    window.held = document.activeElement;
    instance.update({ ...model, stories: [] });
    model.stories[0].publisher = 'New name';
    instance.update({ ...model, stories: model.stories.toReversed() });
  });
  await expect(links.first()).toBeFocused();
  await page.evaluate(() => held.blur());
  await expect(links.last()).toHaveAccessibleDescription('New name');
  expect(await links.last().evaluate(a => a === held && !a.classList.contains('arrival'))).toBe(true);
  await page.evaluate(() => instance.update({ ...model, stories: [] }));
  await expect(links).toHaveCount(0);
});

test('long words and source lines fit after resize @phone', async ({ page }) => {
  const data = denseModel();
  data.stories[0].title = 'abc世界'.repeat(40);
  data.stories[0].publisher = 'News'.repeat(25);
  await mountView(page, 'surface', data);
  await page.setViewportSize({ width: 320, height: 568 });
  const first = page.locator('main a').first();
  await expect(first).toHaveCSS('width', '320px');
  expect(await first.evaluate(a => [...a.children].every(el =>
    el.clientHeight >= el.scrollHeight && el.clientWidth >= el.scrollWidth))).toBe(true);
  await page.evaluate(() => instance.destroy());
  await expect(page.locator('main > *')).toHaveCount(0);
});

test('activity and repeat reads leave the scene mounted', async ({ page }) => {
  await mountView(page, 'surface');
  await expect(page.locator('main')).toHaveAttribute('data-sort', 'categorized');
  expect(await page.evaluate(() => {
    const observer = new MutationObserver(() => {});
    observer.observe(document.querySelector('main'), { childList: true });
    instance.update({ ...model, stories: structuredClone(model.stories), activity: { ...model.activity, minute: 3 } });
    return observer.takeRecords().length;
  })).toBe(0);
});

test('retained links move once when new arrivals change the ranking', async ({ page }) => {
  await mountView(page, 'surface');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const moves = await page.evaluate(() => {
    const stories = model.stories.slice(1);
    const first = document.querySelectorAll('main a')[1];
    instance.update({ ...model, stories });
    instance.update({ ...model, stories });
    return first.getAnimations().map(animation => animation.effect.getTiming().duration);
  });
  expect(moves).toEqual([400]);
});

test('held links use the latest terms when a title changes at the same URL', async ({ page }) => {
  const data = denseModel();
  const story = data.stories[30];
  story.title = '<img> before';
  data.arrivals = [story.url];
  data.highlights = ['before'];
  await mountView(page, 'surface', data);
  const link = page.locator('main a').nth(30);
  expect(await link.locator('mark').allTextContents()).toEqual(['before']);
  await link.focus();
  await page.evaluate(() => {
    window.held = document.activeElement;
    const stories = structuredClone(model.stories);
    stories[30].title = 'After';
    instance.update({ ...model, arrivals: new Set(), stories });
    instance.highlight(['<img>', 'after']);
  });
  await expect(link).toBeFocused();
  await expect(link).toContainClass('arrival');
  await expect(link.locator('mark')).toHaveText('<img>');
  await expect(link.locator('img')).toHaveCount(0);
  await expect(link.locator('.publisher')).toHaveText('example.org');
  await expect(link).toHaveAccessibleDescription(/example.org via Hacker News.*highlight/i);
  await page.evaluate(() => held.blur());
  await expect(link.locator('mark')).toHaveText('After');
  await expect(link).toHaveAccessibleName('After');
  await page.evaluate(() => instance.highlight([]));
  await expect(page.locator('main mark, main [data-highlighted]')).toHaveCount(0);
  await expect(link).toHaveAccessibleDescription('example.org via Hacker News');
  expect(await link.evaluate(a => a === held)).toBe(true);
});

test('usable layout height excludes the toolbar and bottom safe area', async ({ page }) => {
  await mountView(page, 'surface');
  const dimensions = await page.evaluate(async () => {
    instance.destroy();
    const { mountSurface } = await import('/visualizations/surface.js');
    document.body.style.padding = '0 11px 20px';
    const sizes = [];
    const surface = mountSurface(document.querySelector('main'), ({ density }, width, height) => {
      sizes.push([density, width, height]);
      return { boxes: [], height };
    });
    for (const density of ['auto', 'comfortable', 'dense']) surface.update({ ...model, stories: [], density });
    surface.destroy();
    return sizes;
  });
  const { width, height } = page.viewportSize();
  expect(dimensions).toEqual(['auto', 'comfortable', 'dense'].map(mode => [mode, width - 22, height - 80]));
});
