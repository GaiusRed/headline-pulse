import { test, expect } from './fixtures.js';

const algolia = 'https://hn.algolia.com/api/v1/search?tags=front_page';
const us = 'https://rss.nytimes.com/services/xml/rss/nyt/US.xml';
const sports = 'https://www.espn.com/espn/rss/news';
const health = 'https://rss.nytimes.com/services/xml/rss/nyt/Health.xml';
const rappler = 'https://www.rappler.com/philippines/feed/';
const gaming = 'https://igamingbusiness.com/region/asia/philippines/feed/';

function rss(title, link, feed = '') {
  return { body: `<rss><channel><title>${feed}</title><item><title>${title}</title><link>${link}</link></item></channel></rss>` };
}

async function start(page) {
  const requests = [];
  const feeds = new Map([
    [algolia, { json: { hits: [{ title: 'Tech', url: 'https://example.org/tech' }] } }],
    [us, rss('Nation', 'https://example.org/us')],
    [health, rss('Health', 'https://example.org/health')],
    [sports, rss('Sports', 'https://example.org/sports')],
    [rappler, rss('Manila', 'https://www.rappler.com/manila', 'Rappler Philippines')],
    [gaming, rss('Casino', 'https://igamingbusiness.com/casino', 'iGaming Business Philippines')],
  ]);
  await page.clock.install();
  await page.route(/^https:\/\/(?!cdn\.jsdelivr\.net\/)/, route => {
    const url = route.request().url();
    requests.push(url);
    return route.fulfill(feeds.get(url) ?? { body: '<rss><channel/></rss>' });
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  return requests;
}

async function settings(page, count) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText(`${count} active`)).toBeVisible();
}

async function add(page, url) {
  await page.getByLabel('Feed URL').fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
}

async function openArticle(page, name, url) {
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name }).click();
  const article = await popup;
  await expect(article).toHaveURL(url);
  await article.close();
}

test('remove and add Hacker News', { tag: '@phone' }, async ({ page, context }) => {
  await context.route(/^https:/, route => route.fulfill({ body: 'Article' }));
  const requests = await start(page);
  await settings(page, 8);
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await expect(page.getByText('7 active')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Tech');
  requests.length = 0;
  await page.clock.fastForward(5000);
  await page.reload({ waitUntil: 'networkidle' });
  expect(requests).not.toContain(algolia);
  await settings(page, 7);
  await page.getByLabel('Feed URL').fill('news.ycombinator.com');
  await expect(page.locator('#add')).toContainText('Hacker News · Front page (API)');
  await page.getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByText('8 active')).toBeVisible();
  await add(page, 'https://news.ycombinator.com/rss');
  await expect(page.getByText(/already active/i)).toBeVisible();
  await expect(page.locator('#sources').getByText('Technology', { exact: true })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await openArticle(page, 'Tech', 'https://example.org/tech');
  requests.length = 0;
  await page.clock.fastForward(5000);
  await expect.poll(() => requests.length).toBe(8);
  expect(requests.filter(url => url === algolia)).toHaveLength(1);
  requests.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  expect(requests).toContain(algolia);
  await settings(page, 8);
  await add(page, 'https://news.ycombinator.com.example/feed');
  await add(page, 'https://example.org/?q=news.ycombinator.com');
  await expect.poll(() => requests.length).toBe(10);
  expect(requests).toContain('https://news.ycombinator.com.example/feed');
  expect(requests).toContain('https://example.org/?q=news.ycombinator.com');
  expect(requests.filter(url => url === algolia)).toHaveLength(1);
});

test('replace Nation and Sports directly and keep Health', { tag: '@phone' }, async ({ page, context }) => {
  await context.route(/^https:/, route => route.fulfill({ body: 'Article' }));
  const requests = await start(page);
  const retained = requests.filter(url => url !== us && url !== sports);
  await settings(page, 8);
  await page.getByRole('button', { name: /Remove The New York Times U.S./ }).click();
  await page.getByRole('button', { name: 'Remove ESPN' }).click();
  await expect(page.getByText('6 active')).toBeVisible();
  await expect(page.getByRole('button', { name: /Remove The New York Times Health/ })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/Nation|Sports/);
  requests.length = 0;
  await add(page, rappler);
  await expect(page.getByText('7 active')).toBeVisible();
  await expect(page.locator('#sources').getByText('Rappler Philippines')).toBeVisible();
  await add(page, gaming);
  await expect(page.getByText('8 active')).toBeVisible();
  await expect(page.locator('#sources').getByText('iGaming Business Philippines')).toBeVisible();
  expect(requests).toEqual([rappler, gaming]);
  await page.keyboard.press('Escape');
  await openArticle(page, 'Manila', 'https://www.rappler.com/manila');
  await openArticle(page, 'Casino', 'https://igamingbusiness.com/casino');
  requests.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  expect(requests.sort()).toEqual([...retained, rappler, gaming].sort());
  await settings(page, 8);
});

test('restore a removed source during a read and preserve shared articles', async ({ page }) => {
  await start(page);
  let pending;
  await page.route(us, route => { pending = route; });
  await page.route(health, route => route.fulfill(rss('Shared', 'https://example.org/us')));
  await page.clock.fastForward(5000);
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.route(us, route => route.fulfill(rss('Restored', 'https://example.org/restored')));
  await settings(page, 8);
  await page.getByRole('button', { name: /Remove The New York Times U.S./ }).click();
  await expect(page.locator('main')).toContainText('Shared');
  await page.getByRole('button', { name: /Restore The New York Times U.S./ }).click();
  await expect(page.locator('main')).toContainText('Restored');
  await pending.fulfill(rss('Late', 'https://example.org/late'));
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main')).not.toContainText('Late');
});

test('preserve empty selection and refresh interval across reload', async ({ page }) => {
  const requests = await start(page);
  await settings(page, 8);
  await page.getByLabel('Refresh interval').selectOption({ label: '30 seconds' });
  const remove = page.getByRole('button', { name: /^Remove/ });
  for (let i = 0; i < 8; i++) await remove.first().click();
  requests.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('status')).toContainText(/no sources/i);
  await settings(page, 0);
  await expect(page.getByLabel('Refresh interval').locator(':checked')).toHaveText('30 seconds');
  await add(page, 'http://example.org/feed');
  await expect(page.locator('#add')).toContainText('HTTPS');
  expect(requests).toHaveLength(0);
  await add(page, rappler);
  await expect(page.locator('#sources').getByText('Rappler Philippines')).toBeVisible();
  await page.clock.fastForward(15000);
  expect(requests).toEqual([rappler]);
  await page.clock.fastForward(15000);
  await expect.poll(() => requests.length).toBe(2);
});

