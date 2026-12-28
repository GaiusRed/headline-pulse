import { test, expect, denseModel, mountView } from './fixtures.js';

test('one global newswire flows down four columns at 1080p', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const data = denseModel();
  data.sort = 'weights';
  data.stories.sort((a, b) => a.rank - b.rank);
  await mountView(page, 'pulse', data);
  await expect(page.locator('main section')).toHaveCount(0);
  const links = page.locator('main a');
  const boxes = () => links.evaluateAll(nodes => nodes.map(a => a.getBoundingClientRect().toJSON()));
  const initial = await boxes();
  expect(initial).toHaveLength(80);
  expect(await page.locator('.title').evaluateAll(nodes => nodes.filter(n => n.scrollHeight > n.clientHeight + 1).length)).toBe(0);
  expect(new Set(initial.map(r => r.left)).size).toBe(4);
  expect(initial[19].left).toBe(initial[0].left);
  expect(initial[20].top).toBe(initial[0].top);
  expect(initial.every(r => r.bottom <= 1080 && r.height >= 44)).toBe(true);
  await page.evaluate(() => instance.update(model));
  expect(await boxes()).toEqual(initial);
});

test('random order shows global ranks and only settled rank changes', async ({ page }) => {
  const data = denseModel();
  data.stories.length = 3;
  data.sort = 'random';
  await mountView(page, 'pulse', data);
  const changes = page.locator('.change');
  await expect(changes).toHaveCount(0);
  await expect(page.locator('.rank')).toHaveText(['01', '09', '17']);
  await page.evaluate(() => {
    const stories = model.stories.map((s, i) => ({ ...s, rank: [9, 1, 17][i] }));
    instance.update({ ...model, stories });
  });
  await expect(changes).toHaveText(['↓8', '↑8']);
  await page.evaluate(() => instance.update({ ...model, sort: 'weights', stories: model.stories.slice().reverse() }));
  await expect(changes).toHaveCount(0);
  await page.evaluate(async () => {
    instance.destroy();
    const { mount } = await import('/visualizations/pulse.js');
    window.instance = mount(document.querySelector('main'));
    instance.update(model);
  });
  await expect(changes).toHaveCount(0);
});

test('the hour graph distinguishes gaps from quiet minutes without moving stories', async ({ page }) => {
  await mountView(page, 'pulse');
  const graph = page.getByRole('img');
  await expect(graph).toHaveAccessibleName(/0 observed minutes/);
  await page.evaluate(() => instance.update({ ...model, activity: {
    ...model.activity, bins: [...Array(56).fill(null), 2, null, 0, 5],
  } }));
  await expect(graph).toHaveAccessibleName(/7 arrivals.*3 observed minutes/);
  const bars = await graph.locator('rect').evaluateAll(nodes => nodes.map(r => r.getBoundingClientRect().toJSON()));
  expect(bars).toHaveLength(3);
  expect(bars[1].x - bars[0].x).toBe(2 * (bars[2].x - bars[1].x));
  expect(bars[1].height).toBeGreaterThan(0);
  expect(bars[1].height).toBeLessThan(bars[0].height);
});

test('sparse stories wrap titles and publishers in one column @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = denseModel();
  data.stories.length = 3;
  data.stories[1].title = 'Longword'.repeat(44);
  data.stories[1].publisher = 'Publisher'.repeat(20);
  await mountView(page, 'pulse', data);
  const links = page.locator('main a');
  await expect(links).toHaveCount(3);
  expect(await links.evaluateAll(nodes => nodes.every(a => a.offsetLeft === nodes[0].offsetLeft &&
    a.scrollHeight <= a.clientHeight && a.scrollWidth <= a.clientWidth && a.getBoundingClientRect().right <= 320))).toBe(true);
});

test('a held link delays the burst, rail ripple and departure fade', async ({ page }) => {
  const data = denseModel();
  data.stories.length = 5;
  const arrivals = data.stories.splice(2);
  await mountView(page, 'pulse', data);
  await page.locator('main a').first().hover();
  await page.evaluate(arrivals => {
    const stories = [...model.stories.slice(1), ...arrivals];
    instance.update({ ...model, stories, arrivals: new Set(arrivals.map(s => s.url)) });
  }, arrivals);
  await expect(page.locator('.arrival')).toHaveCount(0);
  await page.mouse.move(0, 0);
  await expect(page.locator('.arrival')).toHaveCount(3);
  await expect(page.locator('.arrival').first()).toHaveCSS('animation-name', 'pulse-highlight');
  const frame = () => page.locator('main canvas').evaluate(c => c.toDataURL());
  const first = await frame();
  await expect.poll(async () => (await frame()) !== first).toBe(true);
  await expect(page.locator('.echo')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('a.arrival').first()).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => instance.destroy());
  await expect(page.locator('main > *')).toHaveCount(0);
});

test('Still discards departures without replaying them when motion resumes', async ({ page }) => {
  const data = denseModel();
  data.stories.length = 3;
  await mountView(page, 'pulse', data);
  const counts = await page.evaluate(() => {
    const stories = model.stories.slice(1);
    instance.update({ ...model, stories });
    const count = () => document.querySelectorAll('.echo').length;
    const fading = count();
    instance.update({ ...model, stories, motion: 'still' });
    const stopped = count();
    const remaining = stories.slice(1);
    instance.update({ ...model, stories: remaining, motion: 'still' });
    instance.update({ ...model, stories: remaining });
    return [fading, stopped, count()];
  });
  expect(counts).toEqual([1, 0, 0]);
});
