// Shared realistic cherry blossom (sakura) petal renderer backed by our real
// botanical macro sprite atlas (6 distinct natural shapes) and tinted into
// 5 scene-matched 3-color palettes sampled directly from each tree's blossoms.
import sakuraPetalsAtlasUrl from './sakura-petals-atlas.webp';
import softPetalsAtlasUrl from './sakura-petals-soft.webp';

export const PETAL_ATLAS_URL = sakuraPetalsAtlasUrl;
export const SOFT_PETAL_ATLAS_URL = softPetalsAtlasUrl;
export const PETAL_ATLAS_COLS = 3;
export const PETAL_ATLAS_ROWS = 2;
export const PETAL_SPRITE_COUNT = PETAL_ATLAS_COLS * PETAL_ATLAS_ROWS;
const CELL_PX = 160;

// In each 160x160 cell, the visible petal spans ~85% of the cell height.
// drawSakuraPetal draws the cell at `size * 2.7`, so:
//   visiblePx = size * 2.7 * 0.85 = size * 2.295
export const PETAL_DRAW_MULT = 2.7;
const PETAL_VISIBLE_FRAC = 0.85;
export const PETAL_SIZE_DIVISOR = PETAL_DRAW_MULT * PETAL_VISIBLE_FRAC;

/** Convert a painted petal length (in source-image px) to drawSakuraPetal `size` for the current rendered image scale. */
export function petalSizeForScale(srcPetalPx: number, imgScale: number): number {
  return (srcPetalPx * imgScale) / PETAL_SIZE_DIVISOR;
}

export type PetalPaletteId = 'bench-back' | 'bench-pov' | 'tree-sit' | 'tree-pov' | 'pin';

// Three exact blossom hues [deep, mid, light] sampled from the interior petals
// of each of the 5 scene artworks so falling petals belong to their own tree.
export const PETAL_PALETTES: Record<PetalPaletteId, readonly [string, string, string]> = {
  'bench-back': ['#c472a7', '#d988b8', '#f0aacb'],
  'bench-pov': ['#c3749e', '#d78db3', '#f4b8cd'],
  'tree-sit': ['#e194a5', '#f3b0bd', '#fcd2d5'],
  'tree-pov': ['#c67393', '#d888a6', '#f7b1c5'],
  'pin': ['#e1afb1', '#f5caca', '#fbdad8'],
};

// Average luminance of opaque pixels in sakura-petals-atlas.webp (measured ~0.744).
// Centering contrast around it preserves organic veins while pinning average color to target hex.
const ATLAS_AVG_LUM = 0.744;

// Gentle moonlight grading for scenes that transition from twilight to night.
const WARM_GAIN: [number, number, number] = [1.0, 1.0, 1.0];
const MOON_GAIN: [number, number, number] = [0.84, 0.76, 0.91];

export interface PetalVariant {
  spriteIdx: number; // 0..5 distinct natural sakura petal shape
  colorIdx: 0 | 1 | 2; // 0 = deep, 1 = mid, 2 = light from active scene palette
  flipX: 1 | -1;     // horizontal mirror for 12 natural silhouettes
  shade: number;     // kept for compatibility; subtle brightness depth
  aspect: number;    // 0.90..1.10 gentle organic proportion variation
}

export function pickPetalVariant(): PetalVariant {
  const r = Math.random();
  // Balanced natural mix: slightly favoring mid, with clear deep & light highlights
  const colorIdx: 0 | 1 | 2 = r < 0.28 ? 0 : r < 0.68 ? 1 : 2;
  return {
    spriteIdx: Math.floor(Math.random() * PETAL_SPRITE_COUNT),
    colorIdx,
    flipX: Math.random() < 0.5 ? 1 : -1,
    shade: 0.84 + Math.random() * 0.16,
    aspect: 0.90 + Math.random() * 0.20,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

let sourceImg: HTMLImageElement | null = null;
let sourceLoaded = false;
let sourceData: ImageData | null = null;
const readyListeners = new Set<() => void>();

interface CachedAtlas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  lastNightMix: number;
}
const bakedAtlases = new Map<string, CachedAtlas>();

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
      bakedAtlases.forEach((entry) => {
        entry.lastNightMix = -1;
      });
      readyListeners.forEach((fn) => fn());
      readyListeners.clear();
    };
    img.src = sakuraPetalsAtlasUrl;
    sourceImg = img;
  }
  return sourceLoaded;
}

