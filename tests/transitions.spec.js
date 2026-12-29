import { test, expect, dense } from './fixtures.js';

const views = ['geode', 'cutout', 'pinboard', 'warp', 'blueprint', 'neon', 'pulse', 'kraken'];

async function start(page) {
  await page.clock.install();
  const data = await dense(page);
  await page.goto('/');
  await expect(page.locator('.geode a')).toHaveCount(80);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.locator('#view').focus();
  return data;
}

for (const reduced of [false, true]) {
  test('all directed switches preserve links and focus, reduced=' + reduced, { tag: '@phone' }, async ({ page, hasTouch }) => {
    test.setTimeout(120000);
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({ highlights: ['rail'] })));
    const { reads } = await start(page);
    if (hasTouch) await page.locator('main a').nth(22).evaluate(a => a.scrollIntoView());
    const pairs = views.flatMap(from => views.filter(to => from !== to).map(to => [from, to]));
    expect(pairs).toHaveLength(56);
    const picker = page.locator('#view');
    expect(await picker.locator('option').evaluateAll(options => options.map(o => o.value))).toEqual(views);
    const urls = () => page.locator('a[href]').evaluateAll(links => links.map(a => a.href).sort());
    const highlighted = () => page.locator('main a[data-highlighted]').evaluateAll(links => links.map(a => a.href).sort());
    const matches = await highlighted();
    expect(matches.length).toBeGreaterThan(0);
    const expected = await urls();
    expect(new Set(expected).size).toBe(80);
    // Web Animations run on the compositor clock even when page.clock is frozen.
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, timing) {
        const animation = animate.call(this, frames, timing);
        if (this.matches('main')) animation.pause();
        return animation;
      };
    });
    async function choose(id) {
      await picker.selectOption(id);
      const main = page.locator('main.' + id);
      await main.waitFor({ state: 'attached' });
      const durations = await main.evaluate(node => {
        const durations = node.getAnimations().map(a => a.effect.getTiming().duration);
        document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).forEach(a => a.finish());
        return durations;
      });
      expect(durations).toEqual(reduced ? [] : [450]);
      await expect(page.locator('[inert]')).toHaveCount(0);
      await expect(picker).toBeFocused();
      if (hasTouch) expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
      expect(await urls()).toEqual(expected);
      expect(await highlighted()).toEqual(matches);
    }
    for (const [from, to] of pairs) {
      if (await picker.inputValue() !== from) await choose(from);
      await choose(to);
    }
    expect(reads()).toBe(8);
  });
}

test('initial paint and reselecting the current view keep the original links', async ({ page }) => {
  await start(page);
  const first = await page.locator('main a').first().elementHandle();
  await page.selectOption('#view', 'geode');
  await page.waitForLoadState('networkidle');
  expect(await first.evaluate(a => a.isConnected)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('main').getAnimations().length)).toBe(0);
});

test('a failed import retains the current view and can be retried', async ({ page }) => {
  await start(page);
  await page.route('**/warp.js', route => route.abort(), { times: 1 });
  await page.selectOption('#view', 'warp');
  await expect(page.locator('#status')).toContainText('Warp');
  await expect(page.locator('#view')).toHaveValue('geode');
  await expect(page.locator('.geode a')).toHaveCount(80);
  await page.selectOption('#view', 'warp');
  await expect(page.locator('main.warp a')).toHaveCount(80);
  await expect(page.locator('#status')).toBeEmpty();
});

test('a burst waits until the transition settles', async ({ page }) => {
  const { feeds, reads } = await start(page);
  await page.selectOption('#view', 'warp');
  const first = page.locator('main.warp a[href$="World/0"]').first();
  await first.waitFor({ state: 'attached' });
  await page.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; }));
  await page.clock.runFor(225);
  const opacity = await page.locator('.departing').evaluate(node => Number(getComputedStyle(node).opacity));
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(.95);
  feeds[0][0].title = 'New';
  await page.clock.fastForward(5000);
  await expect.poll(reads).toBe(16);
  await page.waitForLoadState('networkidle');
  await page.clock.runFor(50);
  await expect(first).not.toHaveAccessibleName('New');
  await page.evaluate(() => document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).forEach(a => a.finish()));
  await expect(first).toHaveAccessibleName('New');
});

test('unsupported effects leave the destination usable', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    Element.prototype.animate = () => { throw new DOMException('Unsupported effect', 'NotSupportedError'); };
  });
  await page.selectOption('#view', 'warp');
  await expect(page.locator('main.warp a')).toHaveCount(80);
  expect(await page.locator('[inert]').count()).toBe(0);
  await page.selectOption('#view', 'geode');
  await expect(page.locator('main.geode a')).toHaveCount(80);
});

test('pausing during a burst preserves the visible stories through another pick', async ({ page }) => {
  const { feeds, reads } = await start(page);
  await page.selectOption('#view', 'warp');
  await page.locator('main.warp').waitFor({ state: 'attached' });
  await page.evaluate(() => document.getAnimations().forEach(a => a.pause()));
  feeds[0][0].title = 'Queued';
  await page.clock.fastForward(5000);
  await expect.poll(reads).toBe(16);
  await page.waitForLoadState('networkidle');
  await page.clock.runFor(50);
  await page.locator('#pause').click();
  await page.selectOption('#view', 'geode');
  await expect(page.locator('main.geode a')).toHaveCount(80);
  await expect(page.locator('main a[href$="World/0"]')).not.toHaveAccessibleName('Queued');
});

for (const [from, to, motif] of [['blueprint', 'neon', 'tube'], ['warp', 'kraken', 'plankton']]) {
  test(from + ' to ' + to + ' carries the artwork across', async ({ page }) => {
    await page.goto('/ranking.js');
    await page.setContent('<main><a href="/a"><span>A</span></a></main>');
    const result = await page.evaluate(async ([from, to]) => {
      window.anime = { animate: () => ({ cancel() {} }) };
      const { transition } = await import('./visualizations/index.js');
      const main = document.querySelector('main');
      main.className = from;
      const next = main.cloneNode(true);
      next.className = to;
      const handoff = transition(main, next);
      const effect = document.querySelector('.departing')?.dataset.motif;
      handoff.destroy();
      return effect;
    }, [from, to]);
    expect(result).toBe(motif);
  });
}
