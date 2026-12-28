import { sections } from './index.js';

function bands(stories) {
  const total = stories.reduce((sum, story) => sum + story.score, 0);
  const pairs = [];
  let cumulative = 0;
  let allocated = 0;
  for (let i = 0; i < stories.length; i += 2) {
    const score = stories[i].score;
    const weight = score + (stories[i + 1]?.score ?? 0);
    cumulative += weight;
    const edge = Math.round(40 * (total ? cumulative / total : (pairs.length + 1) / Math.ceil(stories.length / 2)));
    const share = weight ? Math.max(.45, Math.min(.55, score / weight)) : .5;
    pairs.push({ share, height: 88 + edge - allocated });
    allocated = edge;
  }
  return pairs;
}

export function mount(container) {
  return sections(container, 'tapestry', ({ list, stories, previous, links, animate, changed }) => {
    const width = list.clientWidth;
    const prior = bands(previous);
    bands(stories).forEach(({ share, height }, i) => {
      const pair = changed ? document.createElement('div') : list.children[i];
      if (changed) {
        pair.append(...links.slice(i * 2, i * 2 + 2));
        list.append(pair);
      }
      const old = prior[i];
      const start = old && Math.round(old.share * width);
      const end = Math.round(share * width);
      if (changed || start !== end) {
        pair.style.setProperty('--share', share * 100 + '%');
      }
      pair.style.setProperty('--band', height + 'px');
      if (!animate || !old) return;
      if (start !== end && pair.children.length === 2) {
        pair.firstChild.animate({ flexBasis: [start + 'px', end + 'px'] }, 400);
        pair.lastChild.animate({ flexBasis: ['calc(100% - ' + start + 'px)', 'calc(100% - ' + end + 'px)'] }, 400);
      }
      if (height !== old.height) {
        for (const link of pair.children) {
          link.animate({ height: [old.height + 'px', height + 'px'] }, 400);
        }
      }
    });
  });
}
