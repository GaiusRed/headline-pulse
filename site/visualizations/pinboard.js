import { mountSurface } from './surface.js';
import { partition, setupPrints } from './paper.js';
import { dot, group, line, noise, path, tint } from './art.js';

const stickers = ['🌻', '👀', '🍒', '⚡', '🌈', '🔥', '🦋', '💡', '🚀'];

const hardware = [
  path('M-15 -4h30v9h-30Z', '#ffffff88', 1, '#fff9cabc'),
  line('M-7 1v-2h14v2', '#63584b', 3) + line('M-7 -1h14', '#fff', 1),
  path('M-10 -3h20l-2 8H-8Z', '#181721', 1, '#424454') + line('M-4 3v-5q4 -7 8 0v5', '#eee', 1.5),
  dot(0, 1, 6, '#17494a') + dot(0, -1, 5, '#3aa9ac') + dot(-1, -3, 1.5, '#fff9'),
];

function layout(model, width, height) {
  const dense = model.density === 'dense';
  const area = dense ? 19000 : model.density === 'comfortable' ? 33000 : 23000;
  const now = Date.now();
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
    height = Math.max(height, 360, Math.ceil(model.stories.length * area / width));
    // Temper the smallest cuts to leave space for the pin and a 44px target.
    const pieces = model.stories.map(s => ({ power: .34 + .66 * s.power }));
    slots = partition(pieces, { x: 0, y: 0, width, height });
    slots.forEach((slot, i) => slot.s = model.stories[i]);
  }

  const last = new Map();
  let threads = '', cards = '';
  const boxes = slots.map(({ s, x, y, width: w, height: h, size }, i) => {
    const q = s.power;
    const sticker = !dense && i % 9 === 4 && h >= 110 && w >= 145;
    const margin = Math.min(dense ? 13 : 18, w * .1);
    const head = sticker ? 41 : Math.min(dense ? 18 : 22, h - 46);
    const foot = Math.min(dense ? 9 : 14, h - 44 - head);
    const tilt = Math.min(6, Math.min(head - 15, foot - 7, sticker ? 6 : 12) * 100 / w, (margin - 7) * 100 / h);
    const angle = (noise(i + 13) * 2 - 1) * Math.max(0, tilt);
    const cx = x + w / 2, cy = y + (h + head - foot) / 2;
    const a = w / 2 - margin + 7, b = (h - head - foot) / 2;
    const top = -b - Math.min(head - 3, 12);
    const pinY = -b - Math.min(head / 2, 9);
    const bottom = b + Math.min(foot / 2, 7);
    const pin = [cx, cy + pinY];
    if (last.has(s.feedUrl)) {
      const [u, v] = last.get(s.feedUrl);
      const d = 'M' + [u, v] + 'Q' + [(u + cx) / 2, (v + pin[1]) / 2 + 25] + ' ' + pin;
      threads += path(d, '#38110d99', 4) + line(d, s.color, 2, 'thread');
    }
    last.set(s.feedUrl, pin);

    const age = s.publishedAt == null ? 0 : Math.min(1, Math.max(0, now - s.publishedAt) / 86400000);
    const curl = 5 + age * 9;
    const edge = i % 5 === 1 ? 'l-4 -3 -3 3 -4 -2 -4 2' : '';
    const card = 'M' + [-a, top] + 'H' + a + 'V' + (bottom - curl) + 'l' + [-curl, curl] + 'H' + (-a + 16) + edge + 'H' + (-a) + 'Z';
    let paper = group(3, 5, path(card, 'none', 0, '#100909a8')) +
      path(card, 'none', 0, tint('#fff9eb', '#ffa526', q)) +
      path('M' + [a, bottom - curl] + 'h-' + curl + 'v' + curl + 'Z', 'none', 0, '#87533565');
    if (age) {
      paper += path(card, 'none', 0, 'rgba(184,123,12,' + age * .15 + ')');
      if (i % 4 === 2) paper += group(a - 23, b - 20,
        path('M-19 0a19 19 0 1 1 3 11', 'rgba(115,53,12,' + age * .11 + ')', 3));
    }
    if (a >= 48 && head >= 18) {
      paper += group(-a * .6, top + 1, group(1, 2, path('M-9 -3h18v8h-18Z', 'none', 0, '#30160044')) + hardware[i % hardware.length], -6);
    }
    const r = 3 + 4 * q;
    paper += group(0, pinY, dot(1, 2, r + 1, '#0006') + '<g class="pin">' + dot(0, 0, r, s.color) + '</g>' + dot(-1, -1, r * .42, '#fffe'));
    cards += group(cx, cy, paper, angle);
    if (sticker) cards += group(cx + a * .58, y + 17, '<g class="sticker">' +
      dot(1, 2, 13, '#35231355') + dot(0, 0, 13, '#fffdf0') +
      '<text y="7" text-anchor="middle" font-size="19">' + stickers[Math.floor(i / 9) % stickers.length] + '</text></g>', -12);

    const fit = Math.sqrt(2 * a * (2 * b - 15) / (.91 * s.title.length));
    return {
      url: s.url, x: x + margin, y: y + head, width: w - margin * 2, height: 2 * b,
      size: size ?? Math.min(14 + 8 * q, fit, (2 * b - 15) / 1.15),
      weight: model.touch ? 700 : 440 + Math.round(460 * q), ink: tint('#282020', '#412c21', age), angle, pinY, r,
    };
  });

  function setup(container, signal) {
    if (!model.photos || model.touch) return;
    setupPrints(container, signal, boxes, slots, 7);
    for (const print of container.querySelectorAll('.print')) {
      const link = print.previousElementSibling;
      // Rotate both halves around the original note center, even if the print fails.
      const center = parseFloat(link.style.width) / 2;
      link.style.transformOrigin = center + 'px 50%';
      print.style.transformOrigin = (center - parseFloat(print.style.left) + parseFloat(link.style.left)) + 'px 50%';
      print.style.transform = link.style.transform || 'none';
    }
  }

  const arrivals = boxes.filter(b => model.arrivals.has(b.url));
  function draw(ctx, t, { top, bottom, quality, motion, elapsed }) {
    if (motion === 'subtle') t *= .35;
    const hour = new Date().getHours();
    const morning = hour >= 6 && hour < 12;
    const lamp = hour < 6 || hour >= 18;
    const x = width * .72, y = top + (bottom - top) * .24;
    const light = lamp ? ctx.createRadialGradient(x, y, 0, x, y, width * .8)
      : ctx.createLinearGradient(0, top, width, bottom);
    light.addColorStop(0, lamp ? '#fff5bc70' : morning ? '#fffaee24' : '#40204024');
    light.addColorStop(1, lamp ? '#45235022' : '#ffb52322');
    ctx.fillStyle = light;
    ctx.fillRect(0, top, width, bottom - top);
    ctx.fillStyle = morning ? '#fff3b338' : '#43203510';
    const offset = 36 * Math.sin(t * .2);
    for (let y = top - 100; !lamp && y < bottom + width * .14; y += morning ? 82 : 180) {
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
    for (const b of boxes) {
      if (!model.matches.has(b.url) || b.y < top - 12 || b.y > bottom + 20) continue;
      ctx.save();
      ctx.translate(b.x + b.width / 2, b.y + b.height / 2);
      ctx.rotate(b.angle * Math.PI / 180);
      ctx.translate(0, b.pinY);
      ctx.fillStyle = '#fff4d2';
      ctx.fillRect(-b.r - 1, -b.r - 1, 2 * b.r + 2, 2 * b.r + 2);
      ctx.fillStyle = '#bf100e';
      ctx.fillRect(-b.r, -b.r, 2 * b.r, 2 * b.r);
      ctx.fillStyle = '#ff9181';
      ctx.fillRect(1 - b.r, 1 - b.r, b.r, 1.5);
      ctx.translate(b.r + 6, 0);
      ctx.rotate(.18);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 0);
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 4.2);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff4d2';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#b61009';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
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
  const aging = slots.some(({ s }) => s.publishedAt != null && now - s.publishedAt < 86400000);
  return { boxes, height, art: threads + cards, setup, draw,
    stale: () => aging && Date.now() - now >= 3600000,
  };
}

export function mount(container) {
  container.className = 'pinboard';
  return mountSurface(container, layout);
}
