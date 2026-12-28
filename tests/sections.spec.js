import { test, expect, dense } from './fixtures.js';

test.use({ viewport: { width: 1920, height: 1080 } });

test.beforeEach(async ({ page }) => {
  await dense(page);
  await page.goto('/');
  await expect(page.locator('.pulse a')).toHaveCount(80);
});

for (const view of ['tapestry', 'constellation', 'broadsheet']) {
  test(view + ' fits the same 80 stories in keyboard order without overlap', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const urls = () => page.locator('main a').evaluateAll(links => links.map(a => a.href));
    const expected = await urls();
    await page.selectOption('#view', view);
    await expect(page.locator('.' + view + ' a')).toHaveCount(80);
    expect(await urls()).toEqual(expected);
    expect(await page.locator('main section').evaluateAll(sections => sections.every(section => {
      const boxes = [...section.querySelectorAll('a')].map(a => a.getBoundingClientRect());
      return boxes.length === 10 && boxes.every((b, i) =>
        b.top >= 60 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth &&
        boxes.slice(i + 1).every(c => b.right <= c.left || b.left >= c.right || b.bottom <= c.top || b.top >= c.bottom));
    }))).toBe(true);
  });
}

async function sample(page, view) {
  await page.evaluate(async view => {
    const { mount } = await import('/visualizations/' + view + '.js');
    const root = document.createElement('main');
    root.style.width = '470px';
    document.body.append(root);
    const layout = mount(root);
    const stories = Array.from({ length: 10 }, (_, i) => ({
      url: 'https://example.com/' + i, title: 'A long headline about a development in the world of science and technology',
      publisher: 'News', score: 0,
    }));
    function update(items) {
      layout.update([{ url: 'a', stories: items }, { url: 'b', stories: [] }]);
    }
    update(stories);
    window.sample = { root, layout, stories, update, list: root.querySelector('.stories') };
  }, view);
}

test('Tapestry bounds extreme shares, splits zeros and fills the odd band', async ({ page }) => {
  await sample(page, 'tapestry');
  const result = await page.evaluate(() => {
    const { list, stories, update, layout } = sample;
    const sizes = () => [...list.querySelectorAll('a')].map(a => [a.offsetWidth, a.offsetHeight]);
    const equal = sizes();
    stories[0] = { ...stories[0], score: 100 };
    update(stories.slice(0, 9));
    const motions = list.getAnimations({ subtree: true });
    motions.forEach(animation => animation.finish());
    const weighted = sizes();
    stories[1] = { ...stories[1], score: .001 };
    update(stories.slice(0, 9));
    const replay = list.getAnimations({ subtree: true }).length;
    layout.destroy();
    return { equal, weighted, count: motions.length, replay };
  });
  expect(result.equal).toEqual(Array(10).fill([235, 96]));
  expect(result.weighted.slice(0, 3)).toEqual([[259, 128], [211, 128], [235, 88]]);
  expect(result.weighted.at(-1)).toEqual([470, 88]);
  expect(result.count).toBeGreaterThan(0);
  expect(result.replay).toBe(0);
});

test('Tapestry keeps long phone headlines inside their links when paused mid-update', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await sample(page, 'tapestry');
  expect(await page.evaluate(() => {
    const { root, list, stories, update, layout } = sample;
    root.style.width = '100%';
    update(stories.map((story, i) => ({ ...story, title: story.title.repeat(4), score: i === 0 ? 100 : 0 })));
    layout.pause();
    return [...list.querySelectorAll('a')].every(link => link.scrollHeight <= link.clientHeight);
  })).toBe(true);
});

test('Constellation holds the lead pair at the hub and lights only the new connector', async ({ page }) => {
  await sample(page, 'constellation');
  const result = await page.evaluate(() => {
    const { root, list, stories, update, layout } = sample;
    update([{ ...stories[0], url: 'https://example.com/new' }, ...stories.slice(1)]);
    const motion = root.getAnimations({ subtree: true });
    const tops = [...list.querySelectorAll('a')].map(a => a.offsetTop);
    const inert = [...list.querySelectorAll('svg')].every(svg =>
      svg.ariaHidden === 'true' && getComputedStyle(svg).pointerEvents === 'none');
    const targets = motion.map(a => a.effect.target.tagName);
    layout.destroy();
    return { tops, inert, targets, cleared: motion.every(a => a.playState === 'idle') };
  });
  expect(result.tops).toEqual([192, 192, 288, 288, 96, 96, 384, 384, 0, 0]);
  expect(result.inert && result.cleared).toBe(true);
  expect(result.targets.sort()).toEqual(['circle', 'path']);
});

test('Broadsheet crossfades the lead swap once and fits two-line briefs between rules', async ({ page }) => {
  await sample(page, 'broadsheet');
  const result = await page.evaluate(() => {
    const { root, list, stories, update } = sample;
    update([stories[1], stories[0], ...stories.slice(2)]);
    const links = list.querySelectorAll('a');
    const motion = root.getAnimations({ subtree: true });
    return {
      heights: [...links].map(link => link.offsetHeight), title: links[1].firstChild.offsetHeight,
      lead: links[0].href, local: motion.every(a => list.contains(a.effect.target)),
      fades: motion.filter(a => a.effect.getKeyframes().some(frame => frame.opacity === '1')).length,
    };
  });
  expect(result.heights).toEqual([84, ...Array(9).fill(44)]);
  expect(result.title).toBe(30);
  expect(result.lead).toBe('https://example.com/1');
  expect(result.local).toBe(true);
  expect(result.fades).toBe(2);
});

test('Constellation keeps a two-story feed aligned with the hub', async ({ page }) => {
  await sample(page, 'constellation');
  const { centers, hub } = await page.evaluate(() => {
    const { list, stories, update } = sample;
    update(stories.slice(0, 2));
    const dot = getComputedStyle(list, '::after');
    return {
      centers: [...list.querySelectorAll('a')].map(a => a.offsetTop + a.offsetHeight / 2),
      hub: parseFloat(dot.top) + parseFloat(dot.height) / 2,
    };
  });
  expect(centers).toEqual([hub, hub]);
});
