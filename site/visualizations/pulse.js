import { mountSurface } from './surface.js';

function graph() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('role', 'img');
  svg.classList.add('history');
  function activity({ bins }) {
    const observed = bins.filter(n => n !== null);
    const total = observed.reduce((sum, n) => sum + n, 0);
    svg.setAttribute('aria-label', `Last hour, ${total} arrivals in ${observed.length} observed minutes`);
    const peak = Math.max(1, ...observed);
    svg.innerHTML = '<text x="0" y="14">1h</text>' + bins.map((n, i) => {
      if (n === null) return '';
      const height = 2 + 12 * n / peak;
      return `<rect x="${20 + 4 * i}" y="${17 - height}" width="3" height="${height}"/>`;
    }).join('');
  }
  return { svg, activity };
}

export function mount(container) {
  container.className = 'pulse';
  const history = graph();
  let priorSort;
  return mountSurface(container, (model, width, height) => {
    const { stories, measure, touch, arrivals, sort } = model;
    const previous = new Map([...container.querySelectorAll('a')].map(a => [a.href, a]));
    const columns = Math.max(1, Math.min(stories.length, Math.floor(width / 400)));
    const rows = Math.max(1, Math.ceil(stories.length / columns));
    const dx = width / columns;
    const rowHeight = Math.max(48, (height - 20) / rows);
    const maxSize = touch ? 17 : (rowHeight - 15) / (2 * 1.15);
    const boxes = [];
    const art = [];
    const rails = [];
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
        const h = touch ? Math.max(54, measure(story, dx - 79, size, weight) + 12) : rowHeight;
        const y = top + h / 2;
        const ink = `hsl(${167 - 154 * power ** 3} 84% ${62 + power * 8}%)`;
        const amp = 2 + 12 * power;
        rail += `V${y - 11}l-3 4 3 2 ${amp} 4 -${amp * 1.46} 4 ${amp * .46} 4V${top + h}`;
        ripple ||= arrivals.has(url);
        boxes.push({ url, x: x + 65, y: top, width: dx - 79, height: h, size, weight,
          ink: `hsl(212 25% ${73 + power * 25}%)` });
        const delta = previous.get(url)?.dataset.rank - rank;
        previous.delete(url);
        art.push(`<g transform="translate(${x} ${y})" fill="${ink}">
          <path d="M34 ${h / 2}h${dx - 47}" stroke="#273038"/>
          <text class="rank" x="55" y="4">${String(rank).padStart(2, '0')}</text>
          <rect x="37" y="10" width="${3 + 15 * power}" height="2"/>`);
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
      activity(snapshot) {
        history.activity(snapshot);
        if (container.dataset.motion === 'still') {
          for (const change of container.querySelectorAll('.change')) change.remove();
        }
      },
      setup(root, signal) {
        root.append(history.svg);
        history.activity(model.activity);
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
      draw(ctx, time, { motion, elapsed }) {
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
