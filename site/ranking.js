export function rankFeeds(sources, previousGroups, nowMs) {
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
    if (stories.length >= 10 || claimed.has(story.url)) continue;
    stories.push(story);
    claimed.add(story.url);
  }
  return groups;
}
