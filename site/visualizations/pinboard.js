import { mountSurface } from './surface.js';
import { partition, setupPrints } from './paper.js';
import { dot, group, line, noise, path, tint } from './art.js';

const stickers = ['🌻', '👀', '🍒', '⚡', '🌈', '🔥', '🦋', '💡', '🚀'];

function layout(model, width, height) {
  let slots;
  if (model.touch) {
    let y = 0;
    slots = model.stories.map(s => {
      const size = 14 + 9 * s.power;
      const h = Math.max(96, model.measure(s, width - 44, size) + 58);
      const slot = { s, size, x: 0, y, width, height: h };
      y += h;
      return slot;
    });
    height = Math.max(height, y);
  } else {
    height = Math.max(height, 360, Math.ceil(model.stories.length * 24000 / width));
    // Temper the smallest cuts to leave space for the pin and a 44px target.
    const pieces = model.stories.map(s => ({ power: .34 + .66 * s.power }));
    slots = partition(pieces, { x: 0, y: 0, width, height });
    slots.forEach((slot, i) => slot.s = model.stories[i]);
  }

  const last = new Map();
  let threads = '', cards = '';
  const boxes = slots.map(({ s, x, y, width: w, height: h, size }, i) => {
    const q = s.power;
    const sticker = i % 9 === 4 && h >= 106;
    const margin = Math.min(21, w * .1);
    const head = sticker ? 41 : Math.min(21, (h - 44) * .63);
    const foot = Math.min(15, h - 44 - head);
    const tilt = Math.min(6, Math.min(head - 8, foot - 3, sticker ? 6 : 12) * 100 / w, (margin - 6) * 100 / h);
    const angle = (noise(i + 13) * 2 - 1) * Math.max(0, tilt);
    const cx = x + w / 2, cy = y + (h + head - foot) / 2;
    const a = w / 2 - margin + 7, b = (h - head - foot) / 2;
    const top = -b - Math.min(head / 2, 10);
    const bottom = b + Math.min(foot / 2, 7);
    const pin = [cx, cy + top + 3];
    if (last.has(s.feedUrl)) {
      const [u, v] = last.get(s.feedUrl);
      const d = 'M' + [u, v] + 'Q' + [(u + cx) / 2, (v + pin[1]) / 2 + 25] + ' ' + pin;
      threads += path(d, '#38110d99', 4) + line(d, s.color, 2, 'thread');
    }
    last.set(s.feedUrl, pin);

    const edge = i % 5 === 1 ? 'l-4 -3 -3 3 -4 -2 -4 2' : '';
    const card = 'M' + [-a, top] + 'H' + a + 'V' + (bottom - 9) + 'l-10 9H' + (-a + 16) + edge + 'H' + (-a) + 'Z';
    let paper = group(3, 5, path(card, 'none', 0, '#100909a8')) +
      path(card, 'none', 0, tint('#fff9eb', '#ffa526', q)) +
      path('M' + [a, bottom - 9] + 'h-10v9Z', 'none', 0, '#87533565');
    if (i % 5 === 0) paper += group(-a * .62, top, path('M-19 -5h38v11h-38Z', '#ffffff44', 1, '#fff9ca99'), -9);
    if (i % 7 === 2) paper += group(-a + 3, top + 14, line('M0 0v-14a4 4 0 0 1 8 0v10a2 2 0 0 1-4 0v-9', '#695e51', 2), 10);
    if (i % 11 === 6) paper += group(a * .55, b * .32, path('M-21 0a21 21 0 1 1 3 11', '#73350c24', 4));
    const r = 3 + 4 * q;
    paper += group(0, top + 3, dot(1, 2, r + 1, '#0006') + dot(0, 0, r, s.color) + dot(-1, -1, r * .42, '#fffe'));
    cards += group(cx, cy, paper, angle);
    if (sticker) cards += group(cx + a * .58, y + 17, '<g class="sticker">' +
      dot(1, 2, 13, '#35231355') + dot(0, 0, 13, '#fffdf0') +
      '<text y="7" text-anchor="middle" font-size="19">' + stickers[Math.floor(i / 9) % stickers.length] + '</text></g>', -12);

    const fit = Math.sqrt(2 * a * (2 * b - 15) / (.91 * s.title.length));
    return {
      url: s.url, x: x + margin, y: y + head, width: w - margin * 2, height: 2 * b,
      size: size ?? Math.min(14 + 8 * q, fit, (2 * b - 15) / 1.15),
      weight: model.touch ? 700 : 440 + Math.round(460 * q), ink: '#282020', angle,
    };
  });

  function setup(container, signal) {
    if (model.photos && !model.touch) setupPrints(container, signal, boxes, slots, 7);
  }

  const arrivals = boxes.filter(b => model.arrivals.has(b.url));
  function draw(ctx, t, { top, bottom, quality, motion, elapsed }) {
    if (motion === 'subtle') t *= .35;
    ctx.fillStyle = '#ffda842b';
    const offset = 36 * Math.sin(t * .2);
    for (let y = top - 100; y < bottom + width * .14; y += 82) {
      ctx.beginPath();
      ctx.moveTo(0, y + offset);
      ctx.lineTo(width, y + offset - width * .14);
      ctx.lineTo(width, y + offset - width * .14 + 28);
      ctx.lineTo(0, y + offset + 28);
      ctx.fill();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, width, bottom - top);
    for (const b of boxes) {
      if (b.y < bottom && b.y + b.height > top) ctx.rect(b.x, b.y, b.width, b.height);
    }
    ctx.clip('evenodd');
    ctx.fillStyle = '#ffe28ccc';
    for (let i = 0; i < quality * (motion === 'cinematic' ? 240 : 120); i++) {
      const x = (noise(i) * width + t * (9 + 18 * noise(i + 33))) % width;
      const y = top + (noise(i + 77) * (bottom - top) + t * 8) % (bottom - top);
      ctx.beginPath();
      ctx.arc(x, y, 1 + 2 * noise(i + 65), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (motion === 'still' || elapsed >= 2) return;
    ctx.strokeStyle = '#bb2415';
    ctx.lineWidth = 3;
    ctx.globalAlpha = Math.min(1, 2 - elapsed);
    for (const b of arrivals) {
      ctx.save();
      ctx.translate(b.x + b.width / 2, b.y + b.height / 2);
      ctx.rotate(b.angle * Math.PI / 180);
      ctx.beginPath();
      ctx.ellipse(0, -b.height / 2 - 5, 14, 4, 0, 0, Math.min(1, elapsed * 2) * 7);
      ctx.stroke();
      ctx.restore();
    }
  }
  return { boxes, height, art: threads + cards, setup, draw };
}

export function mount(container) {
  container.className = 'pinboard';
  return mountSurface(container, layout);
}
