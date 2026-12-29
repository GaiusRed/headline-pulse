import { mountSurface } from './surface.js';
import { partition, setupPrints } from './paper.js';
import { noise, path, tint } from './art.js';

function paper(lead, rest, width, height) {
  const w = width < 850 ? width : Math.min(width * .46, height * .68, 700);
  const h = Math.min(height * .28, w * .38, 200);
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  const side = Math.floor(rest.length * x * h / (width * height - w * h));
  const top = Math.ceil((rest.length - 2 * side) / 2);
  return [
    ...partition(rest.slice(0, top), { x: 0, y: 0, width, height: y }),
    ...partition(rest.slice(top, top + side), { x: 0, y, width: x, height: h }),
    { s: lead, x, y, width: w, height: h },
    ...partition(rest.slice(top + side, top + 2 * side), { x: width - x, y, width: x, height: h }),
    ...partition(rest.slice(top + 2 * side), { x: 0, y: height - y, width, height: y }),
  ];
}

function column(lead, rest, width, height, measure) {
  const rows = rest.map(s => row(s, 14 + s.power * 7));
  const center = row(lead, Math.min(34, width / 12));
  function row(s, size) {
    return { s, size, x: 0, width, height: Math.max(60, measure(s, width - 16, size, 700) + 18) };
  }
  const total = rows.reduce((sum, r) => sum + r.height, 0);
  let top = 0, i = 0;
  while (i < rows.length && top + rows[i].height / 2 < total / 2) top += rows[i++].height;
  const half = Math.max(top, total - top, (height - center.height) / 2);
  rows.splice(i, 0, center);
  let y = half - top;
  for (const r of rows) {
    r.y = y;
    y += r.height;
  }
  return { slots: rows, height: 2 * half + center.height };
}

function layout(model, width, height) {
  const lead = model.stories.find(s => s.rank === 1);
  if (!lead) return { height, boxes: [] };
  const rest = model.stories.filter(s => s !== lead);
  let slots;
  if (model.touch) {
    ({ slots, height } = column(lead, rest, width, height, model.measure));
  } else {
    const area = model.density === 'comfortable' ? 30000 : model.density === 'dense' ? 16500 : 22000;
    height = Math.max(height, 360, Math.ceil(model.stories.length * area / width));
    slots = paper(lead, rest, width, height);
  }
  const grain = Array.from({ length: 32 }, (_, i) =>
    'M' + noise(i) * 18 + ' ' + noise(i + 32) * 18 + 'h1').join('');
  let art = '<defs><pattern id="pulp" width="18" height="18" patternUnits="userSpaceOnUse">' +
    path(grain, '#fff6d9', .75) + '</pattern></defs>';
  const gap = model.density === 'dense' ? 1 : 2;
  const boxes = slots.map(({ s, x, y, width: w, height: h, size }) => {
    const q = s.power;
    const fill = q < .63 ? tint('#fffaf0', '#ffc543', q / .63) : tint('#ffc543', '#86180e', (q - .63) / .37);
    const face = 'M' + [x + gap, y + gap] + 'h' + (w - 2 * gap) + 'v' + (h - 2 * gap) + 'H' + (x + gap) + 'Z';
    art += path(face, '#48362742', .8, fill);
    art += '<path d="' + face + '" fill="url(#pulp)" opacity="' + (.18 + noise(s.rank) * .22) + '"' +
      (q > .852 ? ' style="filter:invert(1)"' : '') + '/>';
    art += path('M' + [x + 6 + noise(s.rank) * 3, y + h - 4] + 'h' + ((w - 14) * q), '#aa294979', 3);
    art += path('M' + [x + 7, y + h - 5] + 'h' + ((w - 14) * q), q > .76 ? '#ffdf76' : '#bd3214', 3);
    const cap = s === lead && /^\p{Script=Latin}/u.test(s.title);
    const fit = Math.sqrt((w - 14) * (h - 27) / (.95 * s.title.length));
    return {
      url: s.url, x: x + 7, y: y + 5, width: w - 14, height: h - 10,
      size: size ?? Math.min(s === lead ? 54 : 14 + 23 * q, fit, w / 7, (h - 26) / 1.15),
      weight: model.touch ? 400 + Math.round(300 * q) : 420 + Math.round(480 * q), ink: q > .852 ? '#fff' : '#000',
      className: cap ? 'drop' : '',
    };
  });

  function setup(container, signal) {
    if (model.photos && !model.touch) setupPrints(container, signal, boxes, slots, 5, lead.url);
  }

  const arrivals = boxes.filter(b => model.arrivals.has(b.url));
  function draw(ctx, t, frame) {
    if (frame.motion === 'still') return;
    const speed = frame.motion === 'subtle' ? .05 : frame.motion === 'cinematic' ? .22 : .13;
    for (const b of boxes) {
      if (b.y > frame.bottom || b.y + b.height < frame.top) continue;
      const progress = (t * speed + b.x / width + b.y / height) % 1;
      ctx.fillStyle = frame.event ? '#ffe28e' : '#fff7c784';
      ctx.fillRect(b.x + progress * b.width, b.y + b.height - 1, Math.min(frame.event ? b.width / 2 : 16, (1 - progress) * b.width), 2);
    }
    const progress = frame.elapsed * (frame.motion === 'subtle' ? 3 : 1);
    if (!arrivals.length || progress >= 1) return;
    const roller = frame.top + (frame.bottom - frame.top) * progress;
    ctx.fillStyle = '#a62a19';
    for (const edge of [4, width - 4]) {
      ctx.fillRect(edge - 4, roller - 1, 8, 2);
      ctx.fillRect(edge - 1, roller - 7, 2, 14);
    }
    for (const b of arrivals) {
      if (b.y > roller || b.y + b.height < frame.top) continue;
      ctx.fillStyle = b.ink === '#fff' ? '#390e0a' : '#fff6d9';
      ctx.globalAlpha = .28 * (1 - progress);
      ctx.fillRect(b.x, b.y, b.width, Math.min(b.height, roller - b.y));
      ctx.globalAlpha *= 2;
      if (roller < b.y + b.height) ctx.fillRect(b.x, roller, b.width, 7);
    }
  }
  return { height, boxes, art, setup, draw, events: ['gild'] };
}

export function mount(container) {
  container.className = 'cutout';
  return mountSurface(container, layout);
}
