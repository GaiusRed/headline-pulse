import { sections } from './index.js';

const svg = 'http://www.w3.org/2000/svg';

export function mount(container) {
  return sections(container, 'constellation', ({ links, animate, changed, arrivals }) => {
    if (!changed) return;
    links.forEach((link, i) => {
      const row = [3, 4, 2, 5, 1][Math.floor(i / 2)];
      link.style.setProperty('--row', row);
      const connector = link.querySelector('svg') ?? document.createElementNS(svg, 'svg');
      connector.ariaHidden = 'true';
      const path = document.createElementNS(svg, 'path');
      const node = document.createElementNS(svg, 'circle');
      const dy = (3 - row) * 96;
      path.setAttribute('d', 'M6 0 C28 0 22 ' + dy + ' 36 ' + dy);
      path.setAttribute('pathLength', 1);
      node.setAttribute('cx', 6);
      node.setAttribute('r', i < 2 ? 4 : 3);
      node.style.opacity = 1 - i * .065;
      connector.replaceChildren(path, node);
      link.append(connector);
      if (animate && arrivals.includes(link)) {
        path.animate({ strokeDasharray: ['0 1', '1 1'] }, 400);
        node.animate({ r: ['2px', '6px', node.getAttribute('r') + 'px'] }, 400);
      }
    });
  });
}
