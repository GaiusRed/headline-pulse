import { sections } from './index.js';

export function mount(container) {
  return sections(container, 'broadsheet', ({ list, previous, links, old, animate }) => {
    if (!animate || !links.length || previous[0].url === links[0].href) return;
    const copy = document.createElement('div');
    copy.className = 'outgoing';
    copy.ariaHidden = 'true';
    copy.inert = true;
    copy.append(...old.get(previous[0].url).cloneNode(true).children);
    list.append(copy);
    links[0].animate({ opacity: [0, 1] }, 350);
    const fade = copy.animate({ opacity: [1, 0] }, 350);
    fade.onfinish = () => copy.remove();
    return () => {
      fade.cancel();
      copy.remove();
    };
  });
}
