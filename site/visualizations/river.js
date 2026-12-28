import { sections } from './index.js';

export function mount(container) {
  return sections(container, 'river', ({ list, links, animate, changed, before }) => {
    if (!changed || !animate) return;
    for (const link of links) {
      const prior = before.get(link.href);
      const { left, top } = link.getBoundingClientRect();
      const dx = prior?.top === top ? prior.left - left : -12;
      if (dx) link.animate([
        { transform: `translateX(${dx}px)`, opacity: prior?.top === top ? 1 : 0 },
        { transform: 'none', opacity: 1 },
      ], { duration: 400, easing: 'ease-out' });
    }
    list.animate({ backgroundPositionX: ['-30%', '130%'] }, { duration: 500 });
  });
}
