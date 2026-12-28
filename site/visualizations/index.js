export const views = [
  { id: 'pulse', label: 'Pulse', load: () => import('./pulse.js') },
  { id: 'tapestry', label: 'Tapestry', load: () => import('./tapestry.js') },
  { id: 'exchange', label: 'Exchange', load: () => import('./exchange.js') },
  { id: 'river', label: 'River', load: () => import('./river.js') },
  { id: 'constellation', label: 'Constellation', load: () => import('./constellation.js') },
  { id: 'broadsheet', label: 'Broadsheet', load: () => import('./broadsheet.js') },
];

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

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
  const animations = () => container.getAnimations({ subtree: true });

  function update(groups) {
    for (const [url, state] of states) {
      if (groups.some(group => group.url === url)) continue;
      state.cleanup?.();
      state.section.remove();
      states.delete(url);
    }
    const held = new Set([hovered, container.querySelector('a:focus')?.closest('section')]);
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
      const animate = !paused && !reduced.matches && previous.length > 0;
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
  }
  function blur() { queueMicrotask(flush); }
  container.addEventListener('pointerover', pointer);
  container.addEventListener('pointerout', pointer);
  container.addEventListener('focusout', blur);
  return {
    update,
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
