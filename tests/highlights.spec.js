import { normalizeTerms, matchRanges } from '../site/highlights.js';
import { test, expect } from './fixtures.js';

test('stored terms keep the first spelling and ignore malformed entries', () => {
  expect(normalizeTerms([' AI ', 'ai', '', 7, 'C++'])).toEqual(['AI', 'C++']);
  expect(normalizeTerms(['Σ', 'ς', 'σ', null, '   '])).toEqual(['Σ']);
  expect(normalizeTerms('AI')).toEqual([]);
  expect(normalizeTerms(null)).toEqual([]);
});

test('literal terms keep original offsets', () => {
  expect(matchRanges('OpenAI rail', ['ai'])).toEqual([[4, 6], [8, 10]]);
  expect(matchRanges('banana', ['ana', 'nan'])).toEqual([[1, 6]]);
  expect(matchRanges('banana', ['ana'])).toEqual([[1, 6]]);
  expect(matchRanges('😀İ ΝΕΟΣ ΚΟΣΜΟΣ', ['νεος κοσμος'])).toEqual([[4, 15]]);
  expect(matchRanges('CC <b> C++ .*', ['.*', 'C++', '<b>'])).toEqual([[3, 6], [7, 10], [11, 13]]);
  expect(matchRanges('AI', [])).toEqual([]);
  expect(matchRanges('', ['AI'])).toEqual([]);
  expect(matchRanges('AI '.repeat(100), ['ai'])).toHaveLength(100);
});

test('a failed view keeps highlighted plain links without sending terms', async ({ page }) => {
  await page.route('**/geode.js', route => route.abort());
  await page.route('https://news.test/rss', route => route.fulfill({
    body: '<rss><channel><title>Local</title><item><title>OpenAI &amp; rail</title><link>https://news.test/item</link></item></channel></rss>',
  }));
  await page.addInitScript(() => localStorage.setItem('headline-pulse', JSON.stringify({
    sources: ['https://news.test/rss'], highlights: ['ai'],
  })));
  await page.goto('/');
  const link = page.locator('main a');
  await expect(link).toHaveAccessibleName('OpenAI & rail');
  await expect(link.locator('mark')).toHaveText(['AI', 'ai']);
  const urls = [];
  page.on('request', r => urls.push(r.url()));
  await page.click('#settings');
  await page.getByRole('button', { name: 'Remove ai highlight' }).click();
  await expect(link.locator('mark')).toHaveCount(0);
  await page.fill('#highlight', 'OpenAI');
  await page.press('#highlight', 'Enter');
  await expect(link.locator('mark')).toHaveText('OpenAI');
  expect(urls).toEqual([]);
});
