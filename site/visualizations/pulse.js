import { article, fit, reduced } from './index.js';

function wave(width, height, points) {
  const [lead] = points;
  const nodes = [[lead[0] * .45, -20], ...points, [lead[0] * .35, height + 35]];
  let paths = '';
  for (let i = 0; i < 10; i++) {
    let path = '';
    nodes.forEach(([x, y], j) => {
      const left = x * (1 - i * .068);
      const top = y - i * (j % 2 ? 4 : -3);
      if (!j) path = 'M' + left + ' ' + top;
      else {
        const mid = (y + nodes[j - 1][1]) / 2;
        path += ` S${left} ${mid} ${left} ${top}`;
      }
    });
    paths += `<path d="${path}" stroke="url(#signal)" stroke-width="${i ? 2 : 3.5}" opacity="${i ? .38 - i * .035 : 1}"/>`;
  }
  const markers = points.map(([x, y], i) => `
    <g transform="translate(${x} ${y})" class="${i ? 'dot' : 'crest'}">
      <line x2="${width * .04}" stroke="currentColor" opacity=".55"/>
      <circle r="${i ? 4 : 8}"/>
    </g>`).join('');
  return `<svg aria-hidden="true">
    <linearGradient id="signal" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-200" y2="0">
      <stop stop-color="#9d9998"/><stop offset=".5" stop-color="#ff7963"/><stop offset="1" stop-color="#9d9998"/>
    </linearGradient>
    <g fill="none" stroke-dasharray=".1 10" stroke-linecap="round">${paths}</g>
    ${markers}</svg>`;
}

export function mount(container) {
  container.className = 'pulse';
  container.replaceChildren();
  let stories = [];
  let pending;
  let paused = false;
  let ripple;
  const animations = () => container.getAnimations({ subtree: true });

  function layout(animate = false) {
    ripple?.cancel();
    animations().forEach(animation => animation.cancel());
    container.querySelector('svg')?.remove();
    container.querySelector('.outgoing')?.remove();
    const old = new Map([...container.querySelectorAll('a')].map(link => [link.href, link]));
    const focused = container.querySelector('a:focus');
    const focusIndex = [...old.values()].indexOf(focused);
    const bottom = container.lastElementChild;
    const bottomFont = bottom && getComputedStyle(bottom).font;
    const width = container.clientWidth;
    const height = container.clientHeight;
    const margin = width < 650 ? width * .073 : width * .224;
    const gap = Math.max(16, height * .041);
    const points = [];
    let top = Math.max(74, height * .19);
    for (const [i, story] of stories.entries()) {
      const link = old.get(story.url) ?? article(story);
      const dx = parseFloat(link.style.left);
      const dy = parseFloat(link.style.top);
      const x = margin * (i ? .57 + .17 * Math.cos(i * 2.2) + .16 / i : 1);
      link.style.left = (x + width * .055) + 'px';
      if (link.textContent !== story.title) link.textContent = story.title;
      if (link !== container.children[i]) container.insertBefore(link, container.children[i] ?? null);
      if (!i) fit(link, height - 100);
      else link.style.fontSize = '';
      const h = link.offsetHeight;
      if (!i) top = Math.max(72, Math.min(top, height - h - 28));
      if (i && i > focusIndex && top + h > height - 20) {
        link.remove();
        break;
      }
      link.style.top = top + 'px';
      points.push([x, top + h / 2]);
      if (animate) {
        const from = old.has(story.url) ?
          { transform: `translate(${dx - link.offsetLeft}px,${dy - link.offsetTop}px)` } :
          { transform: 'translateY(15px)', opacity: 0 };
        link.animate([from, { transform: 'none', opacity: 1 }], {
          duration: 500, delay: Math.min(400, i * 40), easing: 'cubic-bezier(.22, .8, .3, 1)', fill: 'backwards',
        });
      }
      top += h + gap;
    }
    while (container.children.length > points.length) container.lastElementChild.remove();
    container.style.overflow = focused && top - gap > height - 20 ? 'hidden' : '';
    if (container.style.overflow) focused.scrollIntoView({ block: 'nearest' });
    if (!points.length) return;
    container.insertAdjacentHTML('afterbegin', wave(width, height, points));
    if (animate) {
      if (bottom && !bottom.isConnected && stories.some(story => story.url === bottom.href)) {
        const copy = document.createElement('span');
        copy.className = 'outgoing';
        copy.inert = true;
        copy.textContent = bottom.textContent;
        copy.style.cssText = bottom.style.cssText;
        copy.style.font = bottomFont;
        container.append(copy);
        copy.animate({ opacity: [1, 0], transform: ['none', 'translateY(30px)'] },
          { duration: 240 }).onfinish = () => copy.remove();
      }
      ripple = anime.animate(container.querySelector('#signal'), {
        y1: [height, -200], y2: [height + 200, 0], duration: 300, ease: 'linear',
      });
    }
  }

  function update(next) {
    if (container.querySelector('a:hover, a:focus')) {
      pending = next;
      return;
    }
    const visible = [...container.querySelectorAll('a')];
    const unchanged = visible.length && visible.length < stories.length &&
      visible.every((link, i) => link.href === next[i]?.url && link.textContent === next[i].title);
    stories = next;
    pending = null;
    if (!unchanged) layout(!paused && visible.length > 0 && !reduced.matches);
  }

  function flush(event) {
    if (event?.type === 'focusout' && container.contains(event.relatedTarget)) return;
    if (container.style.overflow && !container.querySelector('a:focus')) layout();
    if (pending) update(pending);
  }

  const resize = new ResizeObserver(() => layout());
  resize.observe(container);
  container.addEventListener('pointerout', flush);
  container.addEventListener('focusout', flush);
  return {
    update,
    pause() {
      paused = true;
      ripple?.pause();
      animations().forEach(animation => animation.pause());
    },
    resume() {
      paused = false;
      ripple?.resume();
      animations().forEach(animation => animation.play());
      flush();
    },
    destroy() {
      ripple?.cancel();
      animations().forEach(animation => animation.cancel());
      resize.disconnect();
      container.style.overflow = '';
      container.removeEventListener('pointerout', flush);
      container.removeEventListener('focusout', flush);
      container.className = '';
      container.replaceChildren();
    },
  };
}
