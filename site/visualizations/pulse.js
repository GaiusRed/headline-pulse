import { sections } from './index.js';

export function mount(container) {
  return sections(container, 'pulse', ({ list, links, animate, changed, arrivals, before, old }) => {
    if (!changed || !animate) return;
    for (const link of links) {
      const prior = before.get(link.href);
      old.delete(link.href);
      const dy = prior ? prior.top - link.getBoundingClientRect().top : 12;
      if (dy) link.animate([
        { transform: `translateY(${dy}px)`, opacity: prior ? 1 : 0 },
        { transform: 'none', opacity: 1 },
      ], { duration: 400, easing: 'ease-out' });
    }
    for (const link of old.values()) {
      const copy = document.createElement('div');
      copy.className = 'outgoing';
      copy.inert = true;
      copy.ariaHidden = 'true';
      copy.style.top = before.get(link.href).top - list.getBoundingClientRect().top + 'px';
      copy.append(...link.children);
      list.append(copy);
      copy.animate({ opacity: [1, 0] }, { duration: 180 }).onfinish = () => copy.remove();
    }
    if (!arrivals.length) return;
    const ripple = document.createElement('i');
    ripple.ariaHidden = 'true';
    list.append(ripple);
    const motion = ripple.animate(
      { transform: [`translateY(${list.offsetHeight}px)`, 'translateY(-80px)'] },
      { duration: 300 }
    );
    motion.onfinish = () => ripple.remove();
    return () => {
      motion.cancel();
      ripple.remove();
    };
  });
}
