import { article, fit, reduced } from './index.js';

export function mount(container) {
  container.className = 'spotlight';
  container.replaceChildren();
  let stories = [];
  let current;
  let fresh = false;
  let timer;
  let halo;

  function sizeText() {
    const link = container.querySelector('a');
    if (link) fit(link, Math.min(container.clientWidth, container.clientHeight) * .4);
  }
  const resize = new ResizeObserver(sizeText);
  resize.observe(container);

  function show(story) {
    if (!current) {
      container.innerHTML = `<svg aria-hidden="true" viewBox="0 0 600 600">
        ${Array.from({ length: 10 }, (_, i) =>
          `<circle cx="300" cy="300" r="${221 + i * 7}" stroke-dasharray=".1 ${7 + i}" opacity="${.9 - i * .085}"/>`).join('')}
      </svg>`;
    }
    current = story;
    container.querySelector('a')?.remove();
    container.append(article(story));
    sizeText();
  }

  function resume() {
    halo?.resume();
    timer = setInterval(() => {
      if (stories.length < 2 || container.querySelector('a:hover, a:focus')) return;
      const index = stories.findIndex(story => story.url === current.url);
      show(stories[fresh ? 0 : (index + 1) % stories.length]);
      fresh = false;
      if (!reduced.matches) {
        halo = anime.animate(container.querySelector('svg'), {
          scale: [1, .9, 1], duration: 850, ease: 'inOutSine',
        });
      }
    }, 12000);
  }

  resume();
  return {
    update(next) {
      if (stories[0]?.url !== next[0]?.url) fresh = true;
      stories = next.slice(0, 10);
      const same = next.find(story => story.url === current?.url);
      if (same) {
        if (same.title !== current.title) {
          current = same;
          container.querySelector('a').textContent = same.title;
          sizeText();
        }
        return;
      }
      fresh = false;
      if (stories.length) show(stories[0]);
      else {
        halo?.cancel();
        current = null;
        container.replaceChildren();
      }
    },
    pause() {
      clearInterval(timer);
      halo?.pause();
    },
    resume,
    destroy() {
      resize.disconnect();
      clearInterval(timer);
      halo?.cancel();
      container.className = '';
      container.replaceChildren();
    },
  };
}
