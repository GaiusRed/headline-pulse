import { test, expect, dense } from './fixtures.js';

test('all 23 layouts preserve usable titles and sources in both viewport shapes', async ({ page, hasTouch }) => {
  test.setTimeout(120000);
  const initial = page.viewportSize();
  const sizes = hasTouch ? [initial, { width: initial.height, height: initial.width }] :
    [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }];
  await dense(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('https://picsum.photos/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('main.geode a')).toHaveCount(80);
  const expected = await page.locator('main a').evaluateAll(links => links.map(a => a.href).sort());
  expect(new Set(expected).size).toBe(80);
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const id of ['geode', 'cutout', 'pinboard', 'warp', 'blueprint', 'neon', 'pulse', 'kraken']) {
      if (size.width >= 1440) await page.click('#views button[value=' + id + ']');
      else await page.selectOption('#view', id);
      await expect(page.locator('main.' + id + ' a')).toHaveCount(80);
      const sorts = new Set();
      for (let i = 0; i < (id === 'pulse' ? 2 : 3); i++) {
        if (i) await page.locator('#sort').click();
        const { urls, problems, sort } = await page.evaluate(touch => {
          const main = document.querySelector('main');
          const links = [...main.querySelectorAll('a')];
          const problems = [];
          if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal scroll');
          const edge = document.querySelector('nav').getBoundingClientRect().bottom;
          for (const link of links) {
            const rect = link.getBoundingClientRect();
            const title = link.querySelector('.title');
            const source = link.querySelector('.publisher');
            const problem = reason => problems.push([link.href, reason]);
            if (rect.width < 43.99 || rect.height < 43.99) problem('small target');
            if (rect.left < -0.5 || rect.right > innerWidth + 0.5 ||
                rect.top + scrollY < edge - 0.5 || (innerWidth === 1920 && rect.bottom + scrollY > innerHeight + 0.5)) problem('bounds');
            if (parseFloat(getComputedStyle(title).fontSize) < 14 || parseFloat(getComputedStyle(source).fontSize) < 12 ||
                !source.textContent || source.clientHeight < 12 || title.clientHeight < 14) problem('type');
            if (touch && (title.scrollHeight > title.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1)) problem('clipped');
          }
          return { urls: links.map(a => a.href).sort(), problems, sort: main.dataset.sort };
        }, hasTouch);
        sorts.add(sort);
        expect(urls).toEqual(expected);
        expect.soft(problems.slice(0, 3), id + ' ' + sort + ' ' + size.width).toEqual([]);
      }
      expect(sorts.size).toBe(id === 'pulse' ? 2 : 3);
    }
  }
});
