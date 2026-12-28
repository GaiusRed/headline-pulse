import { mountSurface } from './surface.js';
import { group, noise, path } from './art.js';

const ink = '#d6f2ff';
const corridor = '#08264c';
const hall = 26;
const margin = 9;
const mass = story => .58 + 1.76 * story.power ** 1.55;
const sum = stories => stories.reduce((total, story) => total + mass(story), 0);

function divide(stories, count) {
  const parts = [];
  let remaining = sum(stories);
  let start = 0;
  for (let n = count; n > 0; n--) {
    let end = start + 1;
    let area = mass(stories[start]);
    while (end <= stories.length - n && area + mass(stories[end]) / 2 < remaining / n) {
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

function layout({ stories, arrivals, touch, measure }, width, viewport) {
  const boxes = [];
  if (!stories.length) return { boxes, height: viewport };
  const wings = divide(stories, width >= 960 && stories.length > 5 ? 2 : 1);
  const courtyard = width >= 960 && stories.length <= 24;
  const gap = courtyard ? 148 : wings.length === 2 ? 58 : 24;
  const usable = width - 2 * margin - gap;
  const total = sum(stories);
  const rows = Math.min(...wings.map(w => w.stories.length),
    2 * Math.ceil(stories.length * (touch ? 178 : 90) / usable));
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
        const needed = touch ? Math.max(44, measure(story, w - 15, size) + 2) : 44;
        available = Math.max(available, (needed + 20) * wing.area / row.area);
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
      if (index === wings.length - 1 && gap >= 58) {
        art += utility(spine + 16, y + h / 2, upper);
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
          label(left + w - 15, edge + (upper ? -4 : 12), String(story.rank).padStart(2, '0'));
        if (w > 126) {
          art += group(left + w * .5, edge + side * 8,
            path('M-15 -4h30v8h-30Z M-5 -4v8 M5 -4v8 M-18 -4v8 M18 -4v8', '#8bb5da'));
        }
        art += '<polyline points="' + [spine, aisle - 24] + ' ' + [spine, aisle] + ' ' +
          [door, aisle] + ' ' + [door, edge + side * 7] + '"/>';
        cumulative += mass(story);
        visits.push(cumulative);
        if (arrivals.has(story.url)) fresh.push(boxes.length);
        boxes.push({ url: story.url, x: left + 7, y: y + (upper ? 4 : 16),
          width: w - 14, height: h - 20, ink, size });
        left += w;
      }
      y += h;
      if (upper) {
        const code = String.fromCharCode(65 + index) + String(i / 2 + 1).padStart(2, '0');
        signs += group(x + wing.width / 2, aisle, path('M-41 -9h82v18h-82Z', 'none', 0, corridor) +
          label(0, 4, 'HALL ' + code)) + group(x + 2, aisle, path('M0 -3h6v6H0Z', ink, 1, '#84b2d3'));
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

  function draw(ctx, t, { motion, elapsed, quality }) {
    if (motion === 'still') return;
    ctx.shadowColor = '#ffdf79';
    ctx.shadowBlur = 8;
    ctx.fillStyle = ctx.strokeStyle = '#fff5b6';
    const count = motion === 'cinematic' ? 24 : motion === 'subtle' ? 5 : 14;
    for (let i = 0; i < Math.min(count * quality, stories.length); i++) {
      const cycle = t / (motion === 'subtle' ? 34 : 20) + noise(i);
      const target = noise(100 * Math.floor(cycle) + i + 20) * cumulative;
      const route = routes[visits.findIndex(v => v > target)];
      const p = route.getPointAtLength(route.getTotalLength() * (1 - Math.abs(2 * (cycle % 1) - 1)));
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, 2 * Math.PI);
      ctx.fill();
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
  return { height, boxes, art: art + signs, setup, draw };
}

export function mount(container) {
  container.className = 'blueprint';
  return mountSurface(container, layout);
}