// Keep compatibility with existing callers/preloaders
export function ensureSoftPetalAtlas(onReady?: () => void): boolean {
  return ensurePetalAtlas(onReady);
}

function getTintedAtlas(
  paletteId: PetalPaletteId,
  colorIdx: 0 | 1 | 2,
  nightMix: number,
): HTMLCanvasElement | null {
  if (!sourceLoaded || !sourceImg) return null;
  const clampedMix = Math.max(0, Math.min(1, nightMix));
  const key = `${paletteId}:${colorIdx}`;
  let cached = bakedAtlases.get(key);

  if (!cached) {
    const canvas = document.createElement('canvas');
    canvas.width = sourceImg.naturalWidth || PETAL_ATLAS_COLS * CELL_PX;
    canvas.height = sourceImg.naturalHeight || PETAL_ATLAS_ROWS * CELL_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    cached = { canvas, ctx, lastNightMix: -1 };
    bakedAtlases.set(key, cached);
  }

  // Only re-bake when lighting actually shifts enough to perceive
  if (Math.abs(clampedMix - cached.lastNightMix) > 0.03) {
    const [tr, tg, tb] = hexToRgb(PETAL_PALETTES[paletteId][colorIdx]);
    const gr = WARM_GAIN[0] + (MOON_GAIN[0] - WARM_GAIN[0]) * clampedMix;
    const gg = WARM_GAIN[1] + (MOON_GAIN[1] - WARM_GAIN[1]) * clampedMix;
    const gb = WARM_GAIN[2] + (MOON_GAIN[2] - WARM_GAIN[2]) * clampedMix;

    if (sourceData) {
      const out = cached.ctx.createImageData(sourceData.width, sourceData.height);
      const src = sourceData.data;
      const dst = out.data;
      for (let i = 0; i < src.length; i += 4) {
        const a = src[i + 3];
        if (a === 0) {
          dst[i + 3] = 0;
          continue;
        }
        const lum = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
        const shading = Math.max(0.84, Math.min(1.12, 1 + (lum - ATLAS_AVG_LUM) * 1.45));
        dst[i] = Math.min(255, Math.round(tr * shading * gr));
        dst[i + 1] = Math.min(255, Math.round(tg * shading * gg));
        dst[i + 2] = Math.min(255, Math.round(tb * shading * gb));
        dst[i + 3] = a;
      }
      cached.ctx.putImageData(out, 0, 0);
    } else {
      cached.ctx.clearRect(0, 0, cached.canvas.width, cached.canvas.height);
      cached.ctx.drawImage(sourceImg, 0, 0);
    }

    cached.lastNightMix = clampedMix;
  }

  return cached.canvas;
}

// Crisp fallback obovate sakura silhouette (used only during first frames before atlas decode)
function drawFallbackSakura(ctx: CanvasRenderingContext2D, s: number, color: string) {
  ctx.fillStyle = color;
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
  options?: { resting?: boolean; soft?: boolean; palette?: PetalPaletteId },
) {
  const paletteId: PetalPaletteId =
    options?.palette ?? (options?.soft ? 'pin' : 'tree-pov');
  const ready = ensurePetalAtlas();
  const atlas = ready ? getTintedAtlas(paletteId, variant.colorIdx, nightMix) : null;

  if (!atlas) {
    ctx.save();
    ctx.scale(variant.flipX, variant.aspect);
    drawFallbackSakura(ctx, size, PETAL_PALETTES[paletteId][variant.colorIdx]);
    ctx.restore();
    return;
  }

  const col = variant.spriteIdx % PETAL_ATLAS_COLS;
  const row = Math.floor(variant.spriteIdx / PETAL_ATLAS_COLS);
  const cellW = atlas.width / PETAL_ATLAS_COLS;
  const cellH = atlas.height / PETAL_ATLAS_ROWS;
  const sx = col * cellW;
  const sy = row * cellH;

  const drawSize = size * PETAL_DRAW_MULT;

  ctx.save();
  if (options?.resting) {
    // Whisper-soft contact shadow so resting petals sit naturally ON grass/clothes/shoes
    ctx.fillStyle = 'rgba(18, 10, 22, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, drawSize * 0.08, drawSize * 0.34, drawSize * 0.20, 0, 0, Math.PI * 2);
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
