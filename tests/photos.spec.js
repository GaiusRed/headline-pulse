import { test, expect, dense } from './fixtures.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const image = { body: png, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } };
const publisher = 'https://photos.test/cover';

test.beforeEach(async ({ page }) => {
  await page.goto('/feeds.js');
  await page.setContent('<div style="width:100px;height:100px"></div>');
});

async function show(page, imageUrl = publisher) {
  await page.evaluate(async imageUrl => {
    const { loadPhoto } = await import('./photos.js');
    window.controller = new AbortController();
    loadPhoto(document.querySelector('div'), { url: 'https://secret.test/article', imageUrl }, controller.signal);
  }, imageUrl);
}

test('a hidden page waits for visibility before requesting a print', async ({ page }) => {
  const requests = [];
  await page.route(publisher, route => {
    requests.push(route.request().url());
    return route.fulfill(image);
  });
  await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }));
  await show(page);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(requests).toEqual([]);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('img')).toHaveJSProperty('naturalWidth', 1);
  expect(requests).toEqual([publisher]);
});

test('a print revealed by a view fade loads after the transition', async ({ page }) => {
  await page.route(publisher, route => route.fulfill(image));
  await page.evaluate(() => {
    const main = document.createElement('main');
    document.body.append(main);
    main.append(document.querySelector('div'));
    window.fade = main.animate({ opacity: [0, 1] }, { duration: 450, fill: 'both' });
    fade.pause();
  });
  await show(page);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.locator('img')).toHaveCount(0);
  await page.evaluate(() => fade.finish());
  await expect(page.locator('img')).toHaveJSProperty('naturalWidth', 1);
});

test('late image cannot return after opt-out', async ({ page }) => {
  const pending = new Promise(resolve => page.route(publisher, route => resolve(route)));
  await show(page);
  const route = await pending;
  await page.evaluate(() => controller.abort());
  await route.fulfill(image);
  await expect(page.locator('div')).toBeHidden();
  await expect(page.locator('img')).toHaveCount(0);
});

test('only visible prints request publisher images without credentials or referrers', async ({ page, context }) => {
  await context.addCookies([{ url: publisher, name: 'private', value: 'private', sameSite: 'None', secure: true }]);
  const requests = [];
  await page.route(/^https:/, async route => {
    requests.push(await route.request().allHeaders());
    await route.fulfill(image);
  });
  const slot = page.locator('div');
  await slot.evaluate(el => el.style.top = '200vh');
  await slot.evaluate(el => el.style.position = 'absolute');
  await show(page);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(requests).toHaveLength(0);
  await slot.scrollIntoViewIfNeeded();
  await expect(slot.locator('img')).toHaveJSProperty('naturalWidth', 1);
  expect(requests).toHaveLength(1);
  expect(requests[0].referer).toBeUndefined();
  expect(requests[0].cookie).toBeUndefined();
  await expect(slot).toHaveText('');
});

test('invalid images use a stable independent Picsum print and release space if blocked', async ({ page }) => {
  const requests = [];
  await page.route(/^https:/, route => {
    const url = route.request().url();
    requests.push(url);
    if (url === publisher) return route.fulfill({ ...image, contentType: 'text/html' });
    return requests.length === 2 ? route.fulfill(image) : route.abort();
  });
  await show(page);
  const slot = page.locator('div');
  await expect(slot).toHaveText('Picsum');
  await page.evaluate(() => controller.abort());
  await slot.evaluate(el => el.hidden = false);
  await show(page, null);
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[1]).toMatch(/^https:\/\/picsum\.photos\/seed\/[a-f0-9-]+\/\d+\/\d+$/);
  expect(requests).toEqual([publisher, requests[1], requests[1]]);
  await expect(slot).toBeHidden();
  await expect(slot).toBeEmpty();
});

test('hidden, disabled and detached slots make no requests', async ({ page }) => {
  const requests = [];
  await page.route(/^https:/, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.evaluate(async () => {
    const { loadPhoto } = await import('./photos.js');
    const slot = document.querySelector('div');
    const story = { imageUrl: 'https://photos.test/cover' };
    loadPhoto(slot, story, AbortSignal.abort());
    loadPhoto(document.createElement('div'), story, new AbortController().signal);
    slot.hidden = true;
    loadPhoto(slot, story, new AbortController().signal);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(page.locator('div')).toBeHidden();
  expect(requests).toEqual([]);
});

test('term edits preserve links, selection and photos during a delayed view import', async ({ page }) => {
  await dense(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await expect(page.locator('main.geode a')).toHaveCount(80);
  await page.locator('#pause').click();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  const photos = [];
  await page.route('https://picsum.photos/**', route => { photos.push(route); });
  await page.click('#views button[value=cutout]');
  const links = page.locator('main.cutout a');
  await expect(links).toHaveCount(80);
  const count = await page.locator('main .print').count();
  expect(count).toBeGreaterThan(0);
  await expect.poll(() => photos.length).toBe(count);
  let pending;
  await page.route('**/warp.js', route => { pending = route; });
  await page.click('#views button[value=warp]');
  await expect.poll(() => !!pending).toBe(true);
  await page.click('#settings');
  const snapshot = async () => ({
    urls: await links.evaluateAll(as => as.map(a => a.href)),
    boxes: await links.evaluateAll(as => as.map(a => [a.getBoundingClientRect().toJSON(), a.dataset.rank,
      a.dataset.power, a.classList.contains('arrival')])),
    requests: [...requests],
  });
  const before = await snapshot();
  await page.fill('#highlight', 'e');
  await page.press('#highlight', 'Enter');
  expect(await page.locator('main a[data-highlighted]').count()).toBe(80);
  await Promise.all(photos.map(route => route.fulfill(image)));
  await expect(page.locator('main .print img')).toHaveCount(count);
  const after = await snapshot();
  expect(after.urls).toEqual(before.urls);
  expect(after.boxes).toEqual(before.boxes);
  expect(after.requests).toEqual(before.requests);
  await pending.continue();
  await expect(page.locator('main.warp a[data-highlighted]')).toHaveCount(80);
});
