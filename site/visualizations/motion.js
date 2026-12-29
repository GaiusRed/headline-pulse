import { reduced } from './index.js';

const intervals = { subtle: [90, 180], normal: [40, 100], cinematic: [20, 60] };

export function createMotion(container, reading) {
  const listeners = new AbortController();
  const { signal } = listeners;
  let scene, canvas, arrival;
  const moves = new Set();
  function stopMoves() {
    for (const animation of moves) animation.cancel();
    moves.clear();
  }

  function move(links, before) {
    if (motion === 'still' || paused || document.hidden) return;
    for (const [url, link] of links) {
      const from = before.get(url);
      if (!from) continue;
      const to = link.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.hypot(dx, dy) < 1 || to.bottom < 0 || to.top > innerHeight) continue;
      try {
        const animation = link.animate({ translate: [dx + 'px ' + dy + 'px', '0 0'] },
          { duration: motion === 'subtle' ? 180 : 400, easing: 'ease-out' });
        moves.add(animation);
        animation.onfinish = () => moves.delete(animation);
      } catch {
        stopMoves();
        return;
      }
    }
  }
  let setting, motion, budget, request, last, due;
  let paused = false;
  let quality = 1;
  let slow = 0;
  let seconds = 0;
  let mountedAt = 0;
  let next, previous, event, started, busyUntil = 0;

  function schedule() {
    const [min, max] = intervals[motion];
    next = seconds + min + Math.random() * (max - min);
  }

  function events() {
    if (!scene.events?.length || motion === 'still') return;
    if (seconds < next && !event) return;
    const busy = seconds < busyUntil || reading() || document.querySelector('dialog[open], .departing');
    if (busy || seconds - started >= 6) event = undefined;
    if (seconds < next) return;
    schedule();
    if (busy || quality < 0.5) return;
    const choices = scene.events.filter(name => name !== previous);
    previous = event = choices[Math.floor(Math.random() * choices.length)] ?? scene.events[0];
    started = seconds;
  }

  function draw() {
    if (!scene?.draw || document.hidden || !container.isConnected) return;
    const before = performance.now();
    const rect = container.getBoundingClientRect();
    const top = Math.max(0, Math.floor(-rect.top));
    const bottom = Math.min(scene.height, Math.ceil(innerHeight - rect.top));
    if (top >= bottom) return;
    const scale = Math.min(devicePixelRatio, 2) * Math.max(0.5, quality);
    const width = Math.ceil(container.clientWidth * scale);
    const height = Math.ceil((bottom - top) * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.style.height = bottom - top + 'px';
    canvas.style.transform = 'translateY(' + top + 'px)';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, -top * scale);
    events();
    scene.draw(ctx, seconds, {
      quality, top, bottom, motion, event, eventTime: event ? seconds - started : 0,
      accent: motion === 'still' || quality < .5 || seconds < busyUntil ? 0 : 1 + Math.floor(seconds / 2) % 8,
      elapsed: seconds - mountedAt,
    });
    ctx.restore();
    if (motion === 'still') return;
    slow = performance.now() - before > budget ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 8) {
      slow = 0;
      quality -= 0.25;
      if (!quality) sync();
    }
  }

  function tick(now) {
    request = requestAnimationFrame(tick);
    if (now < due) return;
    seconds += (now - last) / 1000;
    last = now;
    due += (1 + Math.floor((now - due) / budget)) * budget;
    draw();
  }

  function sync() {
    container.toggleAttribute('data-paused', paused || document.hidden);
    cancelAnimationFrame(request);
    const mode = reduced.matches || !window.anime?.animate || !quality ? 'still' : setting;
    if (mode !== motion) {
      stopMoves();
      container.dataset.motion = motion = mode;
      event = undefined;
      arrival?.revert();
      arrival = null;
      if (motion !== 'still') schedule();
    }
    if (paused || document.hidden) {
      stopMoves();
      arrival?.pause();
      return;
    }
    arrival?.resume();
    last = performance.now();
    due = last + budget;
    if (scene?.draw && motion !== 'still') request = requestAnimationFrame(tick);
    draw();
  }

  function configure(model, changed = false) {
    if (setting !== model.motion || budget !== 1000 / model.fps) {
      setting = model.motion;
      budget = 1000 / model.fps;
      quality = 1;
      slow = 0;
      sync();
    } else if (changed) sync();
  }

  function update(model, layout, layer) {
    stopMoves();
    mountedAt = seconds;
    scene = layout;
    canvas = layer;
    if (model.arrivals.size) {
      event = undefined;
      busyUntil = seconds + 3;
    }
    configure(model, true);
    if (paused) draw();
    arrival?.revert();
    arrival = null;
    if (motion !== 'still' && !paused && !document.hidden && model.arrivals.size) {
      arrival = anime.animate(container.querySelectorAll('.arrival'), {
        outlineOffset: ['4px', '0px'], duration: motion === 'subtle' ? 300 : 900,
        delay: anime.stagger(6), onComplete(animation) { animation.revert(); arrival = null; },
      });
    }
    if (!container.isConnected) queueMicrotask(() => {
      if (!signal.aborted) draw();
    });
  }

  function refresh() {
    if (motion === 'still' || paused) draw();
  }

  window.addEventListener('load', sync, { once: true, signal });
  window.addEventListener('scroll', refresh, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  reduced.addEventListener('change', sync, { signal });
  return {
    update, configure, refresh, move,
    pause() { paused = true; sync(); },
    resume() { paused = false; sync(); },
    destroy() {
      stopMoves();
      listeners.abort();
      container.removeAttribute('data-paused');
      delete container.dataset.motion;
      cancelAnimationFrame(request);
      arrival?.revert();
    },
  };
}
