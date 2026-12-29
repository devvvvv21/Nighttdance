// Shared realistic cherry blossom (sakura) petal renderer backed by a real
// botanical macro sprite atlas (6 distinct natural shapes & rich pink shades).
import sakuraPetalsAtlasUrl from './sakura-petals-atlas.webp';
import softPetalsAtlasUrl from './sakura-petals-soft.webp';

export const PETAL_ATLAS_URL = sakuraPetalsAtlasUrl;
export const SOFT_PETAL_ATLAS_URL = softPetalsAtlasUrl;
export const PETAL_ATLAS_COLS = 3;
export const PETAL_ATLAS_ROWS = 2;
export const PETAL_SPRITE_COUNT = PETAL_ATLAS_COLS * PETAL_ATLAS_ROWS;
const CELL_PX = 160;

// Subtle natural color-tone steps from warm twilight sakura pink (0)
// to cool moonlit dusty-rose sakura (1). Never washes out to white.
const WARM_GAIN: [number, number, number] = [1.0, 1.0, 1.0];
const MOON_GAIN: [number, number, number] = [0.80, 0.72, 0.88];

// Gentle fallback rose shades used only during the first frames before atlas decode
const FALLBACK_COLORS = [
  '#ee96b0',
  '#f3a0b8',
  '#f8b0c2',
  '#e88aaa',
  '#fabccb',
  '#f09cb4',
];

export interface PetalVariant {
  spriteIdx: number; // 0..5 distinct natural sakura petal shape/shade
  flipX: 1 | -1;     // horizontal mirror for 12 natural silhouettes
  shade: number;     // 0.78..1.00 subtle natural brightness multiplier (never >1)
  aspect: number;    // 0.90..1.10 gentle organic proportion variation
}

export function pickPetalVariant(): PetalVariant {
  return {
    spriteIdx: Math.floor(Math.random() * PETAL_SPRITE_COUNT),
    flipX: Math.random() < 0.5 ? 1 : -1,
    // Strictly <= 1.0 so petals keep rich authentic sakura color and never clip white
    shade: 0.84 + Math.random() * 0.16,
    aspect: 0.90 + Math.random() * 0.20,
  };
}

let sourceImg: HTMLImageElement | null = null;
let sourceLoaded = false;
let sourceData: ImageData | null = null;
const readyListeners = new Set<() => void>();

// Single cached night-graded offscreen atlas (480x320) so rendering 100+ petals is instant
let tintedCanvas: HTMLCanvasElement | null = null;
let tintedCtx: CanvasRenderingContext2D | null = null;
let lastBakedNightMix = -1;

// Slightly darker variant atlas (shade <= 0.86) for natural per-petal depth
let shadedCanvas: HTMLCanvasElement | null = null;
let shadedCtx: CanvasRenderingContext2D | null = null;
let lastBakedShadedMix = -1;

export function ensurePetalAtlas(onReady?: () => void): boolean {
  if (onReady && !sourceLoaded) {
    readyListeners.add(onReady);
  }
  if (!sourceImg && typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      sourceLoaded = true;
      try {
        const scratch = document.createElement('canvas');
        scratch.width = img.naturalWidth || PETAL_ATLAS_COLS * CELL_PX;
        scratch.height = img.naturalHeight || PETAL_ATLAS_ROWS * CELL_PX;
        const sctx = scratch.getContext('2d');
        if (sctx) {
          sctx.drawImage(img, 0, 0);
          sourceData = sctx.getImageData(0, 0, scratch.width, scratch.height);
        }
      } catch {
        sourceData = null;
      }
      lastBakedNightMix = -1;
      lastBakedShadedMix = -1;
      readyListeners.forEach((fn) => fn());
      readyListeners.clear();
    };
    img.src = sakuraPetalsAtlasUrl;
    sourceImg = img;
  }
  return sourceLoaded;
}

