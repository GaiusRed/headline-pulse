import { mountSurface } from './surface.js';
import { defaults } from '../feeds.js';

const marker = new Path2D('M19 -14V-9L30 -6L11 -3L29 1L11 4L19 8V13M40 -6H36V7H40M54 -6H58V7H54');

function graph() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('role', 'img');
  svg.classList.add('history');
  function activity({ bins }, { feeds = new Map() } = {}, stories) {
    const sources = new Map();
    // Past feeds no longer own a palette slot in the current selection.
    for (const url of feeds.keys()) sources.set(url, { color: 'hsl(' + sources.size * 137 + ' 32% 65%)' });
    for (const { feedUrl, color, publisher } of stories) sources.set(feedUrl, { color, publisher });
    const observed = bins.filter(n => n !== null);
    const sum = values => values.reduce((total, n) => total + n, 0);
    const label = [`Last hour, ${sum(observed)} arrivals in ${observed.length} observed minutes`];
    for (const [url, counts] of feeds) {
      const source = defaults.find(feed => feed.url === url);
      const name = source?.api ? 'Hacker News' : source?.label ?? sources.get(url)?.publisher ?? url;
      label.push(`${name} ${sum(counts)}`);
    }
    svg.setAttribute('aria-label', label.join(', '));
    const peak = Math.max(1, ...observed);
    svg.innerHTML = '<text x="0" y="14">1h</text>';
    bins.forEach((n, i) => {
      if (n === null) return;
      let y = 17;
      function bar(height, color) {
        const rect = document.createElementNS(svg.namespaceURI, 'rect');
        rect.setAttribute('x', 20 + 4 * i);
        y -= height;
        rect.setAttribute('y', y);
        rect.setAttribute('width', 3);
        rect.setAttribute('height', height);
        if (color) rect.setAttribute('fill', color);
        svg.append(rect);
      }
      const height = 2 + 12 * n / peak;
      if (!n || !feeds.size) return bar(height);
      for (const [url, counts] of feeds) {
        if (counts[i]) bar(height * counts[i] / n, sources.get(url)?.color);
      }
    });
  }
  return { svg, activity };
}

function spark(samples = []) {
  const worst = Math.max(80, ...samples);
  let d = '';
  samples.forEach((rank, i) => {
    if (rank == null) return;
    const start = samples[i - 1] == null;
    d += (start ? 'M' : 'L') + i / 2 + ' ' + (10 + 8 * (rank - 1) / worst);
    if (start && samples[i + 1] == null) d += 'l0 0';
  });
  return d;
}

