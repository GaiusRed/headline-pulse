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
  const titles = () => links.locator('.title').evaluateAll(nodes => nodes.map(n => n.textContent).sort());
  await expect.poll(titles).toEqual(['First', 'Old', 'Second', 'Shared']);
  await expect(page.getByRole('link', { name: 'Shared' })).toHaveAttribute('data-feed', '1');
  await page.clock.fastForward(5000);
  await expect.poll(titles).toEqual(['First', 'Lead', 'Second', 'Shared']);
  await expect(page.getByRole('link', { name: 'Shared' })).toHaveAttribute('data-feed', '7');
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
  const lead = page.locator('.geode a[data-rank="1"]');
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

async function trackActivity(page) {
  await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({
    sources: ['https://example.org/feed'],
  })));
  await page.route('**/activity.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `import { createActivity as create } from './activity.js?real';
      export function createActivity() { return window.activity = create(); }`,
  }));
}

test('unchanged reads record rank across views, leaving paused and hidden minutes empty', async ({ page }) => {
  await trackActivity(page);
  await page.route('https://example.org/feed', route => route.fulfill(rss(item('Still'))));
  await page.clock.setFixedTime(new Date('2026-12-28T12:00Z'));
  await page.goto('/');
  await expect(page.getByRole('link')).toHaveAccessibleName('Still');
  const history = () => page.evaluate(() => window.activity.history().ranks.get('https://example.org/Still'));
  await page.clock.setFixedTime(new Date('2026-12-28T12:01Z'));
  await page.clock.fastForward(60000);
  await expect.poll(async () => (await history()).slice(-2)).toEqual([1, 1]);
  await page.click('#pause');
  await page.clock.setFixedTime(new Date('2026-12-28T12:02Z'));
  await page.click('#sort');
  await page.click('#settings');
  await page.fill('#highlight', 'Still');
  await page.press('#highlight', 'Enter');
  await expect(page.locator('main a[data-highlighted]')).toHaveCount(1);
  await page.click('#close');
  await page.clock.setFixedTime(new Date('2026-12-28T12:03Z'));
  await page.click('#pause');
  const hide = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await page.clock.setFixedTime(new Date('2026-12-28T12:05Z'));
  await hide(false);
  await page.selectOption('#view', 'pulse');
  await expect(page.locator('main.pulse a')).toHaveCount(1);
  expect((await history()).slice(-6)).toEqual([1, 1, null, 1, null, 1]);
  await page.reload();
  await expect(page.getByRole('link')).toHaveAccessibleName('Still');
  expect((await history()).filter(Boolean)).toEqual([1]);
});

test('recovery is silent and a healthy refresh counts during a reading hold', async ({ page }) => {
  await trackActivity(page);
  let reads = 0;
  await page.route('https://example.org/feed', route => {
    if (++reads === 2) return route.abort();
    const older = Array.from({ length: 10 }, (_, i) => item('Older' + i)).join('');
    return route.fulfill(rss((reads === 5 ? '' : item('Story' + reads)) + older));
  });
  await page.goto('/');
  await expect(page.getByText('Story1')).toBeVisible();
  await page.clock.fastForward(5000);
  await expect(page.getByRole('status')).toContainText('unavailable');
  await page.clock.fastForward(10000);
  await expect(page.getByText('Story3')).toBeVisible();
  const count = () => page.evaluate(() => window.activity?.snapshot(Date.now()).minute);
  expect(await count()).toBe(0);
  await page.locator('main').dispatchEvent('touchstart');
  await page.clock.fastForward(5000);
  await expect.poll(count).toBe(1);
  await expect(page.getByText('Story3')).toBeVisible();
  await page.locator('main').dispatchEvent('touchend');
  await expect(page.getByText('Story4')).toBeVisible();
  await page.clock.fastForward(5000);
  await expect(page.getByText('Older9')).toBeVisible();
  expect(await count()).toBe(1);
});

test('Settings holds new articles across repeated polls and releases one arrival cue', async ({ page }) => {
  let title = 'First';
  await page.route('**/US.xml', route => route.fulfill(rss(item(title))));
  await page.goto('/');
  await expect(page.locator('main a')).toHaveText(/First/);
  await page.click('#settings');
  title = 'Next';
  for (let i = 0; i < 2; i++) {
    await page.clock.fastForward(5000);
    await page.waitForLoadState('networkidle');
    await page.clock.runFor(50);
    await expect(page.locator('main a')).toHaveText(/First/);
  }
  await page.click('#close');
  await expect(page.locator('main a.arrival')).toHaveText(/Next/);
});

test('late initial feed responses do not create Pulse rank arrows', async ({ page }) => {
  let pending;
  await page.route('**/US.xml', route => route.fulfill(rss(item('Existing'))));
  await page.route('**/Health.xml', route => { pending = route; });
  await page.goto('/#pulse');
  await expect(page.locator('main.pulse a')).toHaveCount(1);
  await pending.fulfill(rss(item('Leader', new Date().toUTCString())));
  await expect(page.locator('main.pulse a')).toHaveCount(2);
  await expect(page.locator('main a[data-rank="1"]')).toHaveAccessibleName('Leader');
  await expect(page.locator('main .change')).toHaveCount(0);
});
