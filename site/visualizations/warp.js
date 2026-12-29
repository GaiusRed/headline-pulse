import { cells, cluster, noise, tint } from './art.js';
import { mountSurface } from './surface.js';

const tau = 2 * Math.PI;

function spiral({ stories, sort, density }, w, viewport) {
  const area = density === 'comfortable' ? 31500 : density === 'dense' ? 17500 : 21000;
  const h = Math.max(viewport, area * stories.length / w);
  const rx = w / 2 - 70, ry = Math.max(0, h / 2 - 33);
  const seeds = stories.map((_, i) => {
    const turn = (i * .618033989 % 1) * 4;
    const edge = Math.floor(turn), u = 2 * (turn - edge) - 1;
    const [a, b] = [[u, -1], [1, u], [-u, 1], [-1, -u]][edge];
    const r = Math.sqrt((i + .2) / stories.length);
    return [w / 2 + a * r * rx, h / 2 + b * r * ry];
  });
  // Relax dense pockets without losing the spiral.
  let slots = cells(seeds, w, h, 1.15);
  for (let i = 0; i < 3; i++) slots = cells(slots.map(p => [p.x, p.y]), w, h, 1.15);
  const scale = Math.max(1, ...slots.map(p => 54 / p.height));
  if (sort === 'categorized' && slots.length) cluster([...slots], stories);
  else {
    if (sort === 'weights') slots.sort((a, b) => b.width * b.height - a.width * a.height);
    slots.forEach((p, i) => p.story = stories[i]);
  }
  slots.sort((a, b) => a.y - b.y);
  for (const p of slots) {
    p.width = Math.min(p.width, 560);
    p.height = Math.min(p.height * scale, 156);
    p.x -= p.width / 2;
    p.y = p.y * scale - p.height / 2;
  }
  return slots;
}

function label(story, width) {
  const q = story.power;
  return { url: story.url, width, size: 14 + Math.min(12, width / 19) * q,
    weight: Math.round(400 + 350 * q),
    ink: q < .55 ? tint('#c2c9f6', '#dcfaff', q / .55) : tint('#dcfaff', '#ffd26b', (q - .55) / .45) };
}

function glow(ctx, x, y, radius, color) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, color);
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function encounter(ctx, event, time, w, h, system, [warm, cool]) {
  const progress = time / 6;
  ctx.save();
  ctx.globalAlpha = Math.sin(progress * Math.PI) * .85;
  ctx.translate(w * (1.2 - progress * 1.4), h * (.3 + .14 * progress));
  ctx.rotate(-.35);
  const r = Math.min(w, h) * .13;
  if (event === 'planet') {
    const shade = ctx.createRadialGradient(-r * .6, -r * .6, 0, 0, 0, r);
    shade.addColorStop(0, '#ffeb99');
    shade.addColorStop(.6, warm);
    shade.addColorStop(1, '#301555');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.fill();
    ctx.rotate(system * .45);
    ctx.strokeStyle = cool + 'bb';
    ctx.lineWidth = r * .13;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.9, r * .28, 0, -.98, Math.PI + .98);
    ctx.stroke();
  } else if (event === 'nebula') {
    for (let i = 0; i < 26; i++) {
      glow(ctx, w * (noise(i + system) - .5), r * (noise(i + 50) - .5), r * 1.6, (i % 2 ? warm : cool) + '90');
    }
  } else if (event === 'station') {
    ctx.rotate(time * .25);
    glow(ctx, 0, 0, r * 1.6, cool);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(tau / 6);
      ctx.fillStyle = '#263057';
      ctx.fillRect(-r * .05, 0, r * .1, r);
      ctx.fillStyle = '#fff4ad';
      ctx.fillRect(-r * .1, r * .87, r * .2, r * .15);
    }
    for (const radius of [1, .86, .23]) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * r, 0, tau);
      ctx.strokeStyle = '#adccff';
      ctx.lineWidth = r * .07;
      ctx.stroke();
    }
  } else if (event === 'derelict') {
    ctx.rotate(-time * .24);
    ctx.fillStyle = '#362946';
    ctx.strokeStyle = '#eebb94';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * side, r * .68);
      ctx.lineTo(.33 * r * side, r * .41);
      ctx.lineTo(.12 * r * side, r * .83);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.translate(r * .14, r * .08);
      ctx.rotate(.17);
    }
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 3 ? '#eebb94' : '#706687';
      ctx.fillRect(r * (noise(i) - .5), r * (.7 + noise(i + 1)), 6, 4);
    }
  } else if (event === 'monolith') {
    glow(ctx, 0, 0, 2 * r, warm);
    ctx.fillStyle = '#040516';
    ctx.strokeStyle = cool;
    ctx.lineWidth = 3;
    ctx.fillRect(-r * .4, -r, .8 * r, 2 * r);
    ctx.strokeRect(-r * .4, -r, .8 * r, 2 * r);
    glow(ctx, 0, -r, .36 * r, '#fff');
  } else if (event === 'asteroids') {
    for (let i = 0; i < 50; i++) {
      const x = (noise(i) - .5) * w, y = (noise(i + 30) - .5) * h;
      const size = r * (.02 + noise(i + 60) ** 3 * .22);
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const d = size * (.6 + .5 * noise(i * 8 + j));
        ctx.lineTo(x + d * Math.cos(j * tau / 8), y + d * Math.sin(j * tau / 8));
      }
      ctx.closePath();
      ctx.fillStyle = '#473553';
      ctx.fill();
      ctx.strokeStyle = '#f0b39c';
      ctx.stroke();
    }
  } else {
    ctx.scale(1, .52);
    glow(ctx, 0, 0, 2 * r, '#8a69ff');
    for (let i = 0; i < 700; i++) {
      const a = i * .014 + i % 2 * Math.PI + time * .4 + .4 * noise(i);
      const d = r * (i / 320 + .35 * noise(i + 11));
      ctx.fillStyle = i % 3 ? '#a5dcff' : '#ffd3fa';
      ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2, 4);
    }
    glow(ctx, 0, 0, r * .6, '#fff');
  }
  ctx.restore();
}

