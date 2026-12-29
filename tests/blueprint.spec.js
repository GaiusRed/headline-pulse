import { test, expect, denseModel, mountView } from './fixtures.js';

test('larger weights get larger rooms in every sort', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await mountView(page, 'blueprint', { ...denseModel(), motion: 'still' });
  for (const sort of ['categorized', 'weights', 'random']) {
    await page.evaluate(sort => {
      const stories = [...model.stories];
      if (sort === 'weights') stories.sort((a, b) => a.rank - b.rank);
      if (sort === 'random') stories.sort((a, b) => (a.rank * 4 % 83) - (b.rank * 4 % 83));
      instance.update({ ...model, stories, sort });
    }, sort);
    const rooms = await page.locator('main a').evaluateAll(links => {
      const floors = document.querySelectorAll('main svg rect.floor');
      return links.map((link, i) => {
        const room = floors[i].getBoundingClientRect();
        const box = link.getBoundingClientRect();
        return { area: room.width * room.height, ink: getComputedStyle(link).color,
          fits: box.width >= 44 && box.height >= 44 && room.bottom <= 1080 &&
            box.left >= room.left && box.top >= room.top && box.right <= room.right && box.bottom <= room.bottom,
          power: Number(link.dataset.power) };
      }).sort((a, b) => b.power - a.power);
    });
    expect(rooms).toHaveLength(80);
    expect(rooms.every(r => r.fits && r.ink === rooms[0].ink)).toBe(true);
    expect(rooms.every((r, i) => !i || rooms[i - 1].area > r.area)).toBe(true);
    expect(rooms[0].area / rooms.at(-1).area).toBeCloseTo(2.34 / .58, 3);
  }
});

test('every door connects to the main passage without crossing text and walls stay put', async ({ page }) => {
  await mountView(page, 'blueprint');
  const plan = page.locator('main svg');
  const before = await plan.innerHTML();
  await page.evaluate(() => instance.update({ ...model, stories: structuredClone(model.stories) }));
  expect(await plan.innerHTML()).toBe(before);
  const routes = await plan.evaluate(svg => {
    const boxes = [...document.querySelectorAll('main a')].map(a => a.getBoundingClientRect());
    const floors = svg.querySelectorAll('rect.floor');
    const offset = svg.getBoundingClientRect().top;
    const spine = svg.querySelector('.spine');
    return [...svg.querySelectorAll('polyline')].map((route, i) => {
      const points = [...route.points];
      const end = points.at(-1);
      const room = floors[i].getBoundingClientRect();
      return spine.isPointInStroke(points[0]) && end.x > room.left && end.x < room.right &&
        end.y + offset > room.top && end.y + offset < room.bottom &&
        points.slice(1).every((p, j) => boxes.every(b =>
          Math.max(points[j].x, p.x) < b.left || Math.min(points[j].x, p.x) > b.right ||
          Math.max(points[j].y, p.y) + offset < b.top || Math.min(points[j].y, p.y) + offset > b.bottom));
    });
  });
  expect(routes).toHaveLength(80);
  expect(routes.every(Boolean)).toBe(true);
});

test('sparse rooms grow for full titles and sources @phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = denseModel();
  data.stories = [data.stories[0], data.stories.at(-1)];
  data.stories[1].title = '世界news'.repeat(60);
  data.stories[1].publisher = 'News'.repeat(20);
  await mountView(page, 'blueprint', data);
  const links = page.locator('main a');
  await expect(links).toHaveCount(2);
  expect(await links.evaluateAll(nodes => nodes.every(a =>
    a.scrollHeight <= a.clientHeight && a.getBoundingClientRect().right <= 320 &&
    [...a.children].every(span => span.scrollHeight <= span.clientHeight + 1 && span.scrollWidth <= span.clientWidth + 1)))).toBe(true);
});

test('new walls get a temporary drafting trace while occupants keep moving', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  const data = denseModel();
  data.stories.length = 8;
  data.arrivals = [data.stories[0].url];
  await mountView(page, 'blueprint', data);
  const frame = () => page.locator('main canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 160) lit++;
    return { lit, snapshot: canvas.toDataURL() };
  });
  await page.clock.fastForward(1000);
  const trace = await frame();
  await page.clock.fastForward(2000);
  const after = await frame();
  expect(trace.lit).toBeGreaterThan(after.lit * 2);
  expect(after.lit).toBeGreaterThan(0);
  await page.clock.fastForward(1000);
  expect((await frame()).snapshot === after.snapshot).toBe(false);
});

