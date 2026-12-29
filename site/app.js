import { defaults, readFeed, sourceFor } from './feeds.js';
import { matchRanges, normalizeTerms } from './highlights.js';
import { rankFeeds, rankStories, orderStories } from './ranking.js';
import { createActivity } from './activity.js';
import { countdown, round } from './shuffle.js';
import { views, article, applyHighlight, transition } from './visualizations/index.js';

const dialog = document.querySelector('dialog');
const warning = document.querySelector('#warning');
const intervalPicker = document.querySelector('#interval');
const shuffle = document.querySelector('#shuffle');
const shuffleError = document.querySelector('#shuffle-error');
const input = document.querySelector('#url');
const preview = document.querySelector('#preview');
const proxyInput = document.querySelector('#proxy');
const proxyError = document.querySelector('#proxy-error');
const list = document.querySelector('#sources');
let main = document.querySelector('main');
const status = document.querySelector('#status');
const picker = document.querySelector('#view');
const sortButton = document.querySelector('#sort');
const limit = document.querySelector('#max-per-feed');
const limitValue = document.querySelector('output[for="max-per-feed"]');
const termInput = document.querySelector('#highlight');
const termList = document.querySelector('#highlights');
const motion = document.querySelector('#motion');
const fps = document.querySelector('#fps');
const photos = document.querySelector('#photos');
const pause = document.querySelector('#pause');

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('headline-pulse'));
    if (!saved) return {};
    if (saved.sources === undefined) return saved;
    const sources = saved.sources.map(sourceFor);
    if (new Set(sources.map(source => source.url)).size !== sources.length) throw new Error();
    return { ...saved, sources };
  } catch {
    warning.textContent = 'Could not read saved settings. Using defaults.';
    return {};
  }
}

