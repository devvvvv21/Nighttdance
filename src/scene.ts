// Draws what the page is showing, scenery only, for the phone's camera.
// Only elements marked `data-shot` are drawn, so buttons, the zoom slider,
// the PIN pad and all writing can never end up in a picture.

// the product of the element's own opacity and that of everything around it
function visibility(el: Element) {
  let alpha = 1;
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (style.visibility === 'hidden' || style.display === 'none') return 0;
    alpha *= Number(style.opacity);
  }
  return alpha;
}

function drawImg(ctx: CanvasRenderingContext2D, img: HTMLImageElement, box: DOMRect) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!img.complete || !iw) return;
  const style = getComputedStyle(img);
  const fit = style.objectFit;
  let w = box.width;
  let h = box.height;
  if (fit === 'cover' || fit === 'contain') {
    const scale = (fit === 'cover' ? Math.max : Math.min)(box.width / iw, box.height / ih);
    w = iw * scale;
    h = ih * scale;
  }
  const [px, py] = style.objectPosition.split(' ').map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left, box.top, box.width, box.height);
  ctx.clip();
  ctx.drawImage(img, box.left + (box.width - w) * px, box.top + (box.height - h) * py, w, h);
  ctx.restore();
}

// the soft pink wash seen on the way from 3x to 4x
function drawWash(ctx: CanvasRenderingContext2D, box: DOMRect) {
  const x = box.left + box.width / 2;
  const y = box.top + box.height * 0.48;
  const wash = ctx.createRadialGradient(x, y, 0, x, y, Math.hypot(box.width / 2, box.height * 0.52));
  wash.addColorStop(0, '#fff0f4');
  wash.addColorStop(0.6, '#f9cfdc');
  wash.addColorStop(1, '#f3bccd');
  ctx.fillStyle = wash;
  ctx.fillRect(box.left, box.top, box.width, box.height);
}

export function drawScene(target: HTMLCanvasElement) {
  const ctx = target.getContext('2d');
  if (!ctx || !target.width || !target.height) return;
  const W = window.innerWidth;
  const H = window.innerHeight;
  // fill the viewfinder with the view, cropped evenly on the overflowing side
  const scale = Math.max(target.width / W, target.height / H);
  ctx.setTransform(scale, 0, 0, scale, (target.width - W * scale) / 2, (target.height - H * scale) / 2);
  ctx.globalAlpha = 1;

  const gate = document.querySelector('[data-shot="gate"]');
  let layers: Element[];
  if (gate) {
    // the entry screen's own background, behind its pictures
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    [
      [0, '#dee0ed'],
      [0.2, '#ecebf0'],
      [0.4, '#f5e6e3'],
      [0.6, '#fbf5e9'],
      [0.93, '#fcf6ea'],
      [1, '#e7e0c4'],
    ].forEach(([at, color]) => sky.addColorStop(at as number, color as string));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    layers = [...gate.querySelectorAll('[data-shot]')];
  } else {
    layers = [...document.querySelectorAll('[data-shot="site"]')];
  }

  for (const el of layers) {
    const alpha = visibility(el);
    const box = el.getBoundingClientRect();
    if (alpha < 0.01 || !box.width || !box.height) continue;
    ctx.globalAlpha = alpha;
    if (el instanceof HTMLImageElement) drawImg(ctx, el, box);
    else if (el instanceof HTMLCanvasElement) {
      if (el.width && el.height) ctx.drawImage(el, box.left, box.top, box.width, box.height);
    } else if (el.getAttribute('data-shot') === 'wash') drawWash(ctx, box);
    else {
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(box.left, box.top, box.width, box.height);
    }
  }
  ctx.globalAlpha = 1;
}