export function mount(container) {
  container.className = 'pulse';
  const history = graph();
  let priorSort;
  return mountSurface(container, (model, width, height) => {
    const { stories, measure, touch, arrivals, sort } = model;
    const previous = new Map([...container.querySelectorAll('a')].map(a => [a.href, a]));
    const minimum = { comfortable: 70, dense: 44, auto: 48 }[model.density] ?? 48;
    const capacity = Math.max(1, Math.floor((height - 20) / minimum));
    const needed = Math.ceil(stories.length / capacity);
    const preferred = Math.max(Math.floor(width / 400), needed);
    const columns = touch ? 1 : Math.max(1, Math.min(stories.length, preferred, Math.floor(width / 340)));
    const rows = Math.max(1, Math.ceil(stories.length / columns));
    const dx = width / columns;
    const rowHeight = Math.max(minimum, (height - 20) / rows);
    const maxSize = touch ? 17 : Math.max(14, (rowHeight - 15) / (2 * 1.15));
    const boxes = [];
    const art = [];
    const rails = [];
    let sparks;
    function updateHistory(snapshot, data) {
      history.activity(snapshot, data, stories);
      sparks.forEach((path, i) => path.setAttribute('d', spark(data?.ranks.get(stories[i].url))));
    }
    let bottom = height;
    for (let col = 0; col < columns; col++) {
      const x = col * dx;
      let top = 20;
      let rail = `M${x + 19} ${top}`;
      let ripple = false;
      for (const story of stories.slice(col * rows, (col + 1) * rows)) {
        const { url, power, rank } = story;
        const size = Math.min(14 + 3 * power, maxSize);
        const weight = 450 + 300 * power;
        const h = touch ? Math.max(minimum, measure(story, dx - 79, size, weight) + (minimum - 36)) : rowHeight;
        const y = top + h / 2;
        const ink = `hsl(${167 - 154 * power ** 3} 84% ${62 + power * 8}%)`;
        const amp = 2 + 12 * power;
        rail += `V${y - 11}l-3 4 3 2 ${amp} 4 -${amp * 1.46} 4 ${amp * .46} 4V${top + h}`;
        ripple ||= arrivals.has(url);
        boxes.push({ url, rank, x: x + 65, y: top, width: dx - 79, height: h, size, weight,
          ink: `hsl(212 25% ${73 + power * 25}%)` });
        const delta = previous.get(url)?.dataset.rank - rank;
        previous.delete(url);
        art.push(`<g transform="translate(${x} ${y})" fill="${ink}">
          <path d="M34 ${h / 2}h${dx - 47}" stroke="#273038"/>
          <text class="rank" x="55" y="4" ${rank > 99 ? 'textLength="18" lengthAdjust="spacingAndGlyphs"' : ''}>${String(Number(rank)).padStart(2, '0')}</text>
          <path class="spark" transform="translate(28)" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`);
        if (!model.baseline && delta && sort === priorSort) {
          art.push(`<text class="change" x="55" y="-9">${delta > 0 ? '↑' : '↓'}${Math.abs(delta)}</text>`);
        }
        art.push('</g>');
        top += h;
      }
      bottom = Math.max(bottom, top);
      art.push(`<path d="${rail}" fill="none" stroke="#365253" stroke-width="1.5"/>`);
      rails.push({ path: new Path2D(rail), ripple, top });
    }
    priorSort = sort;
    return {
      boxes, height: bottom, art: art.join(''),
      activity(snapshot, data) {
        updateHistory(snapshot, data);
        if (container.dataset.motion === 'still') {
          for (const change of container.querySelectorAll('.change')) change.remove();
        }
      },
      setup(root, signal) {
        root.append(history.svg);
        sparks = root.querySelectorAll('.spark');
        updateHistory(model.activity, model.history);
        if (model.motion === 'still') previous.clear();
        for (const link of previous.values()) {
          const echo = document.createElement('div');
          echo.className = 'echo';
          echo.inert = true;
          echo.ariaHidden = 'true';
          echo.style.cssText = link.style.cssText;
          echo.append(...link.children);
          root.append(echo);
          echo.addEventListener('animationend', () => echo.remove(), { signal });
        }
        previous.clear();
      },
      draw(ctx, time, { motion, elapsed, accent, top, bottom }) {
        for (const box of boxes) {
          const y = box.y + box.height / 2;
          if (y < top - 20 || y > bottom + 20 || !model.matches.has(box.url)) continue;
          ctx.save();
          ctx.translate(box.x - 65, y);
          ctx.fillStyle = '#0a1017';
          ctx.fillRect(9, -13, 25, 25);
          ctx.strokeStyle = accent === 1 + (box.rank - 1) % 8 ? '#ffdc83' : '#ffbd54';
          ctx.lineWidth = 2;
          ctx.lineJoin = 'round';
          ctx.stroke(marker);
          ctx.restore();
        }
        if (motion === 'still') {
          for (const echo of container.querySelectorAll('.echo')) echo.remove();
          return;
        }
        const speed = { subtle: 12, normal: 30, cinematic: 50 }[motion];
        ctx.lineWidth = 2;
        for (const [i, rail] of rails.entries()) {
          const flash = rail.ripple && elapsed < 1;
          const y = flash ? rail.top * (1 - elapsed) : (time * speed + i * 170) % rail.top;
          const glow = ctx.createLinearGradient(0, y - 70, 0, y + 70);
          glow.addColorStop(0, '#76ffd600');
          glow.addColorStop(.5, flash ? '#76ffd6' : '#76ffd677');
          glow.addColorStop(1, '#76ffd600');
          ctx.strokeStyle = glow;
          ctx.stroke(rail.path);
        }
      },
    };
  });
}
