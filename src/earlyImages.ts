// Downloads the large pictures quietly in the background, one at a time, so they
// are ready before their scene opens. It never holds up the loading curtain.
const pictures = Object.values(
  import.meta.glob('./*.webp', { eager: true, query: '?url', import: 'default' }),
) as string[];

// kept, so the browser can reuse each picture at once
const kept: HTMLImageElement[] = [];

const next = (i: number) => {
  if (i >= pictures.length) return;
  const img = new Image();
  img.onload = img.onerror = () => next(i + 1);
  img.src = pictures[i];
  kept.push(img);
};

window.setTimeout(() => next(0), 1500);
