import { test, expect } from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/(?!cdn\.jsdelivr\.net\/)/, route => route.abort());
  await page.goto('/');
});

test('only exact HN hosts select Algolia', async ({ page }) => {
  const { defaults, hn, section, rss, other, invalid } = await page.evaluate(async () => {
    const { defaults, sourceFor } = await import('./feeds.js');
    return {
      defaults,
      hn: sourceFor('news.ycombinator.com'),
      section: sourceFor('https://news.ycombinator.com/newest?x=1'),
      rss: sourceFor('https://news.ycombinator.com/rss'),
      other: ['https://news.ycombinator.com.example/', 'https://example.org/?news.ycombinator.com'].map(sourceFor),
      invalid: ['http://example.org', 'https://user@news.ycombinator.com', 'javascript:alert(1)'].map(input => {
        try { sourceFor(input); return false; } catch { return true; }
      }),
    };
  });
  expect(defaults).toHaveLength(8);
  expect(hn.api).toBe('https://hn.algolia.com/api/v1/search?tags=front_page');
  expect(defaults).toContainEqual(hn);
  expect(section).toEqual(hn);
  expect(rss.url).toBe(hn.url);
  for (const source of other) expect(source.api).toBeUndefined();
  expect(invalid).toEqual([true, true, true]);
});

function parse(page, text, input = 'https://example.org/news/feed') {
  return page.evaluate(async ({ text, input }) => {
    const { sourceFor, parseFeed } = await import('./feeds.js');
    return parseFeed(sourceFor(input), text);
  }, { input, text });
}

test('only article links survive', async ({ page }) => {
  const feed = await parse(page, `<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel>
    <title>Daily</title><link>https://example.org/</link>
    <atom:link rel="self" href="/rss"/>
    <item/><item><title>One <b>&amp; two</b></title><link>/tracker</link>
      <atom:link rel="canonical" href="article"/><pubDate>Sun, 01 Jan 2023 00:00:00 GMT</pubDate></item>
    <item><title>Missing</title><guid>https://example.org/id</guid><enclosure url="/video"/></item>
    <item><title>Unsafe</title><link>javascript:alert(1)</link></item>
    <item><title>Channel</title><link>/</link></item>
    <item><title>Self</title><link>/rss</link></item>
    <item><title>Feed</title><link>feed#fragment</link></item>
    <item><link>/missing-title</link></item>
  </channel></rss>`);
  expect(feed.title).toBe('Daily');
  expect(feed.stories).toEqual([{ title: 'One & two', url: 'https://example.org/news/article', publishedAt: 1672531200000, position: 2, publisher: 'Daily' }]);
});

test('Atom uses HTML alternate links and retains undated stories', async ({ page }) => {
  const feed = await parse(page, `<feed xmlns="http://www.w3.org/2005/Atom">
    <entry/><entry><title>News</title><link rel="self" href="/entry.xml"/>
      <link rel="alternate" href="/entry.xml#top"/>
      <link type="application/xml" href="/raw"/><link rel="alternate" type="text/html" href="https://press.test/story"/></entry>
    <entry><title>Video</title><link rel="enclosure" href="/media"/></entry>
  </feed>`);
  expect(feed.stories).toEqual([{ title: 'News', url: 'https://press.test/story', publishedAt: null, position: 2, publisher: 'example.org' }]);
});

test('malformed XML and non-feeds fail', async ({ page }) => {
  for (const xml of ['<rss><channel>', '<html/>']) await expect(parse(page, xml)).rejects.toThrow(/invalid feed/i);
});

test('Algolia skips discussions and unsafe or missing links', async ({ page }) => {
  const feed = await parse(page, JSON.stringify({ hits: [null,
    { title: 'News', url: 'https://example.org/article', created_at: '2023-01-01T00:00:00Z' },
    { title: 'Discussion', url: 'https://news.ycombinator.com/item?id=1' },
    { title: 'Missing' }, { title: 'Unsafe', url: 'data:text/html,hello' }, { url: 'https://example.org/' },
  ] }), 'news.ycombinator.com');
  expect(feed.stories).toEqual([{ title: 'News', url: 'https://example.org/article', publishedAt: 1672531200000, position: 2, publisher: 'example.org via Hacker News' }]);
});

test('photographs never become article links', async ({ page }) => {
  const atom = await parse(page, `<feed xmlns="http://www.w3.org/2005/Atom">
    <entry><title>A</title><link rel="canonical" type="image/jpeg" href="photo"/>
      <link href="/article"/></entry>
    <entry><title>B</title><link rel="enclosure" type="image/png" href="/only"/></entry>
  </feed>`);
  expect(atom.stories).toMatchObject([{ url: 'https://example.org/article', imageUrl: 'https://example.org/news/photo' }]);

  const rss = await parse(page, `<rss xmlns:m="http://search.yahoo.com/mrss/"><channel>
    <item><title>A</title><link>/a</link><m:group><m:content medium="image" url="/cover"/></m:group></item>
    <item><title>B</title><link>/b</link><m:thumbnail url="http://bad.test/"/>
      <enclosure type="image/jpeg" url="b.jpg"/></item>
    <item><title>C</title><link>/c</link><enclosure type="audio/aac" url="/music"/>
      <m:content type="image/png" url="https://user@bad.test/"/>
      <m:thumbnail url="javascript:alert(1)"/><description><![CDATA[<img src="/track">]]></description></item>
    <item><title>D</title><link>/d</link><m:thumbnail url="/thumb"/></item>
  </channel></rss>`);
  expect(rss.stories.map(item => item.imageUrl)).toEqual([
    'https://example.org/cover', 'https://example.org/news/b.jpg', undefined, 'https://example.org/thumb',
  ]);
});