test('highlight and feed limit settings survive reload', async ({ page }) => {
  await start(page);
  await settings(page, 8);
  const input = page.getByLabel('Highlights');
  const slider = page.getByRole('slider', { name: 'Max per feed' });
  await expect(slider).toHaveValue('10');
  for (const value of ['   ', ' Casino ', 'casino']) {
    await input.fill(value);
    await input.press('Enter');
  }
  await input.fill('<b>AI</b>');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const remove = page.getByRole('button', { name: 'Remove <b>AI</b> highlight' });
  await expect(remove).toContainText('<b>AI</b>');
  await remove.click();
  await expect(input).toBeFocused();
  await slider.press('Home');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse')));
  expect(saved).toMatchObject({ highlights: ['Casino'], maxPerFeed: 1 });
  await page.reload();
  await settings(page, 8);
  await expect(slider).toHaveValue('1');
  await page.getByRole('button', { name: 'Remove Casino highlight' }).click();
  await expect(input).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse')).highlights)).toEqual([]);
});

test('corrupt feed limit preserves valid highlights and sources', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('headline-pulse',
    JSON.stringify({ sources: [], maxPerFeed: 11, density: 'dense', highlights: [7, ' AI ', 'ai'] })));
  await start(page);
  await settings(page, 0);
  await expect(page.getByLabel('Max per feed')).toHaveValue('10');
  await expect(page.getByRole('button', { name: 'Remove AI highlight', exact: true })).toHaveCount(1);
});

test('corrupt preferences and denied writes leave settings usable', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('headline-pulse', '{broken');
    Storage.prototype.setItem = () => { throw new Error('Denied'); };
  });
  await start(page);
  await settings(page, 8);
  await page.getByLabel('Max per feed').press('ArrowLeft');
  await expect(page.getByLabel('Max per feed')).toHaveValue('9');
  await page.getByLabel('Highlights').fill('Tech');
  await page.getByLabel('Highlights').press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Tech highlight' })).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText(/this tab/i);
  await page.getByRole('button', { name: 'Remove ESPN' }).click();
  await expect(page.getByText('7 active')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText(/this tab/i);
});

