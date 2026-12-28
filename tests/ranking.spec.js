import { rankFeeds } from '../site/ranking.js';
import { test, expect } from './fixtures.js';

const hour = 3600000;
const now = Date.UTC(2026, 11, 28);
const story = (title, position, age = 0) => ({
  title, position, url: 'https://example.org/' + title,
  publishedAt: age === null ? null : now - age * hour,
  publisher: 'Daily',
});
const feed = (name, stories) => ({ url: 'https://example.org/' + name, label: name, stories });

test('position and freshness use the same scale across feeds', () => {
  const source = feed('Daily', [story('First', 1, 2), story('Second', 2, 6), story('Fifth', 5)]);
  const [group] = rankFeeds([source], [], now);
  const scores = group.stories.map(item => item.score);
  expect(scores.map(n => n.toFixed(2))).toEqual(['86.25', '75.12', '59.32']);
  expect(group.stories[1]).toMatchObject(source.stories[2]);
  expect(scores[1]).toBeGreaterThan(75.12);
});

test('a fresh fifth story passes a six-hour-old lead, even without changing URLs', () => {
  const source = feed('Daily', [story('First', 1), story('Missing', 2, null), story('Future', 5, -6)]);
  const groups = rankFeeds([source], [], now);
  expect(groups[0].stories.map(item => item.title)).toEqual(['First', 'Future', 'Missing']);
  expect(groups[0].stories[2].score).toBeCloseTo(31.82);
  const [later] = rankFeeds([source], groups, now + 6 * hour);
  expect(later.stories.map(item => item.title)).toEqual(['Future', 'First', 'Missing']);
  expect(later.stories[1].score).toBe(72.5);
});

test('tied stories retain visible order before position and URL', () => {
  const source = feed('Daily', [story('Z', 4, 6), story('A', 4, 6), story('B', 1, 60)]);
  const [group] = rankFeeds([source], [], now);
  expect(group.stories.map(item => item.title)).toEqual(['B', 'A', 'Z']);
  const prior = feed('Daily', [story('Z', 1), story('A', 2)]);
  expect(rankFeeds([source], [prior], now)[0].stories.map(item => item.title)).toEqual(['Z', 'A', 'B']);
});

test('the higher score wins duplicates, backfilling until ten, and removal releases the URL', () => {
  const local = Array.from({ length: 10 }, (_, i) => story('Local' + i, i + 4));
  const first = feed('Daily', [story('Shared', 2), story('Shared', 3), ...local]);
  const second = { ...feed('Other', [story('Shared', 1)]), category: 'World', error: 'Timeout' };
  const groups = rankFeeds([first, second], [], now);
  expect(groups[0]).toMatchObject({ heading: 'Daily', url: first.url, available: true, stories: local });
  expect(groups[1]).toMatchObject({ heading: 'World', available: false, stories: second.stories });
  const [remaining] = rankFeeds([first], groups, now);
  expect(remaining.stories.map(item => item.title)).toEqual(['Shared', ...local.slice(0, 9).map(item => item.title)]);
});

test('configured order settles ties and a full group leaves its eleventh URL unclaimed', () => {
  const entries = Array.from({ length: 11 }, (_, i) => story('Item' + i, i + 1));
  const first = feed('Daily', entries);
  const second = feed('Other', [entries[0], story('Item10', 2, null)]);
  const groups = rankFeeds([first, second], [], now);
  expect(groups[0].stories).toMatchObject(entries.slice(0, 10));
  expect(groups[1].stories).toMatchObject([second.stories[1]]);
});
