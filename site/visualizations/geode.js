import { cluster, cells, noise, path, tint } from './art.js';
import { mountSurface } from './surface.js';

function type(power, width) {
  return { size: 14 + Math.min(9, width / 18) * power, weight: 400 + Math.round(400 * power) };
}

function facets({ stories, sort, touch, measure }, w, h) {
  const count = stories.length;
  if (touch) {
    const width = Math.floor(w * .86);
    let top = [[0, 0], [w, 0]], y = 0;
    const slots = stories.map((story, i) => {
      const { size, weight } = type(story.power, width);
      const height = Math.max(44, measure(story, width, size, weight) + 4, h / count - 44);
      y += height + 44;
      const bottom = i === count - 1 ? [[0, y], [w, y]] :
        [[0, y - 12], [w * (.2 + .6 * noise(i)), y + 12], [w, y - 6]];
      const poly = top.concat(bottom.toReversed());
      top = bottom;
      return { story, poly, x: w / 2, y: y - 22 - height / 2, width, height };
    });
    return { slots, height: y };
  }

  const cols = Math.max(1, Math.min(Math.floor(w / 184), Math.ceil(Math.sqrt(count * w / h / 1.65))));
  const rows = Math.ceil(count / cols);
  const dy = Math.max(125, h / rows);
  const seeds = [];
  for (let r = 0; r < rows; r++) {
    const n = Math.round((r + 1) * count / rows) - seeds.length;
    for (let c = 0; c < n; c++) {
      const i = seeds.length;
      seeds.push([(c + .5 + .28 * (r % 2 - .5) + .46 * (noise(i) - .5)) * w / n,
        (r + .5 + .46 * (noise(i + 99) - .5)) * dy]);
    }
  }
  const slots = cells(seeds, w, rows * dy, 1.65);
  const scale = Math.max(1, ...slots.map(p => 44.1 / p.height));
  for (const p of slots) {
    p.y *= scale;
    p.height *= scale;
    for (const point of p.poly) point[1] *= scale;
  }
  if (sort === 'categorized') cluster([...slots], stories);
  else {
    if (sort === 'weights') slots.sort((a, b) => b.width * b.height - a.width * a.height);
    slots.forEach((p, i) => p.story = stories[i]);
    slots.sort((a, b) => a.i - b.i);
  }
  return { slots, height: rows * dy * scale };
}

function layout(model, width, viewport) {
  if (!model.stories.length) return { boxes: [], height: viewport };
  const { slots, height } = facets(model, width, viewport);
  const arrivals = slots.filter(p => model.arrivals.has(p.story.url));
  const boxes = [];
  const grain = Array.from({ length: 42 }, (_, i) =>
    'M' + noise(i) * 24 + ' ' + noise(i + 42) * 24 + 'h1').join('');
  let art = '<defs><pattern id="frost" width="24" height="24" patternUnits="userSpaceOnUse">' +
    path(grain, 'black') + '</pattern></defs>';
  for (const p of slots) {
    const { story, poly, x, y } = p;
    const q = story.power;
    const face = tint('#191625', story.color, q ** .86);
    const [r, g, b] = face.match(/\d+/g).map(n => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4);
    const dark = .2126 * r + .7152 * g + .0722 * b < .179;
    boxes.push({ url: story.url, x: x - p.width / 2, y: y - p.height / 2,
      width: p.width, height: p.height, ...type(q, p.width), ink: dark ? '#fff' : '#000' });
    const d = 'M' + poly.join('L') + 'Z';
    art += '<g>' + path(d, '#100e18', 3, face) +
      '<path d="' + d + '" fill="url(#frost)" opacity="' + (.46 * (1 - q)) +
      '" style="filter:' + (dark ? 'none' : 'invert(1)') + '"/></g>';
    p.outline = new Path2D(d);
    const inset = ([a, b]) => [x + (a - x) * (.93 - .095 * q), y + (b - y) * (.93 - .095 * q)];
    p.edges = poly.map((a, j) => {
      const b = poly[(j + 1) % poly.length];
      return { angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
        shape: new Path2D('M' + [a, b, inset(b), inset(a)].join('L') + 'Z') };
    });
    p.delay = Math.min(...arrivals.map(a => Math.hypot(x - a.x, y - a.y) / 680));
  }

  function draw(ctx, t, { motion, elapsed, top, bottom, event, eventTime }) {
    const phase = t * (motion === 'subtle' ? .09 : motion === 'cinematic' ? .44 : .22);
    const light = event ? eventTime / 4 : (Math.sin(phase) + 1) / 2;
    ctx.beginPath();
    ctx.rect(0, top, width, bottom - top);
    for (const box of boxes) ctx.rect(box.x, box.y, box.width, box.height);
    ctx.clip('evenodd');
    for (const p of slots) {
      if (p.poly.every(a => a[1] < top) || p.poly.every(a => a[1] > bottom)) continue;
      const q = p.story.power;
      const glint = Math.max(0, 1 - Math.abs(p.x / width - light) * 5);
      const wave = motion === 'still' ? 0 : Math.max(0, 1 - Math.abs(elapsed - p.delay - .28) * 3 - p.delay * .4);
      for (const edge of p.edges) {
        const shine = Math.cos(edge.angle - phase);
        ctx.fillStyle = shine > 0 ? '#fff' : '#000';
        ctx.globalAlpha = Math.abs(shine) * (.13 + q * .1 + glint * .2);
        ctx.fill(edge.shape);
      }
      ctx.globalAlpha = Math.min(1, .26 + .42 * q + glint * .24 + wave);
      ctx.lineWidth = .5 + q * 2 + wave * 5;
      ctx.strokeStyle = '#fff';
      ctx.stroke(p.outline);
    }
  }
  return { boxes, height, art, draw, events: ['glint'] };
}

export function mount(container) {
  container.className = 'geode';
  return mountSurface(container, layout);
}
