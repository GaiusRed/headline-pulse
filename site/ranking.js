export function rankFeeds(sources, previousGroups, nowMs, maxPerFeed = 10) {
  const groups = sources.map(source => ({
    url: source.url,
    heading: source.category ?? source.label,
    available: !source.error,
    stories: [],
  }));
  const candidates = sources.flatMap((source, index) => {
    const previous = previousGroups.find(group => group.url === source.url);
    const order = new Map(previous?.stories.map((story, i) => [story.url, i]));
    return source.stories.map(story => {
      const ageHours = Math.max(0, nowMs - story.publishedAt) / 3600000;
      const freshness = story.publishedAt == null ? 0 : 55 / (1 + ageHours / 6);
      const score = freshness + 45 / Math.sqrt(story.position);
      return { index, order: order.get(story.url) ?? Infinity, story: { ...story, score } };
    });
  });
  candidates.sort((a, b) => b.story.score - a.story.score || a.index - b.index ||
    a.order - b.order || a.story.position - b.story.position || a.story.url.localeCompare(b.story.url));

  const claimed = new Set();
  for (const { index, story } of candidates) {
    const { stories } = groups[index];
    if (stories.length >= maxPerFeed || claimed.has(story.url)) continue;
    stories.push(story);
    claimed.add(story.url);
  }
  return groups;
}

export function rankStories(groups, previous = []) {
  const ranks = new Map(previous.map(s => [s.url, s.rank]));
  const stories = groups.flatMap((group, feedIndex) =>
    group.stories.map(story => ({ ...story, feedUrl: group.url, feedIndex })));
  stories.sort((a, b) => b.score - a.score ||
    (ranks.get(a.url) ?? Infinity) - (ranks.get(b.url) ?? Infinity) ||
    a.feedIndex - b.feedIndex || a.position - b.position || a.url.localeCompare(b.url));

  if (!stories.length) return stories;
  const min = stories.at(-1).score;
  const range = Math.max(1, stories[0].score - min);
  const count = stories.length;
  for (const [i, story] of stories.entries()) {
    story.rank = i + 1;
    story.power = count === 1 ? 1 :
      .78 * (count - story.rank) / (count - 1) + .22 * (story.score - min) / range;
  }
  return stories;
}

export function orderStories(stories, sort, randomKeys) {
  const ordered = [...stories];
  if (sort === 'random') {
    const urls = new Set(stories.map(s => s.url));
    for (const url of randomKeys.keys()) if (!urls.has(url)) randomKeys.delete(url);
    for (const url of urls) if (!randomKeys.has(url)) randomKeys.set(url, Math.random());
    return ordered.sort((a, b) => randomKeys.get(a.url) - randomKeys.get(b.url) || a.rank - b.rank);
  }
  return ordered.sort((a, b) =>
    (sort === 'categorized' && a.feedIndex - b.feedIndex) || a.rank - b.rank);
}
