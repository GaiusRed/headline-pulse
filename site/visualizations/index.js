export const views = ['Pulse', 'Tapestry', 'Exchange', 'River', 'Constellation', 'Broadsheet'].map(label => {
  const id = label.toLowerCase();
  let retry = 0;
  async function load() {
    try {
      return await import('./' + id + '.js' + (retry ? '?retry=' + retry : ''));
    } catch (error) {
      // Browsers cache rejected module imports by URL.
      retry++;
      throw error;
    }
  }
  return { id, label, load };
});

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let motionSupported = !!Element.prototype.animate;

export function transition(main, next) {
  if (!motionSupported || reduced.matches || !window.anime?.animate) {
    main.replaceWith(next);
    return;
  }
  const layer = document.createElement('div');
  layer.className = 'departing ' + main.className;
  layer.inert = true;
  layer.ariaHidden = 'true';
  layer.style.top = main.getBoundingClientRect().top + 'px';
  const before = new Map();
  for (const link of main.querySelectorAll('a')) {
    before.set(link.href, link.firstChild.getBoundingClientRect());
    link.removeAttribute('href');
  }
  layer.append(...main.children);
  main.replaceWith(next, layer);
  const timing = { duration: 450, easing: 'ease-in-out' };
  const motions = [];
  function destroy() {
    layer.remove();
    for (const motion of motions) motion.cancel();
  }
  try {
    for (const link of next.querySelectorAll('a')) {
      const prior = before.get(link.href);
      if (!prior) continue;
      const rect = link.firstChild.getBoundingClientRect();
      const x = prior.left - rect.left;
      const y = prior.top - rect.top;
      if (Math.hypot(x, y) > 180 || !(x || y)) continue;
      motions.push(link.animate({ transform: [`translate(${x}px, ${y}px)`, 'none'] }, timing));
    }
    motions.push(window.anime.animate(layer, { opacity: [1, 0], duration: timing.duration, ease: 'inOutQuad' }));
    const fade = next.animate({ opacity: [0, 1] }, timing);
    motions.push(fade);
    return { finished: fade.finished, destroy };
  } catch {
    motionSupported = false;
    destroy();
  }
}

export function article(story, link = document.createElement('a')) {
  if (!link.hasAttribute('href')) {
    link.href = story.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const title = document.createElement('span');
    title.className = 'title';
    const publisher = document.createElement('small');
    publisher.className = 'publisher';
    link.append(title, publisher);
  }
  if (link.ariaLabel !== story.title) {
    link.ariaLabel = story.title;
    link.querySelector('.title').textContent = story.title;
  }
  if (link.ariaDescription !== story.publisher) {
    link.ariaDescription = story.publisher;
    link.querySelector('.publisher').textContent = story.publisher;
  }
  return link;
}

export function sections(container, id, layout) {
  container.className = id;
  container.replaceChildren();
  const states = new Map();
  let paused = false;
  let pending;
  let hovered;
  const animations = () => container.getAnimations?.({ subtree: true }) ?? [];

  function update(groups) {
    for (const [url, state] of states) {
      if (groups.some(group => group.url === url)) continue;
      state.cleanup?.();
      state.section.remove();
      states.delete(url);
    }
    const held = new Set([hovered, container.querySelector('a:focus-visible')?.closest('section')]);
    const reserved = new Set();
    pending = null;
    for (const { section, stories } of states.values()) {
      if (!held.has(section)) continue;
      pending = groups;
      for (const story of stories) reserved.add(story.url);
    }

    for (const group of groups) {
      if (!states.has(group.url)) {
        const section = document.createElement('section');
        const list = document.createElement('div');
        list.className = 'stories';
        section.append(document.createElement('h2'), list);
        container.append(section);
        states.set(group.url, { section, list, stories: [] });
      }
      const state = states.get(group.url);
      const { section, list, stories: previous } = state;
      if (held.has(section)) continue;
      const stories = group.stories.filter(story => !reserved.has(story.url));
      section.firstChild.textContent = group.heading;
      const changed = stories.length !== previous.length || stories.some((s, i) => s.url !== previous[i].url);
      const animate = !paused && !reduced.matches && previous.length > 0 && motionSupported;
      if (changed) {
        state.cleanup?.();
        state.cleanup = null;
      }
      const old = new Map([...list.querySelectorAll('a')].map(a => [a.href, a]));
      const before = new Map();
      if (animate && changed) {
        for (const [url, link] of old) before.set(url, link.getBoundingClientRect());
      }
      const links = stories.map(story => article(story, old.get(story.url)));
      const arrivals = links.filter(link => !old.has(link.href));
      if (changed) list.replaceChildren(...links);
      const cleanup = layout({ list, links, stories, previous, animate, changed, arrivals, before, old });
      if (cleanup) state.cleanup = cleanup;
      state.stories = stories;
    }
  }

  function flush() {
    if (!paused && pending) update(pending);
  }
  function pointer(event) {
    if (event.pointerType !== 'mouse') return;
    const target = event.type === 'pointerout' ? event.relatedTarget : event.target;
    hovered = target?.closest?.('a')?.closest('section');
    flush();
    document.dispatchEvent(new Event('readingchange'));
  }
  function blur() { queueMicrotask(flush); }
  container.addEventListener('pointerover', pointer);
  container.addEventListener('pointerout', pointer);
  container.addEventListener('focusout', blur);
  return {
    update,
    get reading() { return !!hovered || !!container.querySelector('a:focus-visible'); },
    pause() {
      paused = true;
      animations().forEach(animation => animation.pause());
    },
    resume() {
      paused = false;
      animations().forEach(animation => animation.play());
      flush();
    },
    destroy() {
      pending = null;
      container.removeEventListener('pointerover', pointer);
      container.removeEventListener('pointerout', pointer);
      container.removeEventListener('focusout', blur);
      animations().forEach(animation => animation.cancel());
      for (const state of states.values()) state.cleanup?.();
      container.className = '';
      container.replaceChildren();
    },
  };
}