function layout(flight, model, w, viewport) {
  const boxes = [];
  const stars = [];
  let height = 0;
  const slots = model.touch ? model.stories.map(story => ({ story, width: Math.floor(.88 * w) })) : spiral(model, w, viewport);
  for (const p of slots) {
    const box = label(p.story, p.width);
    if (model.touch) {
      p.height = Math.max(68, model.measure(p.story, box.width, box.size, box.weight) + 26, viewport / slots.length);
      p.x = (w - p.width) * (.5 + .3 * Math.sin(stars.length));
      p.y = height;
    }
    height = Math.max(height, p.y + p.height);
    const gap = Math.min(model.touch ? 20 : model.density === 'dense' ? 10 : 16, p.height - 44);
    const twoLines = (p.height - gap - 16) / 2.3;
    const size = model.touch || twoLines < 14 ? box.size : Math.min(box.size, twoLines);
    boxes.push({ ...box, size, x: p.x, y: p.y + gap, height: p.height - gap });
    const q = p.story.power;
    stars.push({ story: p.story, x: p.x + p.width / 2, y: p.y + gap / 2, q,
      color: tint('#858bd8', '#ffdd78', q), arrival: model.arrivals.has(box.url) });
  }
  const particles = Array.from({ length: 780 }, (_, i) => ({
    phase: noise(i + 49), angle: noise(i) * tau, depth: i % 3,
    color: ['#a8baff', '#49e7ff', '#f486ff', '#fff'][i % 4],
  }));
  const systems = [['#ca539e', '#58d7ff'], ['#fa754f', '#70ffd1'], ['#7284ff', '#ffd987']];
  function draw(ctx, t, { motion, quality, elapsed, top, bottom, event, eventTime, accent }) {
    const h = bottom - top;
    const visible = stars.filter(s => s.y > top - 50 && s.y < bottom + 50);
    const lenses = visible.filter(s => s.q > .82);
    const time = t * (motion === 'subtle' ? .24 : motion === 'cinematic' ? 1.25 : 1);
    // Integrate a four-second ramp on either side of hyperspace to keep positions continuous.
    const phase = time % 24;
    const boost = Math.max(0, Math.min(1, (phase - 10) / 4, (24 - phase) / 4));
    const travel = time + 2 * (10 * Math.floor(time / 24) + (phase < 14 ? 2 * boost ** 2 :
      phase < 20 ? phase - 12 : 10 - 2 * boost ** 2));
    const tunnel = event === 'wormhole' ? Math.sin(eventTime * Math.PI / 6) : 0;
    const emerging = event === 'wormhole' && eventTime >= 3;
    if (emerging && !flight.crossing) flight.system = (flight.system + 1) % systems.length;
    flight.crossing = emerging;
    const { system } = flight;
    const [warm, cool] = systems[system];
    const cx = w * (.5 + .112 * Math.sin(time * .51) * (1 - tunnel));
    const cy = top + h * (.5 + .12 * Math.cos(time * .71) * (1 - tunnel));
    ctx.save();
    ctx.translate(0, top);
    if (event && event !== 'wormhole') encounter(ctx, event, eventTime, w, h, system, systems[system]);
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    const light = tunnel ? tint(cool, '#e0faff', tunnel) : cool;
    ctx.globalAlpha = .5;
    glow(ctx, cx, cy, h * .44, tunnel ? tint(warm, '#492d9f', tunnel) : warm);
    ctx.globalAlpha = 1;
    glow(ctx, cx, cy, h * .095, light);
    if (tunnel) {
      ctx.strokeStyle = light;
      ctx.lineWidth = 4 * tunnel;
      for (let i = 0; i < 24; i++) {
        const d = ((i / 24 + time * .36) % 1) ** 2;
        ctx.globalAlpha = tunnel * (1 - d);
        ctx.beginPath();
        ctx.ellipse(cx, cy, d * w, d * h, 0, 0, tau);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 13; i++) {
      const r = ((i / 13 + travel * .14) % 1) ** 2;
      ctx.strokeStyle = 'rgba(112,132,255,' + (.68 * (1 - r)) + ')';
      ctx.lineWidth = 1 + 2 * r;
      ctx.beginPath();
      const offset = Math.sin(time + r * 5) * w * .14 * r * (1 - tunnel);
      ctx.ellipse(cx + offset, cy, r * w * .86, r * h * .78, time * .3 + r * .86, 0, tau);
      ctx.stroke();
    }
    const count = (motion === 'cinematic' ? 780 : 520) * Math.max(.25, quality);
    for (let i = 0; i < count; i++) {
      const star = particles[i];
      const z = (star.phase + travel * (.07 + star.depth * .09)) % 1;
      const r = z ** 2;
      const angle = star.angle + time * .13 + r * .33;
      const dx = Math.cos(angle) * w * .83 * r, dy = Math.sin(angle) * h * .86 * r;
      const length = (.07 + .07 * star.depth) * (1 + 2 * boost);
      let x = cx + dx * (1 - length / 2), y = cy + dy * (1 - length / 2);
      for (const lens of lenses) {
        const a = x - lens.x, b = y - lens.y;
        const bend = Math.min(1, r * 7) * lens.q * Math.max(0, 1 - (a * a + b * b) / 6400);
        x += a * bend;
        y += b * bend;
      }
      ctx.strokeStyle = star.depth ? star.color : light;
      ctx.globalAlpha = .3 + .68 * z;
      ctx.lineWidth = .6 + star.depth * r;
      ctx.beginPath();
      ctx.moveTo(cx + dx * (1 - length), cy + dy * (1 - length));
      ctx.quadraticCurveTo(x + dy * length * .06, y - dx * length * .06, cx + dx, cy + dy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const s of visible) {
      if (model.matches.has(s.story.url)) {
        const active = accent === 1 + (s.story.rank - 1) % 8;
        const angle = -.45 + (active ? t % 2 * Math.PI : 0);
        const radius = 15 + 9 * s.q;
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#ffdb72bb';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, radius, 5, 0, 0, tau);
        ctx.stroke();
        ctx.strokeStyle = '#ffe697';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, radius, 5, 0, angle - .7, angle);
        ctx.stroke();
        ctx.fillStyle = '#ffcc34';
        ctx.beginPath();
        ctx.arc(s.x + radius * Math.cos(angle), s.y + 5 * Math.sin(angle), 2 + s.q, 0, tau);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
      }
      const flare = s.arrival && motion !== 'still' && elapsed < 1.4 ? Math.sin(elapsed * Math.PI / 1.4) : 0;
      const r = 2 + 7 * s.q + 12 * flare;
      glow(ctx, s.x, s.y, r * 3, s.color);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const d = i % 2 ? r * .25 : r;
        ctx.lineTo(s.x + 2 * d * Math.cos(i * tau / 8), s.y + d * Math.sin(i * tau / 8));
      }
      ctx.fill();
    }
  }
  return { height: Math.max(viewport, height), boxes, draw,
    events: ['planet', 'nebula', 'asteroids', 'galaxy', 'station', 'derelict', 'monolith', 'wormhole'] };
}

export function mount(container) {
  container.className = 'warp';
  const flight = { system: 0, crossing: false };
  return mountSurface(container, (...args) => layout(flight, ...args));
}
