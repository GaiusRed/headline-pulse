import { sections } from './index.js';

export function mount(container) {
  return sections(container, 'exchange', ({ links, previous, changed, animate, before }) => {
    if (!changed || !animate) return;
    const moves = [];
    links.forEach((link, rank) => {
      const prior = previous.findIndex(story => story.url === link.href);
      if (prior === rank) return;
      if (prior < 0) {
        link.animate({ opacity: [0, 1] }, { duration: 400 });
        return;
      }
      const promoted = prior > rank;
      const arrow = document.createElement('i');
      arrow.ariaHidden = 'true';
      arrow.textContent = promoted ? '↑' : '↓';
      link.append(arrow);
      const dy = before.get(link.href).top - link.getBoundingClientRect().top;
      const motion = link.animate(promoted
        ? { transform: [`translateY(${dy}px)`, 'none'] }
        : { opacity: [1, .4, 1] }, { duration: 450, easing: 'ease-out' });
      motion.onfinish = motion.oncancel = () => arrow.remove();
      moves.push(motion);
    });
    return () => moves.forEach(move => move.cancel());
  });
}
