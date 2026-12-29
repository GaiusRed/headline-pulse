import { mountSurface } from './surface.js';
import { group, noise, path } from './art.js';

const ink = '#d6f2ff';
const corridor = '#08264c';
const plans = [
  ['OFFICE', 180, 'M-15 -4h30v8h-30Z M-5 -4v8 M5 -4v8 M-18 -4v8 M18 -4v8'],
  ['HOSPITAL', 168, 'M-16 -4h19v8h-19Z M-12 -4v8 M8 0h10 M13 -5v10'],
  ['HOTEL', 190, 'M-14 -5h28v10h-28Z M-8 -5v10 M-14 0h6 M-18 -5v3m0 4v3'],
  ['LAB', 175, 'M-16 -4h17v8h-17Z M-13 0h3m2 0h3 M9 -5v3l-4 6h12l-4 -6v-3 M7 -5h8'],
  ['MUSEUM', 200, 'M-17 -5h10v10h-10Z M-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M7 -5h10v10H7Z'],
];
const margin = 9;
const mass = story => .58 + 1.76 * story.power ** 1.55;
const sum = stories => stories.reduce((total, story) => total + mass(story), 0);

function divide(stories, count, firstShare = 1 / count) {
  const parts = [];
  let remaining = sum(stories);
  let start = 0;
  for (let n = count; n > 0; n--) {
    let end = start + 1;
    let area = mass(stories[start]);
    const target = n === count ? remaining * firstShare : remaining / n;
    while (end <= stories.length - n && area + mass(stories[end]) / 2 < target) {
      area += mass(stories[end++]);
    }
    parts.push({ stories: stories.slice(start, end), area });
    remaining -= area;
    start = end;
  }
  return parts;
}

function label(x, y, text) {
  return '<text x="' + x + '" y="' + y + '">' + text + '</text>';
}

function utility(x, y, stairs) {
  let shape = path('M0 0h24v24H0Z M0 0l24 24M0 24L24 0 M7 32l5-4 5 4 M7 36l5 4 5-4', ink);
  if (stairs) {
    shape = path('M0 0h24v40H0Z M12 34V5l-4 6m4-6 4 6', ink);
    for (let i = 1; i < 10; i++) shape += path('M0 ' + (i * 4) + 'h24', '#93bad9', .8);
  }
  return group(x, y - 20, shape);
}

function revision(left, y, width, height, upper) {
  const cloud = new Path2D();
  const right = left + width - 7;
  const edge = upper ? y + height - 7 : y + 7;
  const back = upper ? y + 7 : y + height - 7;
  let x = left + 25;
  y = edge;
  cloud.moveTo(x, y);
  for (const [u, v] of [[right, edge], [right, back], [left + 7, back], [left + 7, edge - (upper ? 18 : -18)]]) {
    const n = Math.max(1, Math.round(Math.hypot(u - x, v - y) / 12));
    const dx = (u - x) / n, dy = (v - y) / n;
    const bend = upper ? .6 : -.6;
    for (let i = 0; i < n; i++) {
      cloud.quadraticCurveTo(x + dx / 2 - bend * dy, y + dy / 2 + bend * dx, x + dx, y + dy);
      x += dx;
      y += dy;
    }
  }
  return cloud;
}

