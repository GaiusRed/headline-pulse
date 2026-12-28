const seeds = new Map();

function printUrl(index) {
  if (!seeds.has(index)) seeds.set(index, crypto.randomUUID());
  return `https://picsum.photos/seed/${seeds.get(index)}/480/320`;
}

async function photo(url, signal) {
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok || !response.url.startsWith('https:') || !/^image\//i.test(response.headers.get('content-type'))) {
    throw new Error('Invalid photo');
  }
  const img = new Image();
  img.alt = '';
  img.src = URL.createObjectURL(await response.blob());
  try {
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

export function loadPhoto(slot, story, signal) {
  if (signal.aborted) return;
  const publisher = URL.parse(story.imageUrl);
  let fallback = publisher?.protocol !== 'https:' || publisher.username || publisher.password || publisher.href === story.url;
  const observer = new IntersectionObserver(async ([entry]) => {
    if (signal.aborted || !slot.isConnected || !entry.intersectionRatio) return;
    observer.disconnect();
    if (document.hidden) {
      document.addEventListener('visibilitychange', () => observer.observe(slot), { once: true, signal });
      return;
    }
    if (!slot.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
      const animations = slot.closest('main')?.getAnimations();
      if (animations?.length) {
        await Promise.allSettled(animations.map(animation => animation.finished));
        if (!signal.aborted) observer.observe(slot);
      }
      return;
    }
    const url = fallback ? printUrl(slot.dataset.index) : publisher.href;
    const img = await photo(url, signal).catch(() => null);
    if (signal.aborted || !slot.isConnected) return;
    if (!img) {
      if (fallback) slot.hidden = true;
      else {
        fallback = true;
        observer.observe(slot);
      }
      return;
    }
    slot.replaceChildren(img);
    if (fallback) {
      const label = document.createElement('span');
      label.textContent = 'Picsum';
      slot.append(label);
    }
  });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    slot.replaceChildren();
    slot.hidden = true;
  }, { once: true });
  observer.observe(slot);
}
