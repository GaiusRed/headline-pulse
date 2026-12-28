import { defaults, readFeed, sourceFor } from './feeds.js';
import { views, article } from './visualizations/index.js';

const dialog = document.querySelector('dialog');
const warning = document.querySelector('#warning');
const intervalPicker = document.querySelector('#interval');
const input = document.querySelector('#url');
const preview = document.querySelector('#preview');
const proxyInput = document.querySelector('#proxy');
const proxyError = document.querySelector('#proxy-error');
const list = document.querySelector('#sources');
const main = document.querySelector('main');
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
let view = views.find(item => item.id === saved.view)?.id ?? views[0].id;
let paused = false;

function activeSource(source) {
  return { ...source, stories: [], publisherAt: 0, retryAt: 0, delay: 0 };
}

function saveSettings() {
  try {
    localStorage.setItem('headline-pulse', JSON.stringify({
      sources: sources.map(source => source.url), interval, view,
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
  proxyInput.value = template;
  proxyError.textContent = '';
  showSources();
  dialog.showModal();
};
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

let frame;
let displayed = [];
let instance;
let selection = 0;

function render() {
  if (instance) instance.update(displayed);
  else main.replaceChildren(...displayed.map(article));
}

async function loadView() {
  const ticket = ++selection;
  if (instance) {
    instance.destroy();
    instance = null;
    render();
  }
  if (!window.anime?.animate) return;
  try {
    const module = await views.find(item => item.id === view).load();
    if (ticket !== selection) return;
    instance = module.mount(main);
    render();
    if (paused) instance.pause();
  } catch {
    if (ticket !== selection) return;
    instance?.destroy();
    instance = null;
    render();
  }
}

for (const { id, label } of views) picker.add(new Option(label, id));
picker.value = view;
picker.onchange = () => {
  view = picker.value;
  saveSettings();
  loadView();
};

pause.onclick = () => {
  paused = !paused;
  pause.ariaLabel = pause.title = paused ? 'Resume' : 'Pause';
  pause.querySelector('path').setAttribute('d', paused ? 'M6 4l13 8-13 8Z' : 'M8 5v14M16 5v14');
  if (paused) {
    instance?.pause();
    for (const source of sources) {
      source.request?.abort();
      source.request = null;
    }
  } else {
    instance?.resume();
    refresh();
  }
};

const controls = document.querySelector('nav');
let hideTimer;
function reveal() {
  controls.classList.remove('idle');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => controls.classList.add('idle'), 3500);
}
window.addEventListener('pointermove', reveal);
window.addEventListener('pointerdown', reveal);
reveal();

function update() {
  frame = null;
  const errors = sources.filter(source => source.error);
  status.textContent = !sources.length ? 'No sources selected. Add a feed.' :
    !navigator.onLine ? 'Offline. Waiting for a connection.' :
    errors.length > 1 ? `${errors.length} feeds unavailable` :
    errors.length ? errors[0].label + ' unavailable' : '';
  const stories = sources.flatMap(source => source.stories);
  stories.sort((a, b) => (b.publishedAt ?? -Infinity) - (a.publishedAt ?? -Infinity));
  const unique = new Map();
  for (const story of stories) {
    if (!unique.has(story.url)) unique.set(story.url, story);
  }
  const ordered = [...unique.values()];
  if (ordered.length === displayed.length && ordered.every((story, i) =>
    story.url === displayed[i].url && story.title === displayed[i].title)) return;
  displayed = ordered;
  render();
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
let polling = setInterval(refresh, interval);
update();
if (window.anime) loadView();
else document.querySelector('script[async]').addEventListener('load', loadView, { once: true });
window.addEventListener('offline', update);
window.addEventListener('online', update);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
