export function normalizeTerms(value) {
  if (!Array.isArray(value)) return [];
  const terms = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const term = entry.trim();
    if (!term) continue;
    const literal = new RegExp('^' + RegExp.escape(term) + '$', 'iu');
    if (!terms.some(other => literal.test(other))) terms.push(term);
  }
  return terms;
}

export function matchRanges(title, terms) {
  const matches = [];
  for (const term of terms) {
    if (!term) continue;
    // A zero-width lookahead lets the next occurrence start inside this one.
    const pattern = new RegExp('(?=(' + RegExp.escape(term) + '))', 'giu');
    for (const match of title.matchAll(pattern)) {
      matches.push([match.index, match.index + match[1].length]);
    }
  }

  const ranges = [];
  for (const [start, end] of matches.sort((a, b) => a[0] - b[0])) {
    const last = ranges.at(-1);
    if (last && start < last[1]) last[1] = Math.max(last[1], end);
    else ranges.push([start, end]);
  }
  return ranges;
}