function validTemplate(value) {
  if (typeof value !== 'string' || value.includes('#') || value.split('{url}').length !== 2) return false;
  const url = URL.parse(value);
  return /^https:\/\/[^/?#\\{}@\s]+[/?]/i.test(value) && url?.protocol === 'https:' &&
    !url.username && !url.password && (url.pathname.includes('%7Burl%7D') || url.search.includes('{url}'));
}

const saved = loadSettings();
let template = validTemplate(saved.template) ? saved.template : '';
const sources = (saved.sources ?? defaults).map(activeSource);
if (template && Array.isArray(saved.proxied)) {
  for (const source of sources) source.proxied = !source.api && saved.proxied.includes(source.url);
}
let interval = [5000, 15000, 30000, 60000].includes(saved.interval) ? saved.interval : 5000;
let shuffleSeconds = Number.isSafeInteger(saved.shuffleSeconds) && saved.shuffleSeconds > 0 ? saved.shuffleSeconds : 0;
const fragment = () => views.find(item => item.id === location.hash.slice(1))?.id;
let view = saved.view === undefined ? views[0].id : views.find(item => item.id === saved.view)?.id ?? 'pulse';
const orders = ['categorized', 'weights', 'random'];
let sort = orders.includes(saved.sort) ? saved.sort : 'categorized';
let pulseSort = saved.pulseSort === 'random' ? 'random' : 'weights';
const randomKeys = { pulse: new Map(), shared: new Map() };
const keysFor = id => id === 'pulse' ? randomKeys.pulse : randomKeys.shared;
let highlights = normalizeTerms(saved.highlights);
if (Number.isInteger(saved.maxPerFeed) && saved.maxPerFeed >= 1 && saved.maxPerFeed <= 10) {
  limit.value = saved.maxPerFeed;
}
limitValue.value = limit.value;
motion.value = ['still', 'subtle', 'normal', 'cinematic'].includes(saved.motion) ? saved.motion : 'normal';
fps.value = [15, 30, 60].includes(saved.fps) ? saved.fps : 30;
photos.checked = saved.photos !== false;
let paused = false;

function activeSource(source) {
  return { ...source, stories: [], publisherAt: 0, retryAt: 0, delay: 0 };
}

function saveSettings() {
  try {
    localStorage.setItem('headline-pulse', JSON.stringify({
      sources: sources.map(source => source.url), interval, view, shuffleSeconds,
      highlights, maxPerFeed: limit.valueAsNumber,
      sort, pulseSort, motion: motion.value, fps: Number(fps.value), photos: photos.checked,
      template, proxied: sources.filter(source => source.proxied).map(source => source.url),
    }));
    warning.textContent = '';
  } catch {
    warning.textContent = 'Could not save changes. They apply only in this tab.';
  }
}

function addSource(item) {
  const source = activeSource(item);
  sources.push(source);
  showSources();
  saveSettings();
  update();
  poll(source);
}

function changeMode(source, proxied) {
  source.request?.abort();
  source.request = null;
  source.healthy = false;
  source.proxied = proxied;
  source.retryAt = 0;
  source.delay = 0;
  source.error = '';
  poll(source);
  updateRow(source);
}

function updateRow(source) {
  source.row.querySelector('span').textContent = source.label;
  source.row.querySelector('.error').textContent = source.error ?? '';
  source.row.querySelector('button').setAttribute('aria-label', 'Remove ' + source.label);
  const mode = source.row.querySelector('.mode');
  mode.hidden = !!source.api || !template || (!source.proxied && !source.error);
  mode.textContent = mode.hidden ? '' : source.proxied ? 'Retry direct' : 'Use my proxy';
  mode.setAttribute('aria-label', mode.textContent + ' for ' + source.label);
  mode.onclick = () => {
    changeMode(source, !source.proxied);
    saveSettings();
    update();
  };
}

function showSources() {
  document.querySelector('#count').textContent = `${sources.length} active`;
  list.replaceChildren();
  const items = [...defaults, ...sources.filter(source => !source.category)];
  items.forEach((item, index) => {
    const source = sources.find(entry => entry.url === item.url);
    const row = document.querySelector('#source').content.firstElementChild.cloneNode(true);
    row.querySelector('small').textContent = item.category ?? item.url;
    const button = row.querySelector('button');
    if (source) {
      source.row = row;
      button.textContent = 'Remove';
      updateRow(source);
    } else {
      row.querySelector('span').textContent = item.label;
      button.textContent = 'Restore';
      button.setAttribute('aria-label', 'Restore ' + item.label);
    }
    button.onclick = () => {
      if (source) {
        source.request?.abort();
        source.request = null;
        settle();
        sources.splice(sources.indexOf(source), 1);
        showSources();
        saveSettings();
        update(true);
      } else {
        addSource(item);
      }
      (list.children[index]?.querySelector('button') ?? input).focus();
    };
    list.append(row);
  });
}

status.onclick = document.querySelector('#settings').onclick = () => {
  shuffle.value = shuffleSeconds;
  shuffleError.textContent = '';
  shuffle.removeAttribute('aria-invalid');
  proxyInput.value = template;
  proxyError.textContent = '';
  showSources();
  dialog.showModal();
  syncShuffle();
};
dialog.onclose = () => {
  saveShuffle();
  if (deferred && !paused) update();
  syncShuffle();
};
shuffle.oninput = () => {
  if (!/^\d+$/.test(shuffle.value) || !Number.isSafeInteger(Number(shuffle.value))) {
    shuffleError.textContent = 'Enter a whole number of seconds, 0 or more.';
    shuffle.setAttribute('aria-invalid', 'true');
    return;
  }
  shuffle.removeAttribute('aria-invalid');
  shuffleError.textContent = '';
};
shuffle.onchange = saveShuffle;
function saveShuffle() {
  if (shuffleError.textContent) return;
  const seconds = Number(shuffle.value);
  if (shuffleSeconds === seconds) return;
  shuffleSeconds = seconds;
  syncShuffle(true);
  saveSettings();
}
document.querySelector('#close').onclick = () => dialog.close();
document.querySelector('#save-proxy').onclick = () => {
  const value = proxyInput.value.trim();
  if (value && !validTemplate(value)) {
    proxyError.textContent = 'Use an HTTPS URL with a fixed host, one {url} in the path or query, no credentials and no fragment.';
    return;
  }
  proxyError.textContent = '';
  if (template === value) return;
  template = value;
  for (const source of sources) {
    if (source.proxied) changeMode(source, false);
    else updateRow(source);
  }
  saveSettings();
  update();
};
intervalPicker.value = interval;
intervalPicker.onchange = () => {
  interval = Number(intervalPicker.value);
  clearInterval(polling);
  polling = setInterval(refresh, interval);
  saveSettings();
};

function showHighlights() {
  termList.replaceChildren(...highlights.map(term => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = term + ' \u00d7';
    button.setAttribute('aria-label', 'Remove ' + term + ' highlight');
    button.onclick = () => changeHighlights(highlights.filter(value => value !== term));
    return button;
  }));
}

