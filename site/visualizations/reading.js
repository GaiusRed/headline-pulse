import { renderTitle } from './index.js';

export function mountReading(container, signal) {
  const panel = document.createElement('div');
  panel.className = 'reading-panel ' + container.className.replace('surface', '').trim();
  panel.ariaHidden = 'true';
  panel.tabIndex = -1;
  const title = document.createElement('div');
  const publisher = document.createElement('small');
  panel.append(title, publisher);
  let anchor, held, dismissed;

  function hide() {
    anchor = held = dismissed = null;
    panel.remove();
  }

  function position() {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const top = document.querySelector('nav')?.getBoundingClientRect().bottom ?? 0;
    const above = rect.top - top;
    const below = innerHeight - rect.bottom;
    panel.hidden = rect.bottom <= top || rect.top >= innerHeight;
    if (panel.hidden) return;
    panel.style.maxHeight = Math.floor(Math.max(above, below)) + 'px';
    const center = rect.left + (rect.width - panel.offsetWidth) / 2;
    const right = document.documentElement.clientWidth - panel.offsetWidth;
    panel.style.left = Math.max(0, Math.min(center, right)) + 'px';
    panel.style.top = (above > below ? rect.top - panel.offsetHeight : rect.bottom) + 'px';
  }

  function show(link, ranges) {
    if (link === dismissed) return;
    if (matchMedia('(pointer: coarse)').matches) return hide();
    if (![...link.querySelectorAll('.title, .publisher')].some(line =>
      line.scrollHeight > line.clientHeight || line.scrollWidth > line.clientWidth)) return hide();
    if (link !== anchor) {
      hide();
      anchor = link;
      document.body.append(panel);
      panel.scrollTop = 0;
    }
    const style = getComputedStyle(link.querySelector('.title'));
    title.style.fontFamily = style.fontFamily;
    title.style.fontStyle = style.fontStyle;
    panel.style.borderColor = link.style.getPropertyValue('--tone');
    renderTitle(title, link.ariaLabel, ranges);
    publisher.textContent = link.querySelector('.publisher').textContent;
    position();
  }

  function release() {
    held = null;
    container.dispatchEvent(new Event('panelleave'));
  }

  container.addEventListener('pointerout', event => {
    if (panel.contains(event.relatedTarget)) held = anchor;
  }, { signal });
  panel.addEventListener('pointerenter', () => { held = anchor; });
  panel.addEventListener('pointerleave', release);
  document.addEventListener('keydown', event => {
    if (!anchor || panel.hidden) return;
    if (event.key === 'Escape') {
      const link = anchor;
      hide();
      dismissed = link;
      release();
    } else if (event.target === anchor && panel.scrollHeight > panel.clientHeight) {
      const step = { ArrowDown: 40, ArrowUp: -40, PageDown: panel.clientHeight, PageUp: -panel.clientHeight }[event.key];
      if (step) {
        event.preventDefault();
        panel.scrollTop += step;
      }
    }
  }, { signal });
  window.addEventListener('scroll', position, { signal });
  signal.addEventListener('abort', hide);
  return { show, hide, get held() { return held; } };
}
