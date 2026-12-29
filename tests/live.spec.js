import { test, expect } from '@playwright/test';
import { defaults } from '../site/feeds.js';
import { cdn } from './fixtures.js';

const hackerNews = defaults.find(source => source.api);
const replacements = [
  { url: 'https://www.rappler.com/philippines/feed/' },
  { url: 'https://igamingbusiness.com/region/asia/philippines/feed/' },
];

async function open(page) {
  const requests = [];
  page.on('request', request => requests.push(request));
  await page.goto(process.env.PAGES_URL);
  await settings(page, 8);
  return requests;
}

async function settings(page, count) {
  await page.locator('#settings').click();
  await expect(page.locator('#count')).toHaveText(count + ' active');
  await expect(page.locator('#proxy')).toHaveValue('');
}

async function add(page, url) {
  await page.locator('#url').fill(url);
  await page.getByRole('button', { name: 'Add feed' }).click();
}

async function checkFeeds(page, requests, sources) {
  const fetches = requests.filter(request => request.resourceType() === 'fetch');
  const expected = sources.map(source => source.api ?? source.url);
  expect(new Set(fetches.map(request => request.url()))).toEqual(new Set(expected));
  const usableSources = new Map();
  await Promise.all(sources.map(async source => {
    const url = source.api ?? source.url;
    const request = fetches.find(request => request.url() === url);
    const response = await request.response();
    if (!response) throw new Error(url + ' ' + request.failure().errorText);
    expect(response.ok(), url + ' HTTP ' + response.status()).toBe(true);
    const links = await page.evaluate(async ([source, text]) => {
      const { parseFeed } = await import('./feeds.js');
      return parseFeed(source, text).stories.map(story => story.url);
    }, [source, await response.text()]);
    expect(links[0], url).toMatch(/^https?:\/\//);
    usableSources.set(url, links);
  }));
  await expect(page.locator('#sources .error:not(:empty)')).toHaveCount(0);
  return usableSources;
}

test('direct defaults refresh and shuffle through all eight views without losing stories', async ({ page }) => {
  await page.addInitScript(() => {
    const timers = new Set();
    window.timerCount = () => timers.size;
    for (const type of ['Timeout', 'Interval']) {
      const schedule = window['set' + type];
      const clear = window['clear' + type];
      window['set' + type] = (callback, delay, ...args) => {
        const id = schedule(() => {
          if (type === 'Timeout') timers.delete(id);
          callback(...args);
        }, delay);
        timers.add(id);
        return id;
      };
      window['clear' + type] = id => {
        timers.delete(id);
        clear(id);
      };
    }
  });
  const requests = await open(page);
  const usableSources = await checkFeeds(page, requests, defaults);
  expect(usableSources.size).toBe(8);
  await expect(page.locator('.geode a').first()).toBeVisible();
  const scripts = () => requests.filter(r => r.resourceType() === 'script').map(r => r.url());
  expect(scripts().some(url => url.endsWith('/spotlight.js'))).toBe(false);
  const views = ['geode', 'cutout', 'pinboard', 'warp', 'blueprint', 'neon', 'pulse', 'kraken'];
  const modules = () => views.filter(id => scripts().some(url => url.endsWith('/' + id + '.js')));
  expect(modules()).toEqual(['geode']);
  expect(await page.evaluate(() => typeof window.anime?.animate)).toBe('function');

  for (const [i, source] of defaults.entries()) {
    const articles = page.locator('main.geode a[data-feed="' + i + '"]:visible:has(.publisher:visible)');
    const links = new Set(usableSources.get(source.api ?? source.url));
    if (links.size < 10) console.log(source.label, links.size, 'unique articles');
    await expect(articles).toHaveCount(Math.min(10, links.size));
    for (const url of await articles.evaluateAll(nodes => nodes.map(a => a.href))) expect(links.has(url), url).toBe(true);
  }
  expect(scripts().filter(url => !url.startsWith(page.url()))).toEqual([cdn]);
  await expect.poll(() => requests.filter(r => r.resourceType() === 'fetch').length).toBeGreaterThan(8);
  await page.selectOption('#interval', '60000');
  // Wait until the refresh has cleared its request timeouts.
  const activeTimers = () => page.evaluate(() => window.timerCount());
  await expect.poll(activeTimers).toBe(2);
  await page.fill('#highlight', 'e');
  await page.press('#highlight', 'Enter');
  const highlighted = () => page.locator('main a[data-highlighted] mark').evaluateAll(
    marks => [...new Set(marks.map(mark => mark.closest('a').href))].sort());
  const matches = await highlighted();
  expect(matches.length).toBeGreaterThan(0);
  await page.fill('#shuffle', '3');
  await page.locator('#close').click();
  await page.mouse.move(1, 1);

  const articles = () => page.locator('main a:visible:has(.publisher:visible)').evaluateAll(
    links => links.map(link => link.href).sort());
  const expected = await articles();
  const seen = ['geode'];
  while (seen.length < views.length) {
    await expect(page.locator('#view')).not.toHaveValue(seen.at(-1));
    const id = await page.inputValue('#view');
    await expect(page.locator('main')).toContainClass(id);
    await expect(page.locator('.departing')).toHaveCount(0);
    seen.push(id);
    expect(modules().sort()).toEqual([...seen].sort());
    expect(await articles()).toEqual(expected);
    expect(await highlighted()).toEqual(matches);
    // Polling, ranking and the next shuffle turn.
    await expect.poll(activeTimers).toBe(3);
  }
  expect(seen.sort()).toEqual(views.sort());
  expect(requests.filter(r => r.isNavigationRequest())).toHaveLength(1);
});

test('restore Hacker News', async ({ page }) => {
  const requests = await open(page);
  await page.getByRole('button', { name: /Remove Hacker News/ }).click();
  await expect(page.locator('#count')).toHaveText('7 active');
  requests.length = 0;
  await page.reload();
  await settings(page, 7);
  expect(requests.some(request => request.url() === hackerNews.api)).toBe(false);
  await add(page, 'news.ycombinator.com');
  await add(page, 'https://news.ycombinator.com/rss');
  await expect(page.locator('#count')).toHaveText('8 active');
  await expect(page.locator('#preview')).toContainText('already active');
  await checkFeeds(page, requests, defaults);
  requests.length = 0;
  await page.reload();
  await settings(page, 8);
  await checkFeeds(page, requests, defaults);
});

test('replace Nation and Sports directly', async ({ page }) => {
  const requests = await open(page);
  const retained = defaults.filter(item => !['Nation', 'Sports'].includes(item.category));
  await page.getByRole('button', { name: /Remove The New York Times U.S./ }).click();
  await page.getByRole('button', { name: 'Remove ESPN' }).click();
  await expect(page.locator('#count')).toHaveText('6 active');
  const remaining = requests.filter(r => retained.some(s => (s.api ?? s.url) === r.url()));
  requests.length = 0;
  for (const feed of replacements) await add(page, feed.url);
  await expect(page.locator('#count')).toHaveText('8 active');
  await checkFeeds(page, [...remaining, ...requests], [...retained, ...replacements]);
  requests.length = 0;
  await page.reload();
  await settings(page, 8);
  await checkFeeds(page, requests, [...retained, ...replacements]);
  // Isolate each replacement so older articles also appear in the visible stack.
  for (const source of retained) await page.getByRole('button', { name: 'Remove ' + source.label }).click();
  const pending = new Map(replacements.map(({ url }) => [new URL(url).origin, url]));
  const lead = page.locator('main a').first();
  while (pending.size) {
    await expect(lead).toHaveAttribute('target', '_blank');
    const origin = new URL(await lead.getAttribute('href')).origin;
    const url = pending.get(origin);
    expect(url, origin).toBeDefined();
    pending.delete(origin);
    await page.locator('li').filter({ hasText: url }).getByRole('button', { name: /Remove/ }).click();
  }
});