test('legacy Spotlight preferences retain sources, proxy choices and interval', async ({ page }) => {
  const saved = { sources: [rappler, sports], view: 'spotlight', interval: 30000,
    template: 'https://proxy.example/?url={url}', proxied: [sports] };
  await page.addInitScript(value => localStorage.setItem('headline-pulse', JSON.stringify(value)), saved);
  const scripts = [];
  page.on('request', request => scripts.push(request.url()));
  const requests = await start(page);
  await expect(page.locator('#view')).toHaveValue('pulse');
  await expect(page.locator('#view option[value=spotlight]')).toHaveCount(0);
  expect(scripts.some(url => url.endsWith('/spotlight.js'))).toBe(false);
  expect(requests.sort()).toEqual([rappler, saved.template.replace('{url}', encodeURIComponent(sports))].sort());
  await settings(page, 2);
  await expect(page.locator('#interval')).toHaveValue('30000');
  await page.locator('#interval').selectOption('15000');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse'))))
    .toMatchObject({ ...saved, view: 'pulse', interval: 15000 });
});

test('shuffle accepts whole seconds independently of polling and retains the last valid value', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('headline-pulse',
    JSON.stringify({ sources: [], shuffleSeconds: '10' })));
  await start(page);
  await settings(page, 0);
  const input = page.getByLabel('Randomize view every', { exact: true });
  await expect(input).toHaveValue('0');
  await expect(page.getByText('seconds', { exact: true })).toBeVisible();
  await expect(page.getByText('0 keeps the current view.', { exact: true })).toBeVisible();
  await input.fill('10');
  await input.press('Tab');
  await input.fill('');
  await input.pressSequentially('1.5');
  await input.press('Tab');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse')).shuffleSeconds)).toBe(10);
  for (const invalid of ['', '1.5', '-1', 'abc']) {
    await input.fill(invalid);
    await expect(page.getByText(/whole number/)).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse'))))
      .toMatchObject({ interval: 5000, shuffleSeconds: 10 });
  }
  await page.keyboard.press('Escape');
  await settings(page, 0);
  await expect(input).toHaveValue('10');
  await input.fill('0');
  await input.press('Tab');
  await expect(page.getByText(/whole number/)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse')).shuffleSeconds)).toBe(0);
});

test('saved Pulse survives and invalid fields recover independently', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const saved = { sources: [], view: 'pulse', sort: 'random', pulseSort: 'categorized',
    motion: 'wrong', fps: '60', photos: false };
  await page.addInitScript(value => localStorage.setItem('headline-pulse', JSON.stringify(value)), saved);
  await start(page);
  await expect(page.locator('#view')).toHaveValue('pulse');
  expect(await page.locator('#view').evaluate(el => el.clientWidth -
    parseFloat(getComputedStyle(el).paddingRight) - parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(32);
  await expect(page.locator('#sort')).toHaveText('Weights');
  await settings(page, 0);
  await expect(page.getByRole('combobox', { name: 'Motion' })).toHaveValue('normal');
  await expect(page.locator('#fps')).toHaveValue('30');
  await expect(page.locator('#photos')).not.toBeChecked();
  await page.selectOption('#motion', 'subtle');
  await page.selectOption('#fps', '15');
  await page.check('#photos');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse'))))
    .toMatchObject({ ...saved, pulseSort: 'weights', motion: 'subtle', fps: 15, photos: true });
});

test('fragment wins on load and Pulse sort stays separate through view changes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('headline-pulse',
    JSON.stringify({ sources: [], view: 'pulse' })));
  await page.goto('/#kraken');
  await expect(page.locator('#view')).toHaveValue('kraken');
  await expect(page.locator('#sort')).toHaveText('Categorized');
  await page.click('#sort');
  await page.keyboard.press('7');
  await expect(page.locator('#view')).toHaveValue('kraken');
  await page.locator('#sort').blur();
  await page.keyboard.press('7');
  await expect(page).toHaveURL(/#pulse$/);
  await page.click('#sort');
  await expect(page.locator('#sort')).toHaveText('Random');
  await page.locator('#sort').blur();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#kraken$/);
  await expect(page.locator('#sort')).toHaveText('Weights');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('headline-pulse'))))
    .toMatchObject({ view: 'kraken', sort: 'weights', pulseSort: 'random' });
});

test('rejected import keeps the current view and permits retry from desktop controls', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route('**/kraken.js', route => route.abort(), { times: 1 });
  await start(page);
  const button = page.getByRole('button', { name: 'Kraken', exact: true });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.locator('#status')).toContainText('unavailable');
  await expect(page.locator('#view')).toHaveValue('geode');
  await expect(page).toHaveURL(/\/$/);
  await button.click();
  await expect(page).toHaveURL(/#kraken$/);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});