function changeHighlights(next) {
  termInput.value = '';
  termInput.focus();
  if (next.length === highlights.length) return;
  highlights = next;
  showHighlights();
  saveSettings();
  if (instance) instance.highlight(highlights);
  else render();
}

showHighlights();
document.querySelector('#highlight-form').onsubmit = event => {
  event.preventDefault();
  changeHighlights(normalizeTerms([...highlights, termInput.value]));
};

input.oninput = () => {
  preview.textContent = '';
  try {
    const source = sourceFor(input.value);
    if (source.api) preview.textContent = source.label;
  } catch {
    // Wait until submission to flag an incomplete URL.
  }
};

document.querySelector('#add').onsubmit = event => {
  event.preventDefault();
  let source;
  try {
    source = sourceFor(input.value);
  } catch (error) {
    preview.textContent = error.message;
    return;
  }
  if (sources.some(entry => entry.url === source.url)) {
    preview.textContent = 'This feed is already active.';
    return;
  }
  input.value = '';
  preview.textContent = '';
  addSource(source);
};

const nav = document.querySelector('nav');
let anchor;
let scrolling = false;
let touching = false;
let quiet;
let deferred = false;
const pendingArrivals = new Set();
let scoreTime = Date.now();
let baseline = false;

// Ignore animation transforms when measuring the final resting position.
function topOf(link) {
  if (getComputedStyle(link).transform === 'none') return link.getBoundingClientRect().top;
  return link.offsetParent.getBoundingClientRect().top + link.offsetTop;
}

function remember() {
  anchor = null;
  if (scrollY <= 0) return;
  const edge = nav.getBoundingClientRect().bottom;
  const links = [...main.querySelectorAll('a')];
  const first = links.findIndex(link => topOf(link) + link.offsetHeight > edge);
  if (first >= 0) anchor = { top: topOf(links[first]), urls: links.slice(first).map(a => a.href) };
}

function restore() {
  if (!anchor) return;
  const links = new Map([...main.querySelectorAll('a')].map(a => [a.href, a]));
  const link = links.get(anchor.urls.find(url => links.has(url)));
  if (link) {
    const edge = nav.getBoundingClientRect().bottom;
    const top = anchor.top + link.offsetHeight <= edge ? edge : anchor.top;
    scrollBy(0, topOf(link) - top);
  }
  remember();
}

function waitForScroll() {
  if (!scrolling || touching) return;
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    scrolling = false;
    if (deferred && !paused) update();
    document.dispatchEvent(new Event('readingchange'));
  }, 150);
}

document.addEventListener('touchstart', event => {
  if (!main.contains(event.target)) return;
  clearTimeout(quiet);
  touching = scrolling = true;
  document.dispatchEvent(new Event('readingchange'));
}, { passive: true });
for (const type of ['touchend', 'touchcancel']) {
  document.addEventListener(type, event => {
    touching = !!event.touches.length;
    waitForScroll();
  });
}
window.addEventListener('scroll', () => {
  remember();
  waitForScroll();
});
document.addEventListener('layoutchange', restore);

let frame;
const activity = createActivity();
const refreshed = new Set();
let ranked = [];
let selected = [];
let displayed = [];
let instance;
let selection = 0;

const colors = ['#ff9082', '#faca66', '#5bdbc4', '#aa9afa', '#ffa6df', '#77cafc', '#a4ec86', '#fcad74'];

function model(id, arrivals = new Set()) {
  const sort = currentSort(id);
  const stories = orderStories(displayed, sort, keysFor(id));
  const snapshot = activity.snapshot(Date.now());
  if (!arrivals.size) snapshot.ink = false;
  return { stories, sort, arrivals, baseline, activity: snapshot, sampleActivity: () => activity.snapshot(Date.now()),
    history: id === 'pulse' ? activity.history() : undefined,
    highlights, motion: motion.value,
    fps: Number(fps.value), photos: photos.checked };
}

function render(arrivals) {
  remember();
  if (instance) instance.update(model(active, arrivals));
  else {
    const old = new Map([...main.querySelectorAll('a')].map(link => [link.href, link]));
    const focus = document.activeElement;
    main.replaceChildren(...displayed.map(story => {
      const link = article(story, old.get(story.url));
      applyHighlight(link, story, matchRanges(story.title, highlights));
      return link;
    }));
    if (main.contains(focus)) focus.focus({ preventScroll: true });
  }
  restore();
}

