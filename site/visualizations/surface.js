import { mountReading } from './reading.js';
import { createMotion } from './motion.js';
import { article, applyHighlight } from './index.js';
import { matchRanges } from '../highlights.js';

function unchanged(previous, model) {
  const fields = ['url', 'title', 'publisher', 'feedUrl', 'feedIndex', 'rank', 'power', 'color', 'imageUrl', 'publishedAt'];
  return previous.sort === model.sort && previous.photos === model.photos && previous.density === model.density &&
    previous.stories.length === model.stories.length && model.stories.every((story, i) =>
      fields.every(key => story[key] === previous.stories[i][key]));
}

export function mountSurface(container, layout) {
  container.classList.add('surface');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const canvas = document.createElement('canvas');
  svg.setAttribute('aria-hidden', 'true');
  canvas.ariaHidden = 'true';
  const listeners = new AbortController();
  const matches = new Map();
  let links = new Map();
  let mounted;
  let current;
  let pending;
  let paused = false;
  let hovered;
  let keyboard;
  let scene, width;
  const panel = mountReading(container, listeners.signal);
  const motion = createMotion(container, reading);

  function reading() {
    return keyboard || hovered || panel.held || container.querySelector('a:focus');
  }

  function read() {
    const link = reading();
    if (link && container.contains(link)) panel.show(link, matches.get(link.getAttribute('href')));
    else panel.hide();
    scene?.point?.(link?.href ?? null);
  }

  function match(story, terms) {
    const ranges = matchRanges(story.title, terms);
    if (ranges.length) matches.set(story.url, ranges);
    else matches.delete(story.url);
  }

  function highlight(highlights) {
    if (pending) pending = { ...pending, highlights };
    if (!current || current.highlights === highlights) return;
    current = { ...current, highlights };
    for (const story of current.stories) {
      const link = links.get(story.url);
      if (!link) continue;
      match(story, highlights);
      applyHighlight(link, story, matches.get(story.url));
    }
    read();
    motion.refresh();
  }

  function render(model, resize = false) {
    const before = new Map();
    if (!resize && !paused && container.dataset.motion !== 'still') {
      for (const [url, link] of links) before.set(url, link.getBoundingClientRect());
    }
    mounted?.abort();
    mounted = new AbortController();
    const stories = new Map(model.stories.map(story => [story.url, story]));
    for (const url of matches.keys()) {
      if (!stories.has(url)) matches.delete(url);
    }
    for (const story of stories.values()) {
      if (current?.highlights !== model.highlights || links.get(story.url)?.ariaLabel !== story.title) {
        match(story, model.highlights);
      }
    }
    current = model;
    container.dataset.sort = model.sort;
    width = container.clientWidth || document.querySelector('main').clientWidth;
    const toolbar = document.querySelector('nav')?.offsetHeight ?? 0;
    const bottom = parseFloat(getComputedStyle(document.body).paddingBottom);
    const height = Math.max(44, document.documentElement.clientHeight - toolbar - bottom);
    const touch = matchMedia('(max-width: 650px), (pointer: coarse)').matches;
    const probe = document.createElement('div');
    probe.className = 'surface measure';
    probe.style.cssText = 'position:fixed;visibility:hidden;top:0;left:0;overflow-wrap:anywhere';
    function measure(story, width, size = 14, weight = 700, family = 'Arial') {
      if (!probe.isConnected) document.body.append(probe);
      const sample = article(story);
      probe.style.width = width + 'px';
      probe.style.font = weight + ' ' + size + 'px/1.15 ' + family;
      probe.replaceChildren(...sample.children);
      return Math.ceil(probe.getBoundingClientRect().height);
    }
    try {
      scene = layout({ ...model, matches, touch, measure }, width, height);
    } finally {
      probe.remove();
    }
    container.style.height = scene.height + 'px';
    svg.innerHTML = scene.art ?? '';
    const next = new Map();
    const focus = container.querySelector('a:focus');
    for (const box of scene.boxes) {
      const story = stories.get(box.url);
      const link = article(story, links.get(box.url));
      applyHighlight(link, story, matches.get(box.url));
      link.className = box.className ?? '';
      link.classList.toggle('arrival', model.arrivals.has(box.url));
      link.dataset.rank = story.rank;
      link.dataset.power = story.power;
      link.dataset.feed = story.feedIndex;
      const size = Math.max(14, box.size ?? 14);
      link.removeAttribute('style');
      Object.assign(link.style, {
        left: box.x + 'px', top: box.y + 'px', width: box.width + 'px', height: box.height + 'px',
        fontSize: size + 'px', fontWeight: box.weight ?? '', color: box.ink ?? '',
        transform: box.angle ? 'rotate(' + box.angle + 'deg)' : '',
      });
      link.style.setProperty('--tone', story.color);
      link.style.setProperty('--lines', Math.max(1, Math.floor((box.height - 15) / (1.15 * size))));
      next.set(box.url, link);
    }
    links = next;
    for (const url of matches.keys()) {
      if (!links.has(url)) matches.delete(url);
    }
    container.replaceChildren(svg, canvas, ...links.values());
    if (focus?.isConnected) focus.focus({ preventScroll: true });
    scene.setup?.(container, mounted.signal);
    if (!container.contains(hovered)) hovered = null;
    read();
    motion.update(model, scene, canvas);
    if (before.size) motion.move(links, before);
  }

  function update(model) {
    if (current && !model.arrivals.size && !scene.stale?.() && unchanged(current, model)) {
      pending = null;
      highlight(model.highlights);
      if (current.arrivals.size) {
        for (const link of links.values()) link.classList.remove('arrival');
      }
      current = model;
      scene.activity?.(model.activity, model.history);
      motion.configure(model);
      motion.refresh();
      return;
    }
    if (current && reading() && current.sort === model.sort &&
        current.photos === model.photos && current.density === model.density) {
      if (pending) {
        for (const story of model.stories) {
          if (pending.arrivals.has(story.url)) model.arrivals.add(story.url);
        }
      }
      pending = model;
      highlight(model.highlights);
      motion.configure(model);
      return;
    }
    pending = null;
    render(model);
  }

  function flush() {
    if (!paused && pending && !reading()) update(pending);
  }

  function point(event) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    if (event.type === 'focusin') keyboard = event.target.closest('a:focus-visible');
    if (event.type === 'focusout') keyboard = null;
    // Removing the panel can fire pointerover on a different article under a stationary cursor.
    if (event.type === 'pointermove' || event.type === 'pointerout') {
      const target = event.type === 'pointermove' ? event.target : event.relatedTarget;
      const link = target?.closest?.('.surface a');
      if (hovered === link && !keyboard) return;
      if (event.type === 'pointermove') keyboard = null;
      // A rotated note leaves a narrow gap between the paper and its panel.
      if (target === container && hovered?.style.transform) {
        const r = hovered.getBoundingClientRect();
        if (event.clientX >= r.left && event.clientX <= r.right &&
            event.clientY >= r.top && event.clientY <= r.bottom) return;
      }
      hovered = link;
    }
    queueMicrotask(() => {
      if (listeners.signal.aborted) return;
      read();
      motion.refresh();
      flush();
      document.dispatchEvent(new Event('readingchange'));
    });
  }

  for (const type of ['pointermove', 'pointerout', 'focusin', 'focusout', 'panelleave']) {
    container.addEventListener(type, point, { signal: listeners.signal });
  }
  function resize() {
    if (current) render({ ...current, arrivals: new Set(), activity: { ...current.activity, ink: false } }, true);
    container.dispatchEvent(new Event('layoutchange', { bubbles: true }));
  }
  window.addEventListener('resize', resize, { signal: listeners.signal });
  // A classic scrollbar can change the layout width without a window resize.
  const observer = new ResizeObserver(() => {
    if (current && container.clientWidth !== width && !document.querySelector('dialog[open]')) resize();
  });
  observer.observe(container);

  return {
    update,
    highlight,
    get reading() { return !!reading(); },
    pause() { paused = true; pending = null; motion.pause(); },
    resume() { paused = false; motion.resume(); flush(); },
    destroy() {
      observer.disconnect();
      listeners.abort();
      motion.destroy();
      mounted?.abort();
      container.replaceChildren();
      container.className = '';
      delete container.dataset.sort;
      container.style.height = '';
    },
  };
}
