const icons = {
  geode: 'M2 6 9 2 18 5 22 16 13 22 3 18Z M9 2 8 12 3 18 M8 12 16 14 18 5 M16 14 13 22',
  cutout: 'M2 19 8 4l6 15 M4 14h8 M15 4h7 M18 4v15',
  pinboard: 'M4 6 19 3 22 18 7 21Z M11 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M10 13 17 12',
  warp: 'M1 1 8 8 M16 8 23 1 M16 16 23 23 M1 23 8 16 M8 8H16V16H8Z',
  blueprint: 'M3 3H21V21H3Z M9 3V13H3 M9 8H16 M15 21V14H21',
  neon: 'M2 20V9H8V20 M8 13H15V20 M15 20V4H22V20 M18 8H19 M18 12H19',
  pulse: 'M1 12h5l3-9 5 18 3-9h6',
  kraken: 'M7 12C1 -1 23 -1 17 12 M8 11Q6 18 2 15 M10 12Q10 22 5 20 M14 12Q14 22 19 20 M16 11Q18 18 22 15 M9 9h1 M14 9h1',
};

export const views = ['Geode', 'Cutout', 'Pinboard', 'Warp', 'Blueprint', 'Neon', 'Pulse', 'Kraken'].map(label => {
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
  return { id, label, icon: icons[id], load };
});

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let motionSupported = !!Element.prototype.animate;

export function transition(main, next, motion = 'normal') {
  if (!motionSupported || reduced.matches || !window.anime?.animate) {
    main.replaceWith(next);
    return;
  }
  const layer = document.createElement('div');
  layer.className = 'departing ' + main.className;
  layer.inert = true;
  layer.ariaHidden = 'true';
  layer.style.top = main.getBoundingClientRect().top + 'px';
  layer.style.height = main.offsetHeight + 'px';
  if (motion !== 'subtle') {
    if (main.matches('.blueprint') && next.matches('.neon')) layer.dataset.motif = 'tube';
    if (main.matches('.warp') && next.matches('.kraken')) layer.dataset.motif = 'plankton';
  }
  const before = new Map();
  for (const link of main.querySelectorAll('a')) {
    before.set(link.href, link.firstChild.getBoundingClientRect());
    link.removeAttribute('href');
  }
  layer.append(...main.children);
  main.replaceWith(next, layer);
  const timing = { duration: motion === 'subtle' ? 180 : 450, easing: 'ease-in-out' };
  const motions = [];
  function destroy() {
    layer.remove();
    for (const motion of motions) motion.cancel();
  }
  try {
    if (layer.dataset.motif) {
      const tube = layer.dataset.motif === 'tube';
      for (const rect of before.values()) {
        if (rect.bottom < 0 || rect.top > innerHeight) continue;
        const mark = document.createElement('i');
        mark.className = 'bridge';
        mark.style.left = rect.left + 'px';
        mark.style.top = rect.top + 'px';
        if (tube) mark.style.width = rect.width + 'px';
        layer.append(mark);
        motions.push(mark.animate(tube ? { scale: ['0 1', '1 1'] } :
          { translate: ['0 0', '10px -28px'], scale: [0.5, 2] }, timing));
      }
    }
    for (const link of next.querySelectorAll('a')) {
      if (motion === 'subtle') break;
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
    link.querySelector('.publisher').textContent = story.feedUrl === 'https://news.ycombinator.com/' ?
      story.publisher.replace(/ via Hacker News$/, '') : story.publisher;
  }
  return link;
}

export function renderTitle(element, title, ranges = []) {
  let offset = 0;
  element.replaceChildren();
  for (const [start, end] of ranges) {
    const mark = document.createElement('mark');
    mark.textContent = title.slice(start, end);
    element.append(title.slice(offset, start), mark);
    offset = end;
  }
  element.append(title.slice(offset));
}

export function applyHighlight(link, story, ranges = []) {
  const matched = ranges.length > 0;
  if (!matched && !link.hasAttribute('data-highlighted')) return;
  link.toggleAttribute('data-highlighted', matched);
  link.ariaDescription = matched ? story.publisher + ' · Highlighted' : story.publisher;
  renderTitle(link.querySelector('.title'), story.title, ranges);
}