let active;
let handoff;
let viewError = '';
let queue;
let switching = false;
let autoLoading = false;
const countdownForView = countdown(() => {
  if (queue[0] === active) queue.shift();
  if (!queue.length) queue = round(views, active, false);
  switchView(queue[0], 'shuffle');
});

function syncShuffle(reset = false) {
  const held = !shuffleSeconds || paused || document.hidden || dialog.open || scrolling ||
    instance?.reading || main.contains(document.activeElement);
  if (held && autoLoading) {
    selection++;
    switching = autoLoading = false;
  }
  countdownForView(held || switching, reset ? shuffleSeconds : undefined);
}

for (const event of ['readingchange', 'visibilitychange', 'focusin', 'focusout']) {
  document.addEventListener(event, () => syncShuffle());
}

function settle() {
  if (!handoff) return;
  handoff.destroy();
  handoff = null;
  if (!paused) update();
}

async function switchView(id, reason = 'manual') {
  const automatic = reason === 'shuffle';
  const ticket = ++selection;
  switching = true;
  autoLoading = automatic;
  syncShuffle();
  settle();
  try {
    await showView(id, reason === 'manual', ticket);
  } finally {
    if (ticket === selection) {
      switching = autoLoading = false;
      if (automatic) queue.shift();
      else queue = round(views, active ?? view, true);
      syncShuffle(true);
    }
  }
}

function saveView(id) {
  history.replaceState(null, '', '#' + id);
  if (view === id) return;
  view = id;
  saveSettings();
}

async function showView(id, manual, ticket) {
  if (id === active) {
    if (manual) saveView(id);
    return;
  }
  const destination = views.find(item => item.id === id);
  const next = document.createElement('main');
  let incoming;
  try {
    const module = await destination.load();
    if (ticket !== selection) return;
    autoLoading = false;
    incoming = module.mount(next);
    incoming.update(model(id));
    if (paused) incoming.pause();
  } catch {
    incoming?.destroy();
    if (ticket !== selection) return;
    showControls(active ?? view);
    viewError = destination.label + ' unavailable';
    updateStatus();
    return;
  }

  remember();
  const focus = main.querySelector('a:focus')?.href;
  if (active && !paused && motion.value !== 'still') {
    handoff = transition(main, next, motion.value);
  } else {
    main.replaceWith(next);
  }
  instance?.destroy();
  instance = incoming;
  main = next;
  if (focus) [...main.querySelectorAll('a')].find(link => link.href === focus)?.focus({ preventScroll: true });
  restore();
  active = id;
  showControls(id);
  viewError = '';
  updateStatus();
  if (manual) saveView(id);
  if (handoff) {
    await handoff.finished.catch(() => {});
    if (ticket === selection) settle();
  }
}

function currentSort(id) {
  return id === 'pulse' ? pulseSort : sort;
}

function showControls(id) {
  picker.value = id;
  buttons.forEach(button => button.setAttribute('aria-pressed', button.value === id));
  const order = currentSort(id);
  sortButton.querySelector('span').textContent = order[0].toUpperCase() + order.slice(1);
  sortButton.ariaLabel = 'Sort by ' + order;
}

const bar = document.querySelector('#views');
const buttons = views.map(({ id, label, icon }, index) => {
  picker.add(new Option(label, id));
  const button = document.createElement('button');
  button.value = id;
  button.title = (index + 1) + ' · ' + label;
  if (icon) button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icon + '"/></svg>';
  button.append(label);
  button.onclick = () => switchView(id);
  bar.append(button);
  return button;
});
showControls(fragment() ?? view);
picker.onchange = () => switchView(picker.value);
window.addEventListener('hashchange', () => {
  const id = fragment();
  if (id) switchView(id);
});
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || dialog.open ||
      event.target.closest('button, input, select, textarea, [contenteditable]')) return;
  let index;
  if (/^[1-8]$/.test(event.key)) index = Number(event.key) - 1;
  if (event.key === 'ArrowRight') index = (picker.selectedIndex + 1) % views.length;
  if (event.key === 'ArrowLeft') index = (picker.selectedIndex + views.length - 1) % views.length;
  if (!views[index]) return;
  event.preventDefault();
  switchView(views[index].id);
});

