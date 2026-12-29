const minuteMs = 60000;

export function createActivity() {
  const seen = new Map();
  const minutes = new Map();
  let recent = [];
  let started;
  let lastBin;
  let lastInk = -Infinity;
  let ink = false;

  function advance(now) {
    const bin = Math.floor(now / minuteMs);
    for (const key of minutes.keys()) if (key <= bin - 60 || key > bin) minutes.delete(key);
    if (started != null) {
      const first = lastBin < bin ? Math.max(lastBin, bin - 59) : bin;
      for (let i = first; i <= bin; i++) {
        if (!minutes.has(i)) minutes.set(i, { total: 0, feeds: new Map(), ranks: new Map() });
      }
    }
    lastBin = bin;
    for (const [url, time] of seen) if (time <= now - 60 * minuteMs) seen.delete(url);
    recent = recent.filter(event => event.time > now - minuteMs);
    return bin;
  }

  function observe(stories, refreshedFeedUrls, now) {
    const baseline = started == null;
    if (baseline) lastBin = undefined;
    started ??= now;
    const minute = minutes.get(advance(now));
    minute.ranks.clear();
    const arrivals = new Set();
    for (const { url, feedUrl, alreadyListed, rank } of stories) {
      if (rank != null) minute.ranks.set(url, rank);
      if (!minute.feeds.has(feedUrl)) minute.feeds.set(feedUrl, 0);
      if (!baseline && !alreadyListed && refreshedFeedUrls.has(feedUrl) && !seen.has(url)) {
        arrivals.add(url);
        minute.feeds.set(feedUrl, minute.feeds.get(feedUrl) + 1);
        recent.push({ time: now, feedUrl });
      }
      seen.set(url, now);
    }
    minute.total += arrivals.size;
    ink = arrivals.size > 0 && now - lastInk >= minuteMs && burstCount(now) >= 5;
    if (ink) lastInk = now;
    return arrivals;
  }

  function burstCount(now) {
    return recent.filter(event => event.time > now - 10000).length;
  }

  function snapshot(now) {
    const bin = advance(now);
    const bins = Array.from({ length: 60 }, (_, i) => minutes.get(bin - 59 + i)?.total ?? null);
    const byFeed = new Map();
    for (const { feedUrl } of recent) byFeed.set(feedUrl, (byFeed.get(feedUrl) ?? 0) + 1);
    const minute = recent.length;
    const burst = burstCount(now);
    const state = burst >= 5 ? 'Burst' :
      started == null || now - started < minuteMs ? 'Normal' :
      minute >= 6 ? 'Breaking' : minute >= 3 ? 'Increasing' : minute ? 'Normal' : 'Quiet';
    return { bins, byFeed, minute, burst, state, ink: ink && burst >= 5 };
  }

  function history() {
    const feeds = new Map();
    const ranks = new Map();
    const zeros = Array.from({ length: 60 }, (_, i) => minutes.has(lastBin - 59 + i) ? 0 : null);
    for (const [bin, minute] of minutes) {
      const index = bin - lastBin + 59;
      for (const [url, count] of minute.feeds) {
        if (!feeds.has(url)) feeds.set(url, zeros.slice());
        feeds.get(url)[index] = count;
      }
      for (const [url, rank] of minute.ranks) {
        if (!ranks.has(url)) ranks.set(url, Array(60).fill(null));
        ranks.get(url)[index] = rank;
      }
    }
    return { feeds, ranks };
  }

  function suspend(now) {
    advance(now);
    started = undefined;
    recent = [];
    ink = false;
  }

  return { observe, snapshot, history, suspend };
}
