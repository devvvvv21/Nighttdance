// The phone lying on the cafe table. Every table picture carries its own copy
// of the phone's screen, already drawn and fixed to the phone in that picture,
// so nothing has to load or move when it is put down or the view is switched.

import cafeSongArt from './song2.webp'; // "Tu Hai Kahan"
import { getAssetUrl } from './preloadRegistry';

// how long after entering the cafe the still picture stays, while the phone switches songs
const ART_HOLD_MS = 600;
let cafeSeenAt = 0;

/** Makes `copy` look like `source`, changing only what differs (so nothing flickers). */
function sync(source: Node, copy: Node) {
  if (source instanceof Element && copy instanceof Element) {
    for (const { name, value } of Array.from(source.attributes)) {
      if (copy.getAttribute(name) !== value) copy.setAttribute(name, value);
    }
    for (const { name } of Array.from(copy.attributes)) {
      if (!source.hasAttribute(name)) copy.removeAttribute(name);
    }
  } else if (source.nodeValue !== copy.nodeValue) {
    copy.nodeValue = source.nodeValue;
  }

  const wanted = Array.from(source.childNodes).filter((n) => !/^(AUDIO|VIDEO)$/.test(n.nodeName));
  wanted.forEach((child, i) => {
    const old = copy.childNodes[i];
    if (old && old.nodeName === child.nodeName) {
      sync(child, old);
      return;
    }
    const fresh = child.cloneNode(false);
    if (fresh instanceof HTMLImageElement) fresh.decoding = 'sync';
    if (old) copy.replaceChild(fresh, old);
    else copy.appendChild(fresh);
    sync(child, fresh);
  });
  while (copy.childNodes.length > wanted.length) copy.removeChild(copy.lastChild!);

  if (source instanceof HTMLElement && copy instanceof HTMLElement && source.scrollTop !== copy.scrollTop) {
    copy.scrollTop = source.scrollTop;
  }
  if (source instanceof HTMLCanvasElement && copy instanceof HTMLCanvasElement && source.width) {
    copy.getContext('2d')?.drawImage(source, 0, 0);
  }
}

/** Shows the still picture in `box` until the cafe has been on screen for a moment. */
function holdArt(box: HTMLElement) {
  if (!cafeSeenAt && getComputedStyle(box).visibility === 'visible') cafeSeenAt = performance.now();
  if (cafeSeenAt && performance.now() - cafeSeenAt >= ART_HOLD_MS) return false;
  if (!box.firstElementChild) {
    const art = document.createElement('img');
    art.dataset.tableArt = '';
    art.alt = '';
    art.decoding = 'sync';
    art.src = getAssetUrl(cafeSongArt);
    art.className = 'absolute inset-0 h-full w-full object-cover';
    box.appendChild(art);
  }
  return true;
}

/**
 * Keeps every `[data-table-screen]` box showing what the phone shows.
 * `glass` is where the screen lies on the phone, as fractions of its size.
 */
export function mirrorScreen(phone: HTMLElement, glass: { x: number; y: number; w: number; h: number }) {
  let frame = 0;

  const paint = () => {
    frame = 0;
    const boxes = Array.from(document.querySelectorAll<HTMLElement>('[data-table-screen]'));
    // every box gets the picture first, even while the phone is still in hand
    const ready = boxes.filter((box) => !holdArt(box));
    // while the phone is in hand the table is empty, so there is nothing to draw.
    // Putting it down changes the phone's attributes, which draws it at once.
    if (!phone.parentElement?.classList.contains('invisible')) return;
    const W = parseFloat(phone.style.width);
    const H = parseFloat(phone.style.height);
    if (!W || !H) return;
    ready.forEach((box) => {
      // the live screen replaces the picture within this same frame
      box.querySelector(':scope > [data-table-art]')?.remove();
      let copy = box.firstElementChild as HTMLElement | null;
      if (!copy) {
        copy = document.createElement('div');
        copy.inert = true;
        box.appendChild(copy);
      }
      copy.className = 'absolute left-0 top-0 [container-type:inline-size]';
      const transform = `scale(${box.offsetWidth / (W * glass.w)}, ${box.offsetHeight / (H * glass.h)}) translate(${-W * glass.x}px, ${-H * glass.y}px)`;
      copy.style.cssText = `width:${W}px;height:${H}px;--p:${W / 100}px;transform-origin:0 0;transform:${transform}`;
      // the children only: the phone's own place on the page stays its own
      const holder = copy;
      const wanted = Array.from(phone.children);
      wanted.forEach((child, i) => {
        let old = holder.children[i];
        if (!old || old.nodeName !== child.nodeName) {
          const fresh = child.cloneNode(false) as Element;
          if (old) holder.replaceChild(fresh, old);
          else holder.appendChild(fresh);
          old = fresh;
        }
        sync(child, old);
      });
      while (holder.children.length > wanted.length) holder.lastElementChild!.remove();
    });
  };
  const soon = () => {
    frame ||= requestAnimationFrame(paint);
  };

  const watcher = new MutationObserver(soon);
  watcher.observe(phone, { subtree: true, childList: true, attributes: true, characterData: true });
  // also catches boxes that appear later, and scrolling
  const timer = window.setInterval(soon, 250);
  soon();

  return () => {
    watcher.disconnect();
    window.clearInterval(timer);
    cancelAnimationFrame(frame);
  };
}