function layout({ stories, arrivals, touch, measure, density, matches }, width, viewport) {
  const boxes = [];
  if (!stories.length) return { boxes, height: viewport };
  const lead = stories.find(s => s.rank === 1) ?? stories[0];
  let seed = 0;
  for (const char of lead.url) seed = (seed * 31 + char.codePointAt(0)) >>> 0;
  const [building, bay, furniture] = plans[seed % plans.length];
  const hall = density === 'dense' ? 20 : density === 'comfortable' ? 34 : 26;
  const wings = width >= 960 && stories.length > 5 ? divide(stories, 2, bay / 360) : divide(stories, 1);
  const courtyard = width >= 960 && stories.length <= 24;
  const gap = courtyard ? 148 : 58;
  const usable = width - 2 * margin - gap;
  const total = sum(stories);
  const limit = Math.min(...wings.map(w => w.stories.length));
  const preferred = Math.min(limit, 2 * Math.ceil(stories.length * (touch ? 178 : bay / 2) / usable));
  // Keep the shortest plan with legible rooms if scrolling is unavoidable.
  let rows = preferred;
  let shortest = Infinity;
  for (let count = preferred; count > 0; count--) {
    let required = 0;
    let narrowest = Infinity;
    for (const wing of wings) {
      for (const row of divide(wing.stories, count)) {
        const fraction = row.area / wing.area;
        required = Math.max(required, 69 / fraction);
        for (const story of row.stories) narrowest = Math.min(narrowest, usable * mass(story) / total / fraction);
      }
    }
    if (narrowest < 62 && count < preferred) continue;
    required += 2 * margin + Math.ceil(count / 2) * hall;
    if (required < shortest) {
      shortest = required;
      rows = count;
    }
    if (required <= viewport || touch || density === 'comfortable') break;
  }
  const reserved = margin * 2 + Math.ceil(rows / 2) * hall;
  let available = viewport - reserved;

  // Multiplying the wing, row and room fractions cancels both intermediate sums.
  for (const wing of wings) {
    wing.width = usable * wing.area / total;
    wing.rows = divide(wing.stories, rows);
    for (const row of wing.rows) {
      row.rooms = row.stories.map(story => {
        const w = wing.width * mass(story) / row.area;
        const size = touch ? 14 : Math.min(25, 14 + story.power ** 2 * 6 + Math.max(0, 20 - stories.length) / 3);
        const needed = touch ? Math.max(44, measure(story, w - 19, size) + 2) : density === 'comfortable' ? 86 : 44;
        available = Math.max(available, (needed + 25) * wing.area / row.area);
        return { story, w, size };
      });
    }
  }

  const height = reserved + available;
  const spine = margin + wings[0].width + 13;
  let art = '<path class="spine" d="M' + spine + ' ' + margin + 'V' + (height - margin) + '"/>';
  for (const y of [margin + 5, height - margin - 5]) {
    art += group(spine, y, path('M-8 -5h16v10H-8Z', ink, 1, '#146c74') +
      path('M0 4V-3l-3 3m3-3 3 3', ink), y > height / 2 ? 180 : 0);
  }
  let signs = '';
  let x = margin;
  const visits = [];
  const services = [];
  const halls = [];
  const fresh = [];
  let cumulative = 0;
  for (const [index, wing] of wings.entries()) {
    let y = margin;
    for (const [i, row] of wing.rows.entries()) {
      const upper = i % 2 === 0;
      const h = available * row.area / wing.area;
      const edge = upper ? y + h : y;
      const side = upper ? -1 : 1;
      const aisle = edge - side * hall / 2;
      if (index === wings.length - 1) {
        art += utility(spine + 16, y + h / 2, upper);
        services.push({ y: y + h / 2, stairs: upper });
        if (courtyard && h >= 106) {
          const garden = path('M0 0h72v80H0Z M5 5h62v70H5Z', '#9bd2e8', 1, '#113d61') +
            path('M11 32a14 14 0 1 1 28 0a14 14 0 1 1-28 0 M35 43a12 12 0 1 1 24 0a12 12 0 1 1-24 0', '#94dbd6') +
            label(36, 68, 'COURT');
          art += group(spine + 50, y + h / 2 - 40, garden);
        }
      }
      let left = x;
      for (const { story, w, size } of row.rooms) {
        const door = left + 14;
        const back = edge + side * h;
        const wall = 'M' + (left + 6) + ' ' + edge + 'H' + left + 'V' + back + 'H' + (left + w) + 'V' + edge + 'H' + (left + 22);
        const window = 'M' + (left + w * .38) + ' ' + back + 'h' + w * .4;
        art += '<rect class="floor" x="' + left + '" y="' + y + '" width="' + w + '" height="' + h + '"/>' +
          path(wall, ink, 2.6) + path(window, '#082748', 5) + path(window, ink) +
          path('M' + (left + 6) + ' ' + edge + 'v' + side * 16 + 'a16 16 0 0 ' + Number(upper) + ' 16 ' + (-side * 16), '#a6d3ff') +
          label(left + w - 15, edge + (upper ? -9 : 16), String(story.rank).padStart(2, '0'));
        if (w > 126) {
          art += group(left + w * .5, edge + side * 12, path(furniture, '#9cc8e9'));
        }
        art += '<polyline points="' + [spine, aisle - 24] + ' ' + [spine, aisle] + ' ' +
          [door, aisle] + ' ' + [door, edge + side * 7] + '"/>';
        cumulative += mass(story);
        visits.push(cumulative);
        if (arrivals.has(story.url)) fresh.push(boxes.length);
        const inset = Math.min(9, (w - 44) / 2);
        boxes.push({ url: story.url, x: left + inset, y: y + (upper ? 8 : 17),
          width: w - 2 * inset, height: h - 25, ink, size, rank: story.rank,
          cloud: revision(left, y, w, h, upper) });
        left += w;
      }
      y += h;
      if (upper) {
        const code = String.fromCharCode(65 + index) + String(i / 2 + 1).padStart(2, '0');
        halls.push({ x: x + wing.width * .76, y: aisle });
        if (!i) {
          signs += group(x + 23, aisle, path('M0 -8l-6 15 6-4 6 4Z', ink, 1, corridor) + label(12, 4, 'N'));
          if (wing.width > 320) signs += group(x + wing.width - 65, aisle,
            path('M-35 -5v10m0-5h70m0-5v10', ink) + path('M-23 -8h46v16h-46Z', 'none', 0, corridor) +
            label(0, 4, Math.round(wing.width / 10) + ' m'));
        } else if (i === 2 && wing.width > 280) {
          signs += group(x + 50, aisle, path('M-25 4v-5h50v5M0 4v-5', ink) + label(43, 4, '5 m'));
        }
        signs += group(x + wing.width / 2, aisle, path('M-50 -9h100v18h-100Z', 'none', 0, corridor) +
          label(0, 4, (i ? 'HALL' : building) + ' ' + code)) + group(x + 2, aisle, path('M0 -3h6v6H0Z', ink, 1, '#84b2d3'));
        y += hall;
      }
    }
    x += wing.width + gap;
  }

  let routes, floors;
  function setup(container) {
    routes = container.querySelectorAll('polyline');
    floors = container.querySelectorAll('.floor');
  }

  function draw(ctx, t, { motion, elapsed, quality, accent, top, bottom, event, eventTime }) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ff9d35';
    for (const box of boxes) {
      if (!matches.has(box.url) || box.y > bottom + 17 || box.y + box.height < top - 17) continue;
      ctx.lineWidth = accent === 1 + (box.rank - 1) % 8 ? 2 + .7 * Math.sin(Math.PI * (t % 2) / 2) : 2;
      ctx.stroke(box.cloud);
    }
    if (motion === 'still') return;
    ctx.shadowColor = '#ffdf79';
    ctx.shadowBlur = 8;
    ctx.fillStyle = ctx.strokeStyle = '#fff5b6';
    function occupant(x, y) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (event) {
      const progress = Math.min(1, eventTime / 2, (6 - eventTime) / 2);
      const visible = p => p.y > top + 24 && p.y < bottom - 24;
      const service = services.find(p => visible(p) && p.stairs === (event === 'stairs'));
      const hall = halls.find(visible);
      if (event === 'meeting' && hall) {
        for (const side of [-1, 1]) occupant(hall.x + side * (5 + 28 * (1 - progress)), hall.y);
      } else if (service && event === 'lift') {
        for (let i = 0; i < 3; i++) occupant(spine + 10 - 8 * i, service.y - 8 + (1 - progress) * 24);
      } else if (service) {
        occupant(spine + 28, service.y + 17 - Math.floor(eventTime * 1.5) * 4);
      }
    }
    const count = motion === 'cinematic' ? 24 : motion === 'subtle' ? 5 : 14;
    for (let i = 0; i < Math.min(count * quality, stories.length); i++) {
      const cycle = t / (motion === 'subtle' ? 34 : 20) + noise(i);
      const target = noise(100 * Math.floor(cycle) + i + 20) * cumulative;
      const route = routes[visits.findIndex(v => v > target)];
      const p = route.getPointAtLength(route.getTotalLength() * (1 - Math.abs(2 * (cycle % 1) - 1)));
      occupant(p.x, p.y);
    }
    if (elapsed >= 2) return;
    ctx.lineWidth = 3;
    for (const index of fresh) {
      const floor = floors[index];
      const length = floor.getTotalLength() * elapsed / 2;
      const tip = floor.getPointAtLength(length);
      ctx.setLineDash([length, floor.getTotalLength()]);
      ctx.strokeRect(floor.x.baseVal.value, floor.y.baseVal.value, floor.width.baseVal.value, floor.height.baseVal.value);
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x + 6, tip.y - 13);
      ctx.lineTo(tip.x + 13, tip.y - 6);
      ctx.fill();
    }
  }
  const events = ['meeting'];
  if (services.length) events.push('stairs');
  if (services.length > 1) events.push('lift');
  return { height, boxes, art: art + signs, setup, draw, events };
}

export function mount(container) {
  container.className = 'blueprint';
  return mountSurface(container, layout);
}
