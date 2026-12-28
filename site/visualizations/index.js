export const views = [
  { id: 'pulse', label: 'Pulse', load: () => import('./pulse.js') },
  { id: 'spotlight', label: 'Spotlight', load: () => import('./spotlight.js') },
];

export function article(story) {
  const link = document.createElement('a');
  link.textContent = story.title;
  link.href = story.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function fit(link, maxHeight) {
  link.style.fontSize = '';
  let size = parseFloat(getComputedStyle(link).fontSize);
  while (link.offsetHeight > maxHeight && size > 16) {
    size = Math.max(16, size * .92);
    link.style.fontSize = size + 'px';
  }
}
