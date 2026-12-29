import { test, expect, dense, denseModel, mountView } from './fixtures.js';

const fullTitle = 'Unbroken'.repeat(220) + ' Casino';

test('a clipped match is readable at every edge', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  data.highlights = ['casino'];
  for (const story of data.stories) story.title = fullTitle;
  await mountView(page, 'pulse', data);
  const panel = page.locator('.reading-panel');
  const links = page.locator('main a');
  const rects = () => links.evaluateAll(all => all.map(a => a.getBoundingClientRect().toJSON()));
  const beforeRects = await rects();
  for (const index of [0, 19, 60, 79]) {
    const link = links.nth(index);
    await link.focus();
    await expect(panel).toContainText(fullTitle);
    await expect(panel.locator('mark')).toHaveText('Casino');
    await expect(panel).toContainText(data.stories[index].publisher);
    expect(await panel.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
        r.top >= document.querySelector('nav').getBoundingClientRect().bottom &&
        el.scrollWidth <= el.clientWidth;
    })).toBe(true);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await link.blur();
    await link.hover();
    await expect(panel).toBeVisible();
    await page.mouse.move(1, 1);
    await expect(panel).toBeHidden();
  }
  const afterRects = await rects();
  expect(afterRects).toEqual(beforeRects);
});

for (const view of ['cutout', 'pinboard']) {
  test(view + ' panel holds updates across pointer transfer and releases on exit', async ({ page }) => {
    const data = denseModel();
    data.photos = false;
    for (const story of data.stories) story.title = story.rank + ' — ' + fullTitle;
    await mountView(page, view, data);
    const links = page.locator('main a');
    const index = view === 'cutout' ? 0 : await links.evaluateAll(all => all.findIndex(a => {
      const r = a.getBoundingClientRect();
      return r.top > 60 && r.bottom < innerHeight && r.height > a.offsetHeight + 5;
    }));
    expect(index).toBeGreaterThanOrEqual(0);
    const link = links.nth(index);
    const panel = page.locator('.reading-panel');
    await link.hover();
    const expected = await link.getAttribute('aria-label');
    await expect(panel).toContainText(expected);
    const box = await panel.boundingBox();
    if (view === 'pinboard') {
      const note = await link.boundingBox();
      await page.mouse.move(note.x + note.width / 2, note.y + (box.y < note.y ? 2 : note.height - 2));
      await expect(panel).toBeVisible();
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 60 });
    await expect(panel).toContainText(expected);
    await page.evaluate(() => instance.update({ ...model, stories: [] }));
    await expect(link).toBeVisible();
    await page.mouse.move(1, 1);
    await expect(panel).toBeHidden();
    await expect(link).toHaveCount(0);
  });
}

test('only clipped lines open a panel and highlighted terms stay current', async ({ page }) => {
  const data = denseModel();
  data.stories[0].title = 'Casino';
  data.stories[0].publisher = 'Publisher'.repeat(30);
  data.stories[1].title = 'Short';
  await mountView(page, 'pulse', data);
  const links = page.locator('main a');
  const panel = page.locator('.reading-panel');
  await links.nth(1).focus();
  await expect(panel).toBeHidden();
  await links.first().focus();
  await expect(panel).toContainText(data.stories[0].publisher);
  await page.evaluate(() => instance.highlight(['casino']));
  await expect(panel.locator('mark')).toHaveText('Casino');
  await page.setViewportSize({ width: 910, height: 670 });
  await expect(panel).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => instance.destroy());
  await expect(panel).toHaveCount(0);
});

test('a panel scrolls from the keyboard and Escape keeps it dismissed over the scene', async ({ page }) => {
  const data = denseModel();
  for (const story of data.stories) story.title = fullTitle;
  await mountView(page, 'pulse', data);
  const link = page.locator('main a').first();
  const panel = page.locator('.reading-panel');
  await link.focus();
  await page.keyboard.press('PageDown');
  expect(await panel.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(link).toBeFocused();
  await link.hover();
  await page.keyboard.press('Tab');
  await expect(page.locator('main a').nth(1)).toBeFocused();
  expect(await panel.evaluate(el => el.scrollTop)).toBe(0);
  await panel.hover();
  await page.keyboard.press('Escape');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(panel).toBeHidden();
});

test('a panel holds shuffle until the pointer leaves and closes on a manual switch', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({ shuffleSeconds: 10 })));
  const { feeds } = await dense(page);
  feeds[0][0].title = fullTitle;
  await page.goto('/#pulse');
  const link = page.getByRole('link', { name: fullTitle });
  const picker = page.locator('#view');
  const panel = page.locator('.reading-panel');
  await link.hover();
  await panel.hover();
  await page.clock.fastForward(15000);
  await expect(picker).toHaveValue('pulse');
  await page.mouse.move(1, 1);
  await page.clock.fastForward(10000);
  await expect(picker).not.toHaveValue('pulse');
  await picker.selectOption('pulse');
  await expect(page.locator('main.pulse')).toBeVisible();
  await link.hover();
  await expect(panel).toBeVisible();
  await picker.selectOption('geode');
  await expect(page.locator('main.geode')).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test('scrolling a clipped link under a stationary pointer opens its panel', async ({ page }) => {
  const data = denseModel();
  for (const story of data.stories) story.title = fullTitle;
  await mountView(page, 'pulse', data);
  const link = page.locator('main a').first();
  const box = await link.boundingBox();
  await page.mouse.move(box.x + 30, box.y - 10);
  await page.mouse.wheel(0, 24);
  await expect(link).toHaveCSS('cursor', 'pointer');
  await expect(page.locator('.reading-panel')).toContainText(fullTitle);
});
