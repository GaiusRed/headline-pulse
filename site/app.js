import { defaults, readFeed, sourceFor } from './feeds.js';
import { rankFeeds } from './ranking.js';
import { countdown, round } from './shuffle.js';
import { views, sections, transition } from './visualizations/index.js';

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
const pause = document.querySelector('#pause');

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('headline-pulse'));
    if (!saved) return {};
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
let view = views.find(item => item.id === saved.view)?.id ?? views[0].id;
let paused = false;

function activeSource(source) {
  return { ...source, stories: [], publisherAt: 0, retryAt: 0, delay: 0 };
}

function saveSettings() {
  try {
    localStorage.setItem('headline-pulse', JSON.stringify({
      sources: sources.map(source => source.url), interval, view, shuffleSeconds,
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
        update();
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
window.addEventListener('resize', restore);

let frame;
let displayed = [];
let instance;
let selection = 0;

function render() {
  instance ??= sections(main, '', () => {});
  remember();
  instance.update(displayed);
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
  switchView(queue[0], true);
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

async function switchView(id, automatic = false) {
  const ticket = ++selection;
  switching = true;
  autoLoading = automatic;
  syncShuffle();
  settle();
  try {
    await showView(id, automatic, ticket);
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
  if (view === id) return;
  view = id;
  saveSettings();
}

async function showView(id, automatic, ticket) {
  if (id === active) {
    if (!automatic) saveView(id);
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
    incoming.update(displayed);
    if (paused) incoming.pause();
  } catch {
    incoming?.destroy();
    if (ticket !== selection) return;
    picker.value = active ?? view;
    viewError = destination.label + ' unavailable';
    updateStatus();
    return;
  }

  remember();
  if (active && !paused) {
    handoff = transition(main, next);
  } else {
    main.replaceWith(next);
  }
  instance.destroy();
  instance = incoming;
  main = next;
  restore();
  active = picker.value = id;
  viewError = '';
  updateStatus();
  if (!automatic) saveView(id);
  if (handoff) {
    await handoff.finished.catch(() => {});
    if (ticket === selection) settle();
  }
}

for (const { id, label } of views) picker.add(new Option(label, id));
picker.value = view;
picker.onchange = () => switchView(picker.value);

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
    for (const source of sources) {
      source.request?.abort();
      source.request = null;
    }
  } else {
    instance?.resume();
    update();
    refresh();
  }
};

function update() {
  cancelAnimationFrame(frame);
  frame = null;
  updateStatus();
  if (handoff) return;
  if (scrolling && !dialog.open) {
    deferred = true;
    return;
  }
  deferred = false;
  displayed = rankFeeds(sources, displayed, Date.now());
  render();
}

function updateStatus() {
  const errors = sources.filter(source => source.error);
  status.textContent = viewError || (!sources.length ? 'No sources selected. Add a feed.' :
    !navigator.onLine ? 'Offline. Waiting for a connection.' :
    errors.length > 1 ? `${errors.length} feeds unavailable` :
    errors.length ? errors[0].label + ' unavailable' : '');
}

async function poll(source) {
  if (paused || source.request || Date.now() < Math.max(source.publisherAt, source.retryAt)) return;
  const request = new AbortController();
  source.request = request;
  const timer = setTimeout(() => request.abort(), 15000);
  try {
    const feed = await readFeed(source, request.signal, source.proxied ? template : undefined);
    if (source.request !== request) return;
    if (!source.category) source.label = feed.title;
    source.stories = feed.stories;
    source.publisherAt = feed.nextAt;
    source.error = '';
    source.delay = 0;
  } catch (error) {
    if (source.request !== request) return;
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
      frame ??= requestAnimationFrame(update);
    }
  }
}

function refresh() {
  for (const source of sources) poll(source);
}

refresh();
setInterval(() => { if (!paused) update(); }, 60000);
let polling = setInterval(refresh, interval);
update();
switchView(view);
window.addEventListener('offline', updateStatus);
window.addEventListener('online', updateStatus);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