sortButton.onclick = () => {
  const id = active ?? picker.value;
  if (id === 'pulse') pulseSort = pulseSort === 'weights' ? 'random' : 'weights';
  else sort = orders[(orders.indexOf(sort) + 1) % orders.length];
  if (currentSort(id) === 'random') keysFor(id).clear();
  showControls(id);
  saveSettings();
  render();
};
limit.oninput = () => { limitValue.value = limit.value; };
limit.onchange = () => {
  saveSettings();
  update(true);
};
motion.onchange = fps.onchange = photos.onchange = () => {
  saveSettings();
  render();
};

function suspend() {
  pendingArrivals.clear();
  activity.suspend(Date.now());
  refreshed.clear();
  for (const source of sources) {
    source.healthy = false;
    source.request?.abort();
    source.request = null;
  }
}

pause.onclick = () => {
  paused = !paused;
  syncShuffle();
  pause.ariaLabel = pause.title = paused ? 'Resume' : 'Pause';
  pause.querySelector('path').setAttribute('d', paused ? 'M6 4l13 8-13 8Z' : 'M8 5v14M16 5v14');
  if (paused) {
    cancelAnimationFrame(frame);
    frame = null;
    settle();
    instance?.pause();
    suspend();
  } else {
    scoreTime = Date.now();
    instance?.resume();
    update();
    refresh();
  }
};

function update(edited = false) {
  cancelAnimationFrame(frame);
  frame = null;
  updateStatus();
  if ((paused && !edited) || document.hidden) return;
  const now = Date.now();
  selected = rankFeeds(sources, selected, scoreTime, limit.valueAsNumber);
  ranked = rankStories(selected, ranked);
  if (!paused) {
    for (const url of activity.observe(ranked, refreshed, now)) pendingArrivals.add(url);
  }
  refreshed.clear();
  if (handoff || scrolling || (dialog.open && !edited && !baseline)) {
    deferred = true;
    return;
  }
  deferred = false;
  displayed = ranked.map(story => ({ ...story, color: colors[story.feedIndex % colors.length] }));
  const arrivals = new Set(displayed.filter(s => pendingArrivals.has(s.url)).map(s => s.url));
  pendingArrivals.clear();
  render(arrivals);
  baseline = false;
}

function updateStatus() {
  const errors = sources.filter(source => source.error);
  status.textContent = viewError || (!sources.length ? 'No sources selected. Add a feed.' :
    !navigator.onLine ? 'Offline. Waiting for a connection.' :
    errors.length > 1 ? `${errors.length} feeds unavailable` :
    errors.length ? errors[0].label + ' unavailable' : '');
}

async function poll(source) {
  if (paused || document.hidden || source.request || Date.now() < Math.max(source.publisherAt, source.retryAt)) return;
  const request = new AbortController();
  source.request = request;
  const timer = setTimeout(() => request.abort(), 15000);
  try {
    const feed = await readFeed(source, request.signal, source.proxied ? template : undefined);
    if (source.request !== request) return;
    if (!source.category) source.label = feed.title;
    if (source.healthy) {
      refreshed.add(source.url);
      const previous = new Set(source.stories.map(story => story.url));
      for (const story of feed.stories) story.alreadyListed = previous.has(story.url);
    }
    if (!source.healthy) baseline = true;
    source.healthy = true;
    source.stories = feed.stories;
    source.publisherAt = feed.nextAt;
    source.error = '';
    source.delay = 0;
  } catch (error) {
    if (source.request !== request) return;
    source.healthy = false;
    source.error = request.signal.aborted ? 'Timed out' : error instanceof TypeError ?
      'Network error. Cross-origin reads may be blocked.' : error.message;
    if (source.proxied) source.error = 'Proxy: ' + source.error;
    source.delay = Math.min(300000, (source.delay || interval) * 2);
    source.publisherAt = error.nextAt ?? 0;
    source.retryAt = Date.now() + source.delay;
  } finally {
    clearTimeout(timer);
    if (source.request === request) {
      source.request = null;
      if (dialog.open) updateRow(source);
      frame ??= requestAnimationFrame(() => update());
    }
  }
}

function refresh() {
  for (const source of sources) poll(source);
}

refresh();
setInterval(() => {
  if (!paused && !document.hidden) {
    scoreTime = Date.now();
    update();
  }
}, 60000);
let polling = setInterval(refresh, interval);
update();
switchView(picker.value, 'initial');
window.addEventListener('offline', updateStatus);
window.addEventListener('online', updateStatus);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else if (!paused) {
    scoreTime = Date.now();
    update();
    refresh();
  }
});
