import { createMotion } from './motion.js';
import { article } from './index.js';

function unchanged(previous, model) {
  const fields = ['url', 'title', 'publisher', 'feedUrl', 'feedIndex', 'rank', 'power', 'color', 'imageUrl'];
  return previous.sort === model.sort && previous.photos === model.photos &&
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
  let links = new Map();
  let mounted;
  let current;
  let pending;
  let paused = false;
  let hovered;
  let scene;
  const motion = createMotion(container, reading);

  function reading() {
    return hovered || container.querySelector('a:focus-visible');
  }

  function render(model, resize = false) {
    const before = new Map();
    if (!resize && !paused && container.dataset.motion !== 'still') {
      for (const [url, link] of links) before.set(url, link.getBoundingClientRect());
    }
    mounted?.abort();
    mounted = new AbortController();
    current = model;
    container.dataset.sort = model.sort;
    const width = container.clientWidth || document.querySelector('main').clientWidth;
    const height = innerHeight - (document.querySelector('nav')?.offsetHeight ?? 0);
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
      scene = layout({ ...model, touch, measure }, width, height);
    } finally {
      probe.remove();
    }
    container.style.height = scene.height + 'px';
    svg.innerHTML = scene.art ?? '';
    const stories = new Map(model.stories.map(story => [story.url, story]));
    const next = new Map();
    const focus = container.querySelector('a:focus');
    for (const box of scene.boxes) {
      const story = stories.get(box.url);
      const link = article(story, links.get(box.url));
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
    container.replaceChildren(svg, canvas, ...links.values());
    if (focus?.isConnected) focus.focus({ preventScroll: true });
    scene.setup?.(container, mounted.signal);
    scene.point?.(reading()?.href ?? null);
    motion.update(model, scene, canvas);
    if (before.size) motion.move(links, before);
  }

  function update(model) {
    if (current && !model.arrivals.size && unchanged(current, model)) {
      pending = null;
      if (current.arrivals.size) {
        for (const link of links.values()) link.classList.remove('arrival');
      }
      current = model;
      scene.activity?.(model.activity);
      motion.configure(model);
      motion.refresh();
      return;
    }
    if (current && reading() && current.sort === model.sort && current.photos === model.photos) {
      if (pending) {
        for (const story of model.stories) {
          if (pending.arrivals.has(story.url)) model.arrivals.add(story.url);
        }
      }
      pending = model;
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
    if (event.type === 'pointerover') hovered = event.target.closest('a');
    if (event.type === 'pointerout') hovered = event.relatedTarget?.closest?.('.surface a');
    queueMicrotask(() => {
      if (listeners.signal.aborted) return;
      scene?.point?.(reading()?.href ?? null);
      motion.refresh();
      flush();
      document.dispatchEvent(new Event('readingchange'));
    });
  }

  for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout']) {
    container.addEventListener(type, point, { signal: listeners.signal });
  }
  window.addEventListener('resize', () => {
    if (current) render({ ...current, arrivals: new Set(), activity: { ...current.activity, ink: false } }, true);
    container.dispatchEvent(new Event('layoutchange', { bubbles: true }));
  }, { signal: listeners.signal });

  return {
    update,
    get reading() { return !!reading(); },
    pause() { paused = true; pending = null; motion.pause(); },
    resume() { paused = false; motion.resume(); flush(); },
    destroy() {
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
