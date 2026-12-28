import { test, expect } from './fixtures.js';

const feedUrl = 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936';
const template = 'https://proxy.example/feed?url={url}';
const story = '<rss><channel><item><title>News</title><link>/article</link></item></channel></rss>';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/(?!cdn\.jsdelivr\.net\/)/, route => {
    const url = route.request().url();
    if (url === feedUrl || url.startsWith('https://hn.algolia.com/')) return route.abort();
    return route.fulfill({ body: '<rss><channel/></rss>' });
  });
  await page.goto('/#pulse');
  await page.getByRole('button', { name: 'Settings' }).click();
});

async function configure(page, value) {
  await page.getByLabel('Proxy URL template').fill(value);
  await page.getByRole('button', { name: 'Save proxy' }).click();
}

test('blocked direct reads explain possible cross-origin restrictions', async ({ page }) => {
  await expect(page.getByRole('listitem').filter({ hasText: 'CNA Business' })).toContainText(/cross-origin/i);
});

test('proxy needs explicit consent', async ({ page, context }) => {
  const proxyRequests = [];
  await page.route('https://proxy.example/**', route => {
    proxyRequests.push(route.request().url());
    return route.fulfill({ body: story });
  });
  await configure(page, template);
  const optIn = page.getByText('Use my proxy', { exact: true });
  await expect(optIn).toBeVisible();
  expect(proxyRequests).toHaveLength(0);
  await optIn.click();
  await expect(page.locator('main .title')).toHaveText('News');
  expect(new URL(proxyRequests[0]).searchParams.get('url')).toBe(feedUrl);
  await page.reload({ waitUntil: 'networkidle' });
  expect(proxyRequests).toHaveLength(2);
  expect(proxyRequests[1]).toBe(proxyRequests[0]);
  await context.route('https://www.channelnewsasia.com/article', route => route.fulfill({ body: 'Article' }));
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'News' }).click();
  await expect(await popup).toHaveURL('https://www.channelnewsasia.com/article');
});

test('changing the endpoint cancels old results', async ({ page }) => {
  let pending;
  await page.route('https://proxy.example/**', route => { pending = route; });
  await configure(page, template);
  await page.getByText('Use my proxy').click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await configure(page, 'https://other.example/{url}');
  await expect(page.getByText('Use my proxy')).toBeVisible();
  await pending.fulfill({ body: story });
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main a')).toHaveCount(0);
  await page.route('https://other.example/**', route => route.fulfill({ body: '<rss>' }));
  await page.getByText('Use my proxy').click();
  await expect(page.getByRole('dialog').getByText(/invalid feed XML/i)).toBeVisible();
  await page.getByText('Retry direct').click();
  await expect(page.getByText('Use my proxy')).toBeVisible();
  await page.getByText('Use my proxy').click();
  await configure(page, '');
  await expect(page.getByText(/Use my proxy|Retry direct/)).toBeHidden();
});

test('reject unsafe proxy templates', async ({ page }) => {
  for (const invalid of ['http://host/{url}', 'https://{url}.example/', 'https://a@b/{url}',
    'https://example/', template + '#', template + '{url}']) {
    await configure(page, invalid);
    await expect(page.getByRole('alert').filter({ hasText: /HTTPS/i })).toBeVisible();
  }
});

test('mode changes honor publisher retry and freshness deadlines', async ({ page }) => {
  await page.clock.install();
  let direct = 0;
  let proxied = 0;
  await page.route(feedUrl, route => {
    direct++;
    return route.fulfill({ status: 429, headers: { 'retry-after': '30', 'access-control-expose-headers': 'Retry-After' } });
  });
  await page.route('https://proxy.example/**', route => {
    proxied++;
    return route.fulfill({ body: story, headers: { 'cache-control': 'max-age=30' } });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await configure(page, template);
  await page.getByText('Use my proxy').click();
  await page.clock.fastForward(20000);
  await page.waitForLoadState('networkidle');
  expect(proxied).toBe(0);
  await page.clock.fastForward(15000);
  await expect(page.locator('main .title')).toHaveText('News');
  await page.getByText('Retry direct').click();
  await page.clock.fastForward(20000);
  await page.waitForLoadState('networkidle');
  expect(direct).toBe(1);
  await page.clock.fastForward(15000);
  await expect.poll(() => direct).toBe(2);
});
