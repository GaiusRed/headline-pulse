import { test, expect } from './fixtures.js';
import { createActivity } from '../site/activity.js';

const feeds = new Set(['a', 'b']);
function stories(prefix, count, feedUrl = 'a') {
  return Array.from({ length: count }, (_, i) => ({ url: prefix + i, feedUrl }));
}

test('minute bins preserve feed ownership and rank gaps', () => {
  const activity = createActivity();
  activity.observe([], feeds, 0);
  activity.observe([{ url: 'shared', feedUrl: 'a', rank: 8 },
    { url: 'gone', feedUrl: 'a', rank: 1 }], feeds, 1000);
  activity.observe([{ url: 'shared', feedUrl: 'b', rank: 4 },
    { url: 'brief', feedUrl: 'b', rank: 1 }], feeds, 2000);
  activity.observe([], feeds, 60000);
  activity.observe([{ url: 'shared', feedUrl: 'b', rank: 3 }], feeds, 120000);
  const { ranks, feeds: counts } = activity.history();
  const series = ranks.get('shared');
  expect(series).toHaveLength(60);
  expect(series.slice(-3)).toEqual([4, null, 3]);
  expect(ranks.has('gone')).toBe(false);
  expect(counts.get('a')).toEqual([...Array(57).fill(null), 2, 0, 0]);
  expect(counts.get('b')).toEqual([...Array(57).fill(null), 1, 0, 0]);
  const totals = counts.get('a').map((n, i) => n == null ? null : n + counts.get('b')[i]);
  expect(totals).toEqual(activity.snapshot(120000).bins);
  activity.snapshot(3600000);
  expect(activity.history().ranks.has('brief')).toBe(false);
  expect(activity.history().ranks.get('shared')[1]).toBe(3);
});

test('recovery is silent and observed URLs cannot move or repeat into the count', () => {
  const activity = createActivity();
  const initial = stories('base', 2);
  expect(activity.observe(initial, feeds, 0).size).toBe(0);
  expect(activity.observe(stories('base', 2, 'b'), feeds, 100).size).toBe(0);
  const recovered = stories('restored', 5);
  expect(activity.observe(recovered, new Set(['b']), 200).size).toBe(0);
  expect(activity.observe(initial, feeds, 300).size).toBe(0);
  expect(activity.observe(recovered, feeds, 400).size).toBe(0);
  activity.observe([], feeds, 500);
  expect(activity.observe(initial, feeds, 3600400)).toEqual(new Set(['base0', 'base1']));
});

test('burst expires without replay', () => {
  const activity = createActivity();
  activity.observe([], feeds, 0);
  activity.observe(stories('early', 5), feeds, 1000);
  expect(activity.snapshot(1000)).toMatchObject({ state: 'Burst', ink: true });
  expect(activity.snapshot(11000)).toMatchObject({ state: 'Normal', ink: false });
  activity.observe(stories('late', 5), feeds, 12000);
  expect(activity.snapshot(12000)).toMatchObject({ state: 'Burst', ink: false });
  expect(activity.snapshot(60000).state).toBe('Breaking');
  activity.observe(stories('later', 5), feeds, 61000);
  expect(activity.snapshot(61000)).toMatchObject({ state: 'Burst', ink: true });
});

test('rolling minute combines publishers and starts at Normal', () => {
  for (const [minute, state] of [[0, 'Quiet'], [1, 'Normal'], [2, 'Normal'], [3, 'Increasing'], [5, 'Increasing'], [6, 'Breaking']]) {
    const activity = createActivity();
    activity.observe([], feeds, 0);
    activity.observe(stories('one', Math.min(2, minute)), feeds, 10000);
    activity.observe(stories('two', Math.max(0, minute - 2), 'b'), feeds, 30000);
    expect(activity.snapshot(59999).state).toBe('Normal');
    expect(activity.snapshot(60000)).toMatchObject({ minute, state });
    if (minute === 6) expect(activity.snapshot(60000).byFeed).toEqual(new Map([['a', 2], ['b', 4]]));
    expect(activity.snapshot(90000).state).toBe('Quiet');
  }
});

test('gaps reset rolling activity and leave holes in the last hour', () => {
  const activity = createActivity();
  activity.observe([], feeds, 0);
  activity.observe(stories('first', 5), feeds, 61000);
  activity.suspend(62000);
  activity.observe(stories('missed', 5), feeds, 180000);
  const { bins, minute, state } = activity.snapshot(180000);
  expect(bins).toHaveLength(60);
  expect(bins.slice(-5)).toEqual([null, 0, 5, null, 0]);
  expect(activity.history().feeds.get('a')).toEqual(bins);
  expect({ minute, state }).toEqual({ minute: 0, state: 'Normal' });
  expect(activity.snapshot(3720000).bins).toEqual(Array(60).fill(0));
});