test('revision clouds preserve floor area', async ({ page }) => {
  await page.setViewportSize({ width: 1540, height: 1302 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const data = denseModel();
  data.stories[0].title += ' UNIQUE';
  await mountView(page, 'blueprint', data);
  const plan = () => page.evaluate(() => {
    const ctx = document.querySelector('canvas').getContext('2d');
    const rooms = [...document.querySelectorAll('.floor')].map(floor => DOMRect.fromRect(floor.getBBox()).toJSON());
    const clouds = rooms.filter(({ x, y, width, height }) => {
      const pixels = ctx.getImageData(x, y, width, height).data;
      let orange = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 220 && pixels[i + 1] > 90 && pixels[i + 2] < 120 && pixels[i + 3] > 100) orange++;
      }
      return orange > width + height;
    });
    return { rooms, count: clouds.length };
  });
  const before = await plan();
  expect(before.count).toBe(0);
  await page.evaluate(() => { instance.pause(); instance.highlight(['unique']); });
  expect((await plan()).count).toBe(1);
  await page.evaluate(() => instance.highlight(['e', 'a', 'i', 'o', 'u']));
  const after = await plan();
  expect(after.rooms).toEqual(before.rooms);
  expect(after.count).toBe(80);
  await page.evaluate(() => instance.highlight([]));
  expect((await plan()).count).toBe(0);
});

test('all five plans fit both monitors with a stable building for each lead', async ({ page }) => {
  await mountView(page, 'blueprint', { ...denseModel(), motion: 'still' });
  for (const [width, height] of [[1540, 1302], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const buildings = await page.evaluate(() => {
      const result = [];
      for (let i = 0; i < 5; i++) {
        const stories = structuredClone(model.stories);
        stories[0].url += i;
        instance.update({ ...model, stories });
        result.push(document.querySelector('svg').textContent.match(/OFFICE|HOSPITAL|HOTEL|LAB|MUSEUM/)?.[0]);
        if (document.documentElement.scrollHeight > innerHeight) return [];
      }
      return result;
    });
    expect(new Set(buildings).size).toBe(5);
  }
});

test('occupants meet, queue at a lift and climb the stairs clear of links', async ({ page }) => {
  await page.setViewportSize({ width: 1540, height: 1302 });
  await page.clock.install({ time: new Date('2026-12-28T12:00Z') });
  await page.clock.pauseAt(new Date('2026-12-28T12:01Z'));
  await page.addInitScript(() => { Math.random = () => 0; });
  await mountView(page, 'blueprint');
  for (const event of ['meeting', 'lift', 'stairs']) {
    await page.evaluate(event => { Math.random = () => event === 'meeting' ? 0 : .99; }, event);
    await page.clock.fastForward(101000);
    await page.clock.fastForward(2500);
    const visible = await page.evaluate(event => {
      const ctx = document.querySelector('canvas').getContext('2d');
      const spine = document.querySelector('.spine').getBBox().x;
      const floor = document.querySelector('.floor').getBBox();
      const aisle = document.querySelector('polyline').points[1].y;
      const service = [...document.querySelectorAll('svg g')].filter(g =>
        Math.abs(g.transform.baseVal[0].matrix.e - spine - 16) < .1);
      const lit = (x, y) => ctx.getImageData(x, y, 1, 1).data[3] > 200;
      const offset = ctx.canvas.getBoundingClientRect().top;
      for (const link of document.querySelectorAll('main a')) {
        const box = link.getBoundingClientRect();
        const pixels = ctx.getImageData(box.left, box.top - offset, box.width, box.height).data;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 200) return false;
      }
      const meeting = floor.x + (spine - 13 - floor.x) * .76;
      if (event === 'meeting') return lit(meeting - 5, aisle) && lit(meeting + 5, aisle);
      if (event === 'lift') return [10, 2, -6].every(dx => lit(spine + dx, service[1].transform.baseVal[0].matrix.f + 12));
      return lit(spine + 28, service[0].transform.baseVal[0].matrix.f + 25);
    }, event);
    expect(visible, event).toBe(true);
  }
});
