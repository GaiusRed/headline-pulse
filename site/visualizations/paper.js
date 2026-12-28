import { loadPhoto } from '../photos.js';

const mass = story => .64 + 1.66 * story.power ** 1.6;

export function partition(items, { x, y, width, height }) {
  if (!items.length) return [];
  if (items.length === 1) return [{ s: items[0], x, y, width, height }];

  const total = items.reduce((sum, story) => sum + mass(story), 0);
  let count = 1;
  let sum = mass(items[0]);
  while (count < items.length - 1 && sum + mass(items[count]) / 2 < total / 2) {
    sum += mass(items[count++]);
  }
  const first = items.slice(0, count);
  const rest = items.slice(count);
  // Leave room for a 44px target and the paper gutters on both sides.
  const cut = length => length < 116 ? length / 2 : Math.min(length - 58, Math.max(58, length * sum / total));
  if (width > height * 1.58 || height < 116) {
    const split = cut(width);
    return partition(first, { x, y, width: split, height })
      .concat(partition(rest, { x: x + split, y, width: width - split, height }));
  }
  const split = cut(height);
  return partition(first, { x, y, width, height: split })
    .concat(partition(rest, { x, y: y + split, width, height: height - split }));
}

export function setupPrints(container, signal, boxes, slots, limit, excludeUrl) {
  const links = container.querySelectorAll('a');
  const candidates = boxes.filter(b => b.width >= 200 && b.height >= 80 && b.url !== excludeUrl);
  const count = Math.min(limit, candidates.length, Math.floor(boxes.length / 9));
  for (let i = 0; i < count; i++) {
    const box = candidates[Math.floor((i + .5) * candidates.length / count)];
    const index = boxes.indexOf(box);
    const slot = document.createElement('div');
    slot.className = 'print';
    slot.ariaHidden = 'true';
    slot.dataset.index = i;
    const w = Math.min(box.width * .42, box.height * 1.25);
    slot.style.cssText = 'left:' + (box.x + box.width - w) + 'px;top:' + box.y + 'px;width:' + w + 'px;height:' + box.height + 'px';
    links[index].style.setProperty('--column', box.width - w - 6 + 'px');
    links[index].after(slot);
    loadPhoto(slot, slots[index].s, signal);
  }
}
