const hackerNews = {
  category: 'Technology',
  label: 'Hacker News · Front page (API)',
  url: 'https://news.ycombinator.com/',
  api: 'https://hn.algolia.com/api/v1/search?tags=front_page',
};

export const defaults = [
  { category: 'World', label: 'The Straits Times World', publisher: 'The Straits Times', url: 'https://www.straitstimes.com/news/world/rss.xml' },
  { category: 'Nation', label: 'The New York Times U.S.', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/US.xml' },
  { category: 'Business', label: 'CNA Business', publisher: 'CNA', url: 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936' },
  hackerNews,
  { category: 'Entertainment', label: 'Pitchfork News', publisher: 'Pitchfork', url: 'https://pitchfork.com/feed/feed-news/rss' },
  { category: 'Sports', label: 'ESPN', url: 'https://www.espn.com/espn/rss/news' },
  { category: 'Science', label: 'WIRED Science', publisher: 'WIRED', url: 'https://www.wired.com/feed/category/science/latest/rss' },
  { category: 'Health', label: 'The New York Times Health', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Health.xml' },
];

export function sourceFor(input) {
  const value = input.trim();
  if (value.toLowerCase() === 'news.ycombinator.com') return hackerNews;
  const url = URL.parse(value);
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Enter an HTTPS feed URL without credentials.');
  }
  if (url.hostname === 'news.ycombinator.com') return hackerNews;
  url.hash = '';
  return defaults.find(source => source.url === url.href) ?? { url: url.href, label: url.hostname };
}

function story(title, url, date, position, publisher) {
  if (typeof title !== 'string' || !title.trim() || !url) return null;
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  if (url.hostname === 'news.ycombinator.com' && url.pathname === '/item') return null;
  const time = Date.parse(date);
  return { title: title.trim(), url: url.href, position, publisher: publisher || url.hostname, publishedAt: Number.isFinite(time) ? time : null };
}

function children(parent, name) {
  return Array.from(parent.children).filter(node => node.localName === name);
}

function field(parent, name) {
  return children(parent, name)[0]?.textContent.trim();
}

function destination(link, base) {
  const value = link.getAttribute('href') ?? link.textContent.trim();
  return value ? URL.parse(value, base) : null;
}

function imageType(node) {
  return /^image\//i.test(node.getAttribute('type'));
}

function photoFor(entry, source, article) {
  for (const node of entry.getElementsByTagName('*')) {
    const name = node.localName;
    const media = node.namespaceURI === 'http://search.yahoo.com/mrss/';
    const thumbnail = media && name === 'thumbnail';
    const content = media && name === 'content' && (imageType(node) || node.getAttribute('medium') === 'image');
    const link = node.parentElement === entry && name === 'link' && imageType(node);
    const enclosure = node.parentElement === entry && name === 'enclosure' && imageType(node);
    if (!thumbnail && !content && !link && !enclosure) continue;
    const value = node.getAttribute(link ? 'href' : 'url')?.trim();
    if (!value) continue;
    const url = URL.parse(value, source.url);
    if (url?.protocol !== 'https:' || url.username || url.password) continue;
    const target = url.href.split('#')[0];
    if (target !== source.url && target !== article.url.split('#')[0]) return url.href;
  }
}

export function parseFeed(source, text) {
  if (source.api) {
    const { hits } = JSON.parse(text);
    const stories = hits.map((hit, index) => {
      const url = URL.parse(hit?.url);
      return story(hit?.title, url, hit?.created_at, index + 1, url?.hostname + ' via Hacker News');
    });
    return { title: source.label, stories: stories.filter(Boolean) };
  }

  const root = new DOMParser().parseFromString(text, 'application/xml').documentElement;
  const atom = root.localName === 'feed';
  const channel = atom ? root : root.localName === 'rss' && children(root, 'channel')[0];
  if (!channel || root.querySelector('parsererror')) throw new Error('Invalid feed XML.');

  const feedLinks = new Set([source.url]);
  for (const link of children(channel, 'link')) {
    const url = destination(link, source.url);
    if (url) feedLinks.add(url.href.split('#')[0]);
  }

  const stories = [];
  const title = field(channel, 'title');
  const publisher = source.category ? source.publisher ?? source.label : title || new URL(source.url).hostname;
  for (const [index, entry] of children(channel, atom ? 'entry' : 'item').entries()) {
    const links = children(entry, 'link').filter(link => !imageType(link));
    const excluded = new Set(feedLinks);
    for (const link of links) {
      if (link.getAttribute('rel') !== 'self') continue;
      const url = destination(link, source.url);
      if (url) excluded.add(url.href.split('#')[0]);
    }
    const canonical = links.filter(link => link.getAttribute('rel') === 'canonical');
    const alternate = links.filter(link => {
      const rel = link.getAttribute('rel');
      const type = link.getAttribute('type')?.split(';')[0];
      return (!rel || rel === 'alternate') && (!type || type === 'text/html' || type === 'application/xhtml+xml');
    });
    const date = atom ? field(entry, 'published') || field(entry, 'updated') : field(entry, 'pubDate');
    for (const link of [...canonical, ...alternate]) {
      const url = destination(link, source.url);
      if (!url || excluded.has(url.href.split('#')[0])) continue;
      const article = story(field(entry, 'title'), url, date, index + 1, publisher);
      if (article) {
        const imageUrl = photoFor(entry, source, article);
        if (imageUrl) article.imageUrl = imageUrl;
        stories.push(article);
        break;
      }
    }
  }
  const ttl = Number(field(channel, 'ttl')) * 60000;
  return { title: title || source.label, stories, ttl: Number.isFinite(ttl) ? ttl : 0 };
}

export async function readFeed(source, signal, template) {
  const url = source.api ?? template?.replace('{url}', encodeURIComponent(source.url)) ?? source.url;
  const response = await fetch(url, {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache',
  });
  const headers = response.headers;
  const retry = headers.get('retry-after');
  const retryAt = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry) || 0;
  const maxAge = headers.get('cache-control')?.match(/\bmax-age\s*=\s*"?(\d+)/i);
  const expires = maxAge ? Date.now() + Number(maxAge[1]) * 1000 : Date.parse(headers.get('expires')) || 0;
  const nextAt = Math.max(retryAt, expires);
  try {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const feed = parseFeed(source, await response.text());
    return { ...feed, nextAt: Math.max(nextAt, Date.now() + (feed.ttl ?? 0)) };
  } catch (error) {
    error.nextAt = nextAt;
    throw error;
  }
}
