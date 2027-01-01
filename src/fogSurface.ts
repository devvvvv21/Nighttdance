// The mist on the cafe window. It knows how much steam has settled and where a
// finger has wiped it, and paints that onto a canvas lying flat on the glass.
import fogPicture from './window-fog.webp';
import { traceHandwriting, type Handwriting } from './handwriting';

/** Size of the flat pane of glass, before it is laid into the picture. */
export const FOG_W = 360;
export const FOG_H = 720;
const DETAIL = 2;

// the wiped marks are kept as plain numbers: canvas pixels round off, and would
// leave ghosts of old writing that never fade
const GRID_W = 216;
const GRID_H = 432;
const CELL = FOG_W / GRID_W;

const MOST_FOG = 0.93;
const MOST_CLEAR = 0.97;
// wiped glass stays wet, which darkens it a little: without this, writing in front
// of the bright sky could not be read
const WET = [96, 62, 30];
const WET_MARK = 0.24;
const WET_WRITING = 0.62;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

function softNoise(seed: number, cells: number) {
  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return (x: number, y: number) => {
    const gx = (x / GRID_W) * cells;
    const gy = (y / GRID_W) * cells;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = smoothstep(gx - ix);
    const fy = smoothstep(gy - iy);
    const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
    const bottom = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  };
}

/** The view through fogged glass: the picture's own light, blurred and milky, with fine beads. */
function paintHaze(picture: HTMLImageElement) {
  const haze = document.createElement('canvas');
  haze.width = FOG_W * DETAIL;
  haze.height = FOG_H * DETAIL;
  const ctx = haze.getContext('2d');
  if (!ctx) return haze;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, 0, 0, haze.width, haze.height);

  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const tileCtx = tile.getContext('2d');
  if (tileCtx) {
    const grain = tileCtx.createImageData(256, 256);
    for (let i = 0; i < grain.data.length; i += 4) {
      const bright = Math.random() > 0.5;
      grain.data[i] = bright ? 255 : 96;
      grain.data[i + 1] = bright ? 250 : 78;
      grain.data[i + 2] = bright ? 240 : 58;
      grain.data[i + 3] = Math.random() * 20;
    }
    tileCtx.putImageData(grain, 0, 0);
    ctx.fillStyle = ctx.createPattern(tile, 'repeat') ?? 'transparent';
    ctx.fillRect(0, 0, haze.width, haze.height);
  }
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * haze.width;
    const y = Math.random() * haze.height;
    const r = .5 + 3.8 * Math.random() ** 7;
    const glint = ctx.createLinearGradient(x, y - r, x, y + r);
    glint.addColorStop(0, 'rgba(103,74,46,.26)');
    glint.addColorStop(.45, 'rgba(116,88,60,.06)');
    glint.addColorStop(1, 'rgba(255,255,246,.86)');
    ctx.fillStyle = glint;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (1 + Math.random() * .38), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  return haze;
}

export type Drop = { x: number; y: number; fromY: number; size: number };

