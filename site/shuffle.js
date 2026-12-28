export function round(views, current, first) {
  const ids = views.map(view => view.id).filter(id => !first || id !== current);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (ids[0] === current) ids.push(ids.shift());
  return ids;
}

export function countdown(advance) {
  let timer;
  let deadline;
  let remaining;

  function schedule() {
    // Browsers clamp longer delays to a signed 32-bit timeout.
    const delay = deadline - performance.now();
    if (delay > 0) timer = setTimeout(schedule, Math.min(Math.ceil(delay), 2147483647));
    else {
      timer = null;
      remaining = 0;
      advance();
    }
  }

  return function sync(held, resetSeconds) {
    if (timer && (held || resetSeconds !== undefined)) {
      clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, deadline - performance.now());
    }
    if (resetSeconds !== undefined) remaining = resetSeconds * 1000;
    if (!held && !timer) {
      deadline = performance.now() + remaining;
      schedule();
    }
  };
}
