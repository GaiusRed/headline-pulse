const minuteMs = 60000;

export function createActivity() {
  const seen = new Map();
  const counts = new Map();
  let recent = [];
  let started;
  let lastBin;
  let lastInk = -Infinity;
  let ink = false;

  function advance(now) {
    const bin = Math.floor(now / minuteMs);
    for (const key of counts.keys()) if (key <= bin - 60) counts.delete(key);
    if (started != null) {
      for (let i = Math.max(lastBin ?? bin, bin - 59); i <= bin; i++) {
        if (!counts.has(i)) counts.set(i, 0);
      }
      lastBin = bin;
    }
    for (const [url, time] of seen) if (time <= now - 60 * minuteMs) seen.delete(url);
    recent = recent.filter(event => event.time > now - minuteMs);
    return bin;
  }

  function observe(stories, refreshedFeedUrls, now) {
    const baseline = started == null;
    started ??= now;
    const bin = advance(now);
    const arrivals = new Set();
    for (const { url, feedUrl, alreadyListed } of stories) {
      if (!baseline && !alreadyListed && refreshedFeedUrls.has(feedUrl) && !seen.has(url)) {
        arrivals.add(url);
        recent.push({ time: now, feedUrl });
      }
      seen.set(url, now);
    }
    counts.set(bin, counts.get(bin) + arrivals.size);
    ink = arrivals.size > 0 && now - lastInk >= minuteMs && burstCount(now) >= 5;
    if (ink) lastInk = now;
    return arrivals;
  }

  function burstCount(now) {
    return recent.filter(event => event.time > now - 10000).length;
  }

  function snapshot(now) {
    const bin = advance(now);
    const bins = Array.from({ length: 60 }, (_, i) => counts.get(bin - 59 + i) ?? null);
    const byFeed = new Map();
    for (const { feedUrl } of recent) byFeed.set(feedUrl, (byFeed.get(feedUrl) ?? 0) + 1);
    const minute = recent.length;
    const burst = burstCount(now);
    const state = burst >= 5 ? 'Burst' :
      started == null || now - started < minuteMs ? 'Normal' :
      minute >= 6 ? 'Breaking' : minute >= 3 ? 'Increasing' : minute ? 'Normal' : 'Quiet';
    return { bins, byFeed, minute, burst, state, ink: ink && burst >= 5 };
  }

  function suspend(now) {
    advance(now);
    started = lastBin = undefined;
    recent = [];
    ink = false;
  }

  return { observe, snapshot, suspend };
}