function getGradedAtlas(nightMix: number, extraDim: number): HTMLCanvasElement | null {
  if (!sourceLoaded || !sourceImg) return null;
  const clampedMix = Math.max(0, Math.min(1, nightMix));

  const isShaded = extraDim < 0.99;
  let canvas = isShaded ? shadedCanvas : tintedCanvas;
  let ctx = isShaded ? shadedCtx : tintedCtx;
  const lastMix = isShaded ? lastBakedShadedMix : lastBakedNightMix;

  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = sourceImg.naturalWidth || PETAL_ATLAS_COLS * CELL_PX;
    canvas.height = sourceImg.naturalHeight || PETAL_ATLAS_ROWS * CELL_PX;
    ctx = canvas.getContext('2d');
    if (isShaded) {
      shadedCanvas = canvas;
      shadedCtx = ctx;
    } else {
      tintedCanvas = canvas;
      tintedCtx = ctx;
    }
  }
  if (!ctx) return null;

  // Only re-bake when lighting actually shifts enough to perceive
  if (Math.abs(clampedMix - lastMix) > 0.03) {
    const gr = (WARM_GAIN[0] + (MOON_GAIN[0] - WARM_GAIN[0]) * clampedMix) * extraDim;
    const gg = (WARM_GAIN[1] + (MOON_GAIN[1] - WARM_GAIN[1]) * clampedMix) * extraDim;
    const gb = (WARM_GAIN[2] + (MOON_GAIN[2] - WARM_GAIN[2]) * clampedMix) * extraDim;

    if (sourceData) {
      const out = ctx.createImageData(sourceData.width, sourceData.height);
      const src = sourceData.data;
      const dst = out.data;
      for (let i = 0; i < src.length; i += 4) {
        const a = src[i + 3];
        if (a === 0) {
          dst[i + 3] = 0;
          continue;
        }
        dst[i] = Math.min(255, Math.round(src[i] * gr));
        dst[i + 1] = Math.min(255, Math.round(src[i + 1] * gg));
        dst[i + 2] = Math.min(255, Math.round(src[i + 2] * gb));
        dst[i + 3] = a;
      }
      ctx.putImageData(out, 0, 0);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(sourceImg, 0, 0);
    }

    if (isShaded) lastBakedShadedMix = clampedMix;
    else lastBakedNightMix = clampedMix;
  }

  return canvas;
}

// The PIN page's tree is a paler blush, so it has its own set of the same petals.
let softImg: HTMLImageElement | null = null;

export function ensureSoftPetalAtlas(onReady?: () => void): HTMLImageElement | null {
  if (!softImg && typeof Image !== 'undefined') {
    softImg = new Image();
    softImg.src = softPetalsAtlasUrl;
  }
  if (softImg?.complete && softImg.naturalWidth) return softImg;
  if (onReady) softImg?.addEventListener('load', onReady, { once: true });
  return null;
}

// Crisp fallback obovate sakura silhouette (never a heart, never pure white)
function drawFallbackSakura(
  ctx: CanvasRenderingContext2D,
  s: number,
  spriteIdx: number,
  color?: string,
) {
  ctx.fillStyle = color ?? FALLBACK_COLORS[spriteIdx % FALLBACK_COLORS.length];
  ctx.beginPath();
  ctx.moveTo(0, s * 1.15);
  ctx.bezierCurveTo(-s * 0.48, s * 0.65, -s * 0.66, -s * 0.35, -s * 0.24, -s * 0.96);
  ctx.quadraticCurveTo(-s * 0.08, -s * 1.05, 0, -s * 0.78);
  ctx.quadraticCurveTo(s * 0.08, -s * 1.05, s * 0.28, -s * 0.94);
  ctx.bezierCurveTo(s * 0.64, -s * 0.32, s * 0.42, s * 0.62, 0, s * 1.15);
  ctx.closePath();
  ctx.fill();
}

export function drawSakuraPetal(
  ctx: CanvasRenderingContext2D,
  size: number,
  variant: PetalVariant,
  nightMix: number,
  options?: { resting?: boolean; soft?: boolean },
) {
  const ready = !options?.soft && ensurePetalAtlas();
  // Use slightly dimmer atlas for half the petals to create rich layered depth
  const useShaded = variant.shade < 0.89;
  const atlas = options?.soft
    ? ensureSoftPetalAtlas()
    : ready
      ? getGradedAtlas(nightMix, useShaded ? 0.94 : 1.0)
      : null;

  if (!atlas) {
    ctx.save();
    ctx.scale(variant.flipX, variant.aspect);
    drawFallbackSakura(ctx, size, variant.spriteIdx, options?.soft ? '#f2bcc1' : undefined);
    ctx.restore();
    return;
  }

  const col = variant.spriteIdx % PETAL_ATLAS_COLS;
  const row = Math.floor(variant.spriteIdx / PETAL_ATLAS_COLS);
  const cellW = atlas.width / PETAL_ATLAS_COLS;
  const cellH = atlas.height / PETAL_ATLAS_ROWS;
  const sx = col * cellW;
  const sy = row * cellH;

  // Match the visual scale of the painted sakura petals in the scene artwork
  const drawSize = size * 2.7;

  ctx.save();
  if (options?.resting) {
    // Whisper-soft contact shadow so resting petals sit naturally ON grass/clothes/shoes
    ctx.fillStyle = 'rgba(18, 10, 22, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, drawSize * 0.08, drawSize * 0.36, drawSize * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.scale(variant.flipX, variant.aspect);
  ctx.drawImage(
    atlas,
    sx,
    sy,
    cellW,
    cellH,
    -drawSize / 2,
    -drawSize / 2,
    drawSize,
    drawSize,
  );
  ctx.restore();
}
