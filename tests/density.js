import { test, expect, dense } from './fixtures.js';

export async function checkLayouts({ page, hasTouch }) {
  test.setTimeout(120000);
  const initial = page.viewportSize();
  const sizes = hasTouch ? [initial, { width: initial.height, height: initial.width }] :
    [{ width: 1920, height: 1080 }, { width: 1540, height: 1302 },
      { width: 1366, height: 768 }, { width: 1032, height: 872 }];
  await dense(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('headline-pulse',
    JSON.stringify({ highlights: ['e'], interval: 60000 })));
  await page.goto('/');
  await expect(page.locator('main.geode a')).toHaveCount(80);
  const expected = await page.locator('main a').evaluateAll(links => links.map(a => a.href).sort());
  expect(new Set(expected).size).toBe(80);
  const overrides = [
    { ...initial, limit: 1 },
    { ...(hasTouch ? sizes[1] : { width: 1510, height: 1250 }), limit: 7 },
  ];
  for (const { width, height, limit } of [...sizes, ...overrides]) {
    const size = { width, height };
    await page.setViewportSize(size);
    if (limit) {
      await page.click('#settings');
      await page.fill('#max-per-feed', String(limit));
      await page.setChecked('#photos', limit === 7);
      await page.click('#close');
      if (limit === 7) {
        await page.route('https://picsum.photos/**', route => route.fulfill({
          contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' },
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"/>',
        }));
      }
    }
    const combinations = new Set();
    for (const id of ['geode', 'cutout', 'pinboard', 'warp', 'blueprint', 'neon', 'pulse', 'kraken']) {
      if (await page.locator('#views').isVisible()) await page.click('#views button[value=' + id + ']');
      else await page.selectOption('#view', id);
      await expect(page.locator('main.' + id + ' a')).toHaveCount(8 * (limit ?? 10));
      if (!hasTouch && limit === 7 && ['pinboard', 'cutout'].includes(id)) {
        await expect(page.locator('main .print img').first()).toBeVisible();
      }
      const sorts = new Set();
      const variants = limit ? 1 : id === 'pulse' ? 2 : 3;
      for (let i = 0; i < variants; i++) {
        if (i) await page.locator('#sort').click();
        const { urls, problems, sort } = await page.evaluate(({ touch, maximum }) => {
          const main = document.querySelector('main');
          const links = [...main.querySelectorAll('a')];
          const problems = [];
          if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal scroll');
          const fit = !touch && (innerWidth === 1920 || innerWidth === 1540);
          if (fit && document.documentElement.scrollHeight > innerHeight) problems.push('vertical overflow');
          const counts = new Map();
          const edge = document.querySelector('nav').getBoundingClientRect().bottom;
          for (const link of links) {
            if (!link.hasAttribute('data-highlighted')) problems.push('lost highlight');
            if (getComputedStyle(link).boxShadow === 'none') problems.push('missing article emphasis');
            counts.set(link.dataset.feed, (counts.get(link.dataset.feed) ?? 0) + 1);
            const rect = link.getBoundingClientRect();
            const title = link.querySelector('.title');
            const source = link.querySelector('.publisher');
            const problem = reason => problems.push([link.href, reason]);
            if (rect.width < 43.99 || rect.height < 43.99) problem('small target');
            if (rect.left < -0.5 || rect.right > innerWidth + 0.5 ||
                rect.top + scrollY < edge - 0.5 || (fit && rect.bottom + scrollY > innerHeight + 0.5)) problem('bounds');
            if (parseFloat(getComputedStyle(title).fontSize) < 14 || parseFloat(getComputedStyle(source).fontSize) < 12 ||
                !source.textContent || source.clientHeight < 12 || title.clientHeight < 14) problem('type');
            const line = source.getBoundingClientRect();
            if (line.bottom > rect.bottom + 1 || line.top < rect.top - 1) problem('source outside link');
            if (touch) {
              const text = document.createRange();
              text.selectNodeContents(title);
              const ink = text.getBoundingClientRect();
              if (ink.top < rect.top - 1 || ink.bottom > rect.bottom + 1 ||
                  title.scrollWidth > title.clientWidth + 1 || getComputedStyle(title).overflow !== 'visible') problem('clipped');
            }
          }
          if (counts.size !== 8 || [...counts.values()].some(n => n !== maximum)) problems.push('feed count');
          return { urls: links.map(a => a.href).sort(), problems, sort: main.dataset.sort };
        }, { touch: hasTouch, maximum: limit ?? 10 });
        sorts.add(sort);
        combinations.add(id + sort);
        expect(urls).toEqual(expected.filter(url => !limit || Number(url.split('/').at(-1)) < limit));
        expect.soft(problems.slice(0, 3), id + ' ' + sort + ' ' + size.width).toEqual([]);
      }
      expect(sorts.size).toBe(variants);
    }
    expect(combinations.size).toBe(limit ? 8 : 23);
  }
}