export function createFogSurface() {
  const wiped = new Float32Array(GRID_W * GRID_H);
  const arrival = new Float32Array(GRID_W * GRID_H); // when each spot mists over, 0..1
  const thickness = new Float32Array(GRID_W * GRID_H);
  const broad = softNoise(3, 3);
  const patchy = softNoise(11, 9);
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const i = y * GRID_W + x;
      const cloud = broad(x, y) * 0.65 + patchy(x, y) * 0.35;
      // steam from the cup settles low on the glass first
      const rim = Math.exp(-Math.min(x, y, GRID_W - x, GRID_H - y) / 24);
      arrival[i] = clamp01((1 - y / GRID_H) * 0.41 + cloud * 0.45 - rim * .2);
      thickness[i] = MOST_FOG * Math.min(1, .63 + cloud * .3 + rim * .17);
    }
  }

  const grid = () => {
    const canvas = document.createElement('canvas');
    canvas.width = GRID_W;
    canvas.height = GRID_H;
    const ctx = canvas.getContext('2d');
    return ctx && { canvas, ctx, image: ctx.createImageData(GRID_W, GRID_H) };
  };
  const mist = grid();
  const wet = grid();
  for (let i = 0; wet && i < wet.image.data.length; i += 4) wet.image.data.set(WET, i);

  let haze: HTMLCanvasElement | null = null;
  const picture = new Image();
  picture.crossOrigin = 'anonymous';
  picture.onload = () => {
    haze = paintHaze(picture);
  };
  picture.src = fogPicture;

  return {
    get ready() {
      return haze !== null;
    },

    /** Wipes the glass along a finger's path, softly at the edges. */
    wipe(ax: number, ay: number, bx: number, by: number, radius: number) {
      const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - radius) / CELL));
      const x1 = Math.min(GRID_W - 1, Math.ceil((Math.max(ax, bx) + radius) / CELL));
      const y0 = Math.max(0, Math.floor((Math.min(ay, by) - radius) / CELL));
      const y1 = Math.min(GRID_H - 1, Math.ceil((Math.max(ay, by) + radius) / CELL));
      const dx = bx - ax;
      const dy = by - ay;
      const span = dx * dx + dy * dy || 1;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = (x + 0.5) * CELL - ax;
          const py = (y + 0.5) * CELL - ay;
          const along = clamp01((px * dx + py * dy) / span);
          const away = Math.hypot(px - dx * along, py - dy * along) / radius;
          const amount = 1 - smoothstep((away - 0.35) / 0.65);
          const i = y * GRID_W + x;
          if (amount > wiped[i]) wiped[i] = amount;
        }
      }
    },

    /** Lets a little mist return; `amount` 1 would cover everything again. False once nothing is left to cover. */
    settle(amount: number) {
      let marks = false;
      for (let i = 0; i < wiped.length; i++) {
        if (wiped[i] <= 0) continue;
        wiped[i] = Math.max(0, wiped[i] - amount);
        marks = true;
      }
      return marks;
    },

    paint(
      canvas: HTMLCanvasElement,
      level: number,
      writing: { text: Handwriting; ms: number; drop: Drop | null } | null,
    ) {
      const ctx = canvas.getContext('2d');
      if (!ctx || !mist || !wet || !haze) return;
      for (let i = 0; i < wiped.length; i++) {
        const fog = smoothstep((level * 1.6 - arrival[i]) / 0.6) * thickness[i];
        const clear = smoothstep(wiped[i]);
        mist.image.data[i * 4 + 3] = fog * (1 - clear * MOST_CLEAR) * 255;
        wet.image.data[i * 4 + 3] = fog * clear * WET_MARK * 255;
      }
      mist.ctx.putImageData(mist.image, 0, 0);
      wet.ctx.putImageData(wet.image, 0, 0);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(haze, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(mist.canvas, 0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(wet.canvas, 0, 0, canvas.width, canvas.height);
      if (writing) {
        ctx.setTransform(DETAIL, 0, 0, DETAIL, 0, 0);
        paintWriting(ctx, writing.text, writing.ms);
        if (writing.drop) paintDrop(ctx, writing.drop);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

function paintWriting(ctx: CanvasRenderingContext2D, text: Handwriting, ms: number) {
  const path = new Path2D();
  traceHandwriting(path, text, ms);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, alpha] of [[1.9, 0.18], [1.45, 0.34], [1.05, 0.6], [0.7, 0.8]]) {
    ctx.lineWidth = text.lineWidth * width;
    ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.stroke(path);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.translate(0, text.lineWidth * .24);
  ctx.lineWidth = text.lineWidth * 1.18;
  ctx.strokeStyle = 'rgba(255,248,226,.27)';
  ctx.stroke(path);
  ctx.restore();
  for (const width of [1.15, 0.8]) {
    ctx.lineWidth = text.lineWidth * width;
    ctx.strokeStyle = `rgba(${WET.join(', ')}, ${WET_WRITING / 2})`;
    ctx.stroke(path);
  }
}

function paintDrop(ctx: CanvasRenderingContext2D, { x, y, fromY, size }: Drop) {
  // the thin clear trail it leaves, wandering as water does
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  for (const [width, alpha] of [[1.1, 0.3], [0.6, 0.75]]) {
    ctx.beginPath();
    ctx.moveTo(x, fromY);
    for (let at = fromY; at < y; at += 3) ctx.lineTo(x + Math.sin((at - fromY) * 0.09) * 0.9, at);
    ctx.lineTo(x, y);
    ctx.lineWidth = size * width;
    ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.stroke();
  }

  const bead = new Path2D();
  bead.moveTo(x, y - size * 1.9);
  bead.bezierCurveTo(x + size * 0.5, y - size * 0.9, x + size, y - size * 0.4, x + size, y + size * 0.15);
  bead.arc(x, y + size * 0.15, size, 0, Math.PI);
  bead.bezierCurveTo(x - size, y - size * 0.4, x - size * 0.5, y - size * 0.9, x, y - size * 1.9);
  ctx.fillStyle = '#000';
  ctx.fill(bead);

  // a bead of water holds the light upside down: dark above, bright below
  ctx.globalCompositeOperation = 'source-over';
  const body = ctx.createLinearGradient(0, y - size * 1.6, 0, y + size * 1.2);
  body.addColorStop(0, 'rgba(70, 48, 26, 0.1)');
  body.addColorStop(0.5, 'rgba(70, 48, 26, 0.42)');
  body.addColorStop(0.8, 'rgba(226, 190, 138, 0.35)');
  body.addColorStop(1, 'rgba(255, 244, 220, 0.85)');
  ctx.fillStyle = body;
  ctx.fill(bead);
  ctx.fillStyle = 'rgba(255, 252, 244, 0.95)';
  ctx.beginPath();
  ctx.ellipse(x - size * 0.34, y - size * 0.2, size * 0.17, size * 0.3, 0.4, 0, Math.PI * 2);
  ctx.fill();
}
