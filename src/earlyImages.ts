// Every picture must be downloaded and decoded before the loading curtain lifts,
// so any picture missing from the preloader's own list is added to it here.
import { SCENE_IMAGE_URLS, UI_IMAGE_URLS } from './preloadRegistry';

const pictures = Object.values(
  import.meta.glob('./*.webp', { eager: true, query: '?url', import: 'default' }),
) as string[];

const listed = new Set([...SCENE_IMAGE_URLS, ...UI_IMAGE_URLS]);
SCENE_IMAGE_URLS.push(...pictures.filter((url) => !listed.has(url)));

// also warm each original address in the background, for the scenes that use it directly
const kept: HTMLImageElement[] = [];

const next = (i: number) => {
  if (i >= pictures.length) return;
  const img = new Image();
  img.onload = img.onerror = () => next(i + 1);
  img.src = pictures[i];
  kept.push(img);
};

window.setTimeout(() => next(0), 1500);
