import { test, expect } from './fixtures.js';

function item(title, date = '') {
  return `<item><title>${title}</title><link>https://example.org/${title}</link><pubDate>${date}</pubDate></item>`;
}

function rss(items, ttl = 0) {
  return { body: `<rss><channel><ttl>${ttl}</ttl>${items}</channel></rss>` };
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.route(/^https:\/\/(?!cdn\.jsdelivr\.net\/)/, route => route.fulfill(
    route.request().url().includes('hn.algolia.com') ? { json: { hits: [] } } : rss('')
  ));
});

test('one in-flight read per source', async ({ page }) => {
  const requestsForSlowFeed = [];
  await page.route('**/US.xml', route => { requestsForSlowFeed.push(route); });
  let count = 0;
  await page.route('**/Health.xml', route => route.fulfill(rss(item('Story' + ++count))));
  await page.goto('/');
  await expect(page.getByText('Story1')).toBeVisible();
  for (const number of [2, 3]) {
    await page.clock.fastForward(5000);
    await expect(page.getByText('Story' + number)).toBeVisible();
  }
  expect(requestsForSlowFeed).toHaveLength(1);
  await page.clock.fastForward(5000);
  await expect(page.getByRole('status')).toContainText('U.S.');
});

test('shared article survives a source update', async ({ page }) => {
  let first = true;
  await page.route('**/US.xml', route => {
    const items = first ? item('Shared') + item('Old', '2024-01-01') : item('Lead', '2026-01-01');
    first = false;
    return route.fulfill(rss(items));
  });
  await page.route('**/Health.xml', route => route.fulfill(rss(
    item('Shared') + item('First', '2025-01-01') + item('Second', '2025-01-01')
  )));
  await page.goto('/');
  const links = page.getByRole('link');
  await expect(links.locator('.title')).toHaveText(['Shared', 'Old', 'First', 'Second']);
  await page.clock.fastForward(5000);
  await expect(links.locator('.title')).toHaveText(['Lead', 'Shared', 'First', 'Second']);
  await expect(page.getByRole('link', { name: 'Shared' })).toHaveCount(1);
  await expect(links.first()).toHaveAttribute('target', '_blank');
});

test('recover without losing headlines', { tag: '@phone' }, async ({ page }) => {
  let reads = 0;
  await page.route('https://hn.algolia.com/**', route => {
    reads++;
    if (reads === 2) return route.abort('internetdisconnected');
    const title = reads === 1 ? 'Old' : 'New';
    return route.fulfill({ json: { hits: [{ title, url: 'https://example.org/article' }] } });
  });
  await page.goto('/');
  await expect(page.getByRole('link')).toHaveAccessibleName('Old');
  await page.clock.fastForward(5000);
  await expect(page.getByRole('status')).toContainText('Hacker News');
  await expect(page.getByRole('link')).toHaveAccessibleName('Old');
  await page.clock.fastForward(5000);
  await page.waitForLoadState('networkidle');
  expect(reads).toBe(2);
  await page.clock.fastForward(5000);
  await expect(page.getByRole('link')).toHaveAccessibleName('New');
  await expect(page.getByRole('status')).not.toContainText('Hacker News');
});

test('publisher delays take precedence and unchanged links keep focus', async ({ page }) => {
  const reads = { ttl: 0, cache: 0, retry: 0 };
  await page.route('**/US.xml', route => {
    reads.ttl++;
    return route.fulfill(rss(item('Still'), 1));
  });
  await page.route('**/Health.xml', route => {
    reads.cache++;
    return route.fulfill({ ...rss(''), headers: { 'cache-control': 'public, max-age=30' } });
  });
  await page.route('https://hn.algolia.com/**', route => {
    reads.retry++;
    return route.fulfill({ status: 429, headers: { 'retry-after': '45', 'access-control-expose-headers': 'Retry-After' } });
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  const link = page.getByRole('link');
  await link.focus();
  for (let tick = 1; tick <= 4; tick++) {
    await page.clock.fastForward(15000);
    await page.waitForLoadState('networkidle');
    await expect.poll(() => reads).toEqual({ ttl: tick < 4 ? 1 : 2, cache: 1 + Math.floor(tick / 2), retry: tick < 3 ? 1 : 2 });
    await expect(link).toBeFocused();
  }
});

test('local scores change ranking without reading a cached feed', async ({ page }) => {
  let reads = 0;
  await page.clock.setFixedTime(new Date('2026-12-28T12:00Z'));
  await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({
    sources: ['https://example.org/feed'],
  })));
  await page.route('https://example.org/feed', route => {
    reads++;
    return route.fulfill(rss(item('Older', '2026-12-28T10:00Z') + item('Newer', '2026-12-28T12:00Z'), 600));
  });
  await page.goto('/');
  const lead = page.locator('.pulse a').first();
  await expect(lead).toHaveAccessibleName('Newer');
  await page.locator('#pause').click();
  await page.clock.setFixedTime(new Date('2026-12-28T18:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(lead).toHaveAccessibleName('Newer');
  await page.clock.setFixedTime(new Date('2026-12-28T12:00Z'));
  await page.locator('#pause').click();
  await page.clock.setFixedTime(new Date('2026-12-28T18:00Z'));
  await page.clock.fastForward(60000);
  await expect(lead).toHaveAccessibleName('Older');
  expect(reads).toBe(1);
});
