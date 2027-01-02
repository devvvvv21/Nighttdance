import { useEffect, useRef, useState, type RefObject } from 'react';
import { Eye, Music, User } from 'lucide-react';
import treeSitImg from './tree-sit.webp';
import treePovFog from './tree-pov-fog.webp';
import treePovClear from './tree-pov-clear.webp';
import treePovSunset from './tree-pov-sunset.webp';
import treePovDusk from './tree-pov-dusk.webp';
import treePovMoonMask from './tree-pov-moon-mask.webp';
import moonImg from './moon.webp';
import {
  drawSakuraPetal,
  ensurePetalAtlas,
  petalSizeForScale,
  pickPetalVariant,
  type PetalVariant,
} from './petals';
import { getStoryAtmosphereCurve, type StoryPhase } from './storyMoment';

const SCENE_W = 940;
const SCENE_H = 1672;
// Painted disc just above the ridge in tree-pov-clear.webp.
const SUN_U = 733 / 941;
const SUN_V = 641 / 1672;
const MOON_RADIUS_FRAC = 0.056;
const MASK_HEIGHT = 0.48;

function makeMoonGlow() {
  const glow = document.createElement('canvas');
  glow.width = glow.height = 512;
  const ctx = glow.getContext('2d')!;
  const light = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  // Continuous falloffs in disc radii: ivory scatter close to the limb, blue farther out.
  for (let i = 0; i <= 128; i++) {
    const r = i / 16;
    const warm = Math.exp(-0.45 * r * r);
    const alpha = 0.65 * warm + 0.23 * Math.exp(-0.12 * r * r);
    light.addColorStop(i / 128, `rgba(${165 + 90 * warm}, ${191 + 48 * warm}, ${250 - 29 * warm}, ${alpha})`);
  }
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 512, 512);
  return glow;
}

function makeCanopyLight(mask: HTMLImageElement) {
  const light = document.createElement('canvas');
  light.width = SCENE_W / 2;
  light.height = Math.round(SCENE_H * MASK_HEIGHT / 2);
  const ctx = light.getContext('2d')!;
  // Sample sky exposure just above each leaf. Only upward-facing edges catch light.
  ctx.drawImage(mask, 0, 0, light.width, light.height);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.filter = 'blur(4px)';
  ctx.drawImage(mask, 0, 4, light.width, light.height);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  const tint = ctx.createRadialGradient(123, 265, 0, 123, 265, 95);
  tint.addColorStop(0, 'rgba(241, 232, 207, 0.28)');
  tint.addColorStop(0.55, 'rgba(203, 215, 246, 0.09)');
  tint.addColorStop(1, 'rgba(203, 215, 246, 0)');
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, light.width, light.height);
  return light;
}

function drawMoonReflection(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, span: number, exposure: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, span);
  const sheen = ctx.createRadialGradient(0, 0.51, 0, 0, 0.51, 0.51);
  sheen.addColorStop(0, 'rgba(223, 225, 249, 0.19)');
  sheen.addColorStop(1, 'rgba(185, 204, 245, 0)');
  ctx.globalAlpha = exposure;
  ctx.fillStyle = sheen;
  ctx.scale(3.4, 1);
  ctx.fillRect(-0.52, 0, 1.04, 1.02);
  ctx.scale(1 / 3.4, 1);
  const glint = ctx.createLinearGradient(-1, 0, 1, 0);
  glint.addColorStop(0, 'rgba(233, 228, 245, 0)');
  glint.addColorStop(0.5, 'rgba(255, 242, 218, 0.62)');
  glint.addColorStop(1, 'rgba(233, 228, 245, 0)');
  ctx.fillStyle = glint;
  for (let i = 0; i < 40; i++) {
    const phase = i * 2.4;
    const depth = (i + 0.5 + 0.34 * Math.sin(phase)) / 40;
    const wave = Math.sin(time * 1.25 + phase);
    const width = 0.12 + (0.5 + 0.3 * Math.sin(phase * 3)) * depth + 0.07 * wave;
    ctx.save();
    ctx.translate((0.15 + depth * 0.35) * Math.sin(phase * 5) + 0.08 * wave, depth);
    ctx.scale(width, 1);
    ctx.globalAlpha = exposure * Math.sin(depth * Math.PI) * (0.58 + 0.32 * wave);
    ctx.fillRect(-1, 0, 2, 0.009 + depth * 0.014);
    ctx.restore();
  }
  ctx.restore();
}

// Shoreline curve (water ends, grassy bank begins) in normalized image coordinates
const BANK_POINTS: Array<[number, number]> = [
  [0.0, 0.565],
  [0.2, 0.568],
  [0.32, 0.59],
  [0.42, 0.655],
  [0.55, 0.692],
  [0.7, 0.705],
  [0.85, 0.72],
  [1.0, 0.735],
];

function bankYAt(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  for (let i = 1; i < BANK_POINTS.length; i++) {
    const [bx, by] = BANK_POINTS[i];
    if (c <= bx) {
      const [ax, ay] = BANK_POINTS[i - 1];
      return ay + ((c - ax) / (bx - ax)) * (by - ay);
    }
  }
  return BANK_POINTS[BANK_POINTS.length - 1][1];
}

// Accurate normalized hit regions for the guy's visible body in tree-pov-*.webp
// so falling heart petals can gently land and rest on his lap, legs, shoes, and arm.
function isOnGuyBody(u: number, v: number): boolean {
  // Left forearm, watch & hand resting across left knee
  if (u >= 0.0 && u <= 0.45 && v >= 0.685 && v <= 0.768) {
    const centerV = 0.732 - Math.sin(Math.min(1, u / 0.45) * Math.PI) * 0.022;
    if (Math.abs(v - centerV) <= 0.042) return true;
  }
  // Left black pants / thigh / knee
  if (u >= 0.0 && u <= 0.58 && v >= 0.755 && v <= 1.0) {
    const topEdge =
      u < 0.28 ? 0.762 : 0.762 + ((u - 0.28) / 0.3) * 0.165;
    if (v >= topEdge) return true;
  }
  // White right shoe peeking out
  if (u >= 0.635 && u <= 0.765 && v >= 0.812 && v <= 0.905) return true;
  // Right black pants / thigh / knee
  if (u >= 0.65 && u <= 1.0 && v >= 0.825 && v <= 1.0) {
    const topEdge =
      u < 0.85 ? 0.828 + (0.85 - u) * 0.24 : 0.828 + (u - 0.85) * 0.18;
    if (v >= topEdge) return true;
  }
  return false;
}

function getCoverTransform(w: number, h: number) {
  const scale = Math.max(w / SCENE_W, h / SCENE_H);
  const drawW = SCENE_W * scale;
  const drawH = SCENE_H * scale;
  return {
    ox: (w - drawW) * 0.5,
    oy: Math.max(h - drawH, h * 0.3 - SUN_V * drawH), // keep the ridge in frame on wide screens
    drawW,
    drawH,
    scale,
  };
}

interface FreePetal {
  x: number; // 0..1 viewport fraction
  y: number; // 0..1 viewport fraction
  age: number; // seconds since it left its blossom
  vx: number;
  vy: number;
  swirl: number;
  spin: number;
  phase: number;
  srcSize: number; // painted petal length in source-image px (940x1672)
  variant: PetalVariant;
  depth: number; // 0 = distant soft, 1 = close larger
  alpha: number;
  // Landing destination depth relative to the shoreline at the petal's ACTUAL x
  willLand: boolean;
  landDepth: number;
  // Non-landing POV petals gently fade away around 65%..80% down the viewport
  fadeStartY: number;
}

export interface RestingPetal {
  u: number; // normalized scene image X (0..1)
  v: number; // normalized scene image Y (0..1)
  angle: number;
  flat: number;
  srcSize: number; // painted petal length in source-image px
  variant: PetalVariant;
  surface: 'ground' | 'guy';
}

interface Star {
  x: number;
  y: number;
  r: number;
  twinkleSpeed: number;
  phase: number;
  baseAlpha: number;
  tint: string;
}

interface GoldenMote {
  x: number; // 0..1
  y: number; // 0..1
  vy: number;
  vx: number;
  r: number;
  phase: number;
  alpha: number;
}

interface MistRibbon {
  y: number; // 0..1
  h: number;
  speed: number;
  phase: number;
  alpha: number;
  dir: number;
}

const MAX_RESTING_GROUND = 48;
const MAX_RESTING_GUY = 14;

// Where the painted blossoms are, in image coordinates: petals are only born here.
const POV_BLOSSOMS: Array<[number, number]> = [
  [0.04, 0.02], [0.04, 0.06], [0.04, 0.1], [0.04, 0.17], [0.1, 0.02], [0.1, 0.1],
  [0.11, 0.21], [0.17, 0.02], [0.17, 0.06], [0.24, 0.03], [0.31, 0.02], [0.31, 0.06],
  [0.31, 0.1], [0.38, 0.02], [0.38, 0.06], [0.38, 0.1], [0.45, 0.02], [0.45, 0.13],
  [0.52, 0.13], [0.59, 0.03], [0.66, 0.02], [0.66, 0.06], [0.72, 0.05],
];
const BACK_BLOSSOMS: Array<[number, number]> = [
  [0.04, 0.06], [0.04, 0.18], [0.04, 0.3], [0.1, 0.1], [0.1, 0.25], [0.1, 0.33],
  [0.17, 0.1], [0.17, 0.17], [0.17, 0.25], [0.24, 0.14], [0.24, 0.3], [0.24, 0.37],
  [0.24, 0.48], [0.31, 0.1], [0.31, 0.21], [0.31, 0.33], [0.31, 0.48], [0.38, 0.22],
  [0.38, 0.33], [0.38, 0.41], [0.38, 0.48], [0.45, 0.18], [0.45, 0.37], [0.52, 0.33],
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** A new petal leaving a blossom; `w`/`h` are the on-screen size of the scene. */
function makePetal(pov: boolean, w: number, h: number): FreePetal {
  const depth = Math.pow(Math.random(), 0.85);
  const points = pov ? POV_BLOSSOMS : BACK_BLOSSOMS;
  const [u, v] = points[Math.floor(Math.random() * points.length)];
  const { ox, oy, drawW, drawH } = getCoverTransform(w, h);
  // the back view is pinned bottom-left, the close look bottom-centre
  const px = (pov ? ox : 0) + (u + (Math.random() - 0.5) * 0.06) * drawW;
  const py = oy + (v + (Math.random() - 0.5) * 0.035) * drawH;

  return {
    // on wide screens the branches are cropped away, so fall in from just above
    x: Math.min(1, Math.max(-0.05, px / w)),
    y: Math.max(-0.04, py / h),
    age: 0,
    vx: 0.004 + Math.random() * 0.055 + depth * 0.012,
    vy: 0.038 + depth * 0.04 + Math.random() * 0.02,
    swirl: 0.006 + Math.random() * 0.016,
    spin: (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 1.45),
    phase: Math.random() * Math.PI * 2,
    // Calibrated to the painted petals on each tree (src px): smaller in back view
    srcSize: pov ? 12 + depth * 10 : 10 + depth * 8,
    variant: pickPetalVariant(),
    depth,
    alpha: 0.72 + depth * 0.26,
    // Only ~20% of POV petals settle so the grass & lap stay lightly scattered
    willLand: Math.random() < 0.20,
    landDepth: Math.pow(Math.random(), 0.88),
    fadeStartY: 0.65 + Math.random() * 0.15,
  };
}

/** Petals already part of the way down, so the scene doesn't start empty. */
function prewarmPetals(count: number, pov: boolean, w: number, h: number): FreePetal[] {
  const petals: FreePetal[] = [];
  for (let i = 0; i < count; i++) {
    const p = makePetal(pov, w, h);
    p.age = Math.random() * 11;
    p.x += p.vx * p.age * 0.8;
    p.y += p.vy * p.age * 0.8;
    // ones that would already be low down are left to arrive naturally
    if (p.x < 1.05 && p.y < 0.6) petals.push(p);
  }
  return petals;
}

function makeStars(count: number): Star[] {
  const tints = ['#f6f9ff', '#e8efff', '#fff6ec', '#dce8ff'];
  // the first few are the bright sparkling ones, spread apart from each other
  const bright: Array<[number, number, number]> = [
    [0.9, 0.11, 15], [0.86, 0.2, 17], [0.3, 0.25, 12], [0.7, 0.075, 13],
    [0.93, 0.33, 10], [0.55, 0.17, 10], [0.14, 0.24, 11],
  ];
  return Array.from({ length: count }, (_, i) => {
    const big = i < bright.length ? bright[i] : null;
    return {
      x: big ? big[0] : Math.random(),
      y: big ? big[1] : Math.random() * 0.44, // upper sky only
      r: big ? big[2] : 0.35 + Math.pow(Math.random(), 3) * 0.85,
      twinkleSpeed: 0.7 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
      baseAlpha: big ? 0.95 : 0.3 + Math.random() * 0.65,
      tint: tints[Math.floor(Math.random() * tints.length)],
    };
  });
}

/** One sparkle: a hot pin-point, a soft halo and four needle-thin rays. */
function makeSparkleSprite(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.translate(size / 2, size / 2);

  const glow = (radius: number, stops: Array<[number, string]>) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, radius);
    stops.forEach(([at, color]) => grad.addColorStop(at, color));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, radius, 0, Math.PI * 2);
    g.fill();
  };

  glow(30, [[0, 'rgba(200,218,255,0.5)'], [0.35, 'rgba(180,204,255,0.14)'], [1, 'rgba(170,196,255,0)']]);

  // rays taper to nothing at the tips
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate((i * Math.PI) / 2);
    const ray = g.createLinearGradient(0, 0, 62, 0);
    ray.addColorStop(0, 'rgba(255,255,255,1)');
    ray.addColorStop(0.3, 'rgba(230,238,255,0.6)');
    ray.addColorStop(1, 'rgba(210,225,255,0)');
    g.fillStyle = ray;
    g.beginPath();
    g.moveTo(0, -3.2);
    g.quadraticCurveTo(10, -0.9, 62, 0);
    g.quadraticCurveTo(10, 0.9, 0, 3.2);
    g.closePath();
    g.fill();
    g.restore();
  }

  glow(9, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.9)'], [1, 'rgba(225,235,255,0)']]);
  return c;
}

function makeGoldenMotes(count: number): GoldenMote[] {
  return Array.from({ length: count }, () => ({
    x: 0.18 + Math.random() * 0.8,
    y: 0.12 + Math.random() * 0.65,
    vy: -0.014 - Math.random() * 0.026,
    vx: -0.008 + Math.random() * 0.016,
    r: 1.0 + Math.random() * 3.2,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.26 + Math.random() * 0.56,
  }));
}

function makeMistRibbons(): MistRibbon[] {
  return [
    { y: 0.34, h: 0.18, speed: 0.025, phase: 0.2, alpha: 0.26, dir: -1 },
    { y: 0.46, h: 0.22, speed: 0.032, phase: 1.8, alpha: 0.3, dir: 1 },
    { y: 0.57, h: 0.18, speed: 0.02, phase: 3.1, alpha: 0.22, dir: -1 },
  ];
}

export default function TreeSitView({
  open,
  pov,
  fogCleared,
  storyPhase,
  storyTimeRef,
  onTogglePov,
}: {
  open: boolean;
  pov: boolean;
  fogCleared: boolean;
  storyPhase: StoryPhase;
  storyTimeRef: RefObject<number>;
  onTogglePov: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [queueToastVisible, setQueueToastVisible] = useState(false);

  const sceneStackRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sunsetRef = useRef<HTMLImageElement>(null);
  const duskRef = useRef<HTMLImageElement>(null);
  const fogRef = useRef<HTMLImageElement>(null);
  const nightWashRef = useRef<HTMLDivElement>(null);
  const bloomRef = useRef<HTMLDivElement>(null);

  const storyPhaseRef = useRef(storyPhase);
  storyPhaseRef.current = storyPhase;
  const povRef = useRef(pov);
  povRef.current = pov;
  const fogClearedRef = useRef(fogCleared);
  fogClearedRef.current = fogCleared;

  // Hide the POV/Back toggle smoothly once the notification arrives (stays hidden till the end)
  const hideToggle = storyPhase !== 'idle';

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
    const id = window.setTimeout(() => setMounted(false), 1200);
    return () => window.clearTimeout(id);
  }, [open]);

  // Preload all pixel-aligned POV layers and the moon forest occlusion mask
  useEffect(() => {
    if (!open) return;
    [treePovFog, treePovClear, treePovSunset, treePovDusk, treePovMoonMask, moonImg].forEach(
      (src) => {
        const img = new Image();
        img.src = src;
      },
    );
  }, [open]);

  // Soft notification toast when Aaj Din Chadheya ends and auto-advances to Bade Achhe Lagte Hain
  useEffect(() => {
    if (storyPhase !== 'playing_next') {
      setQueueToastVisible(false);
      return;
    }
    setQueueToastVisible(true);
    const id = window.setTimeout(() => setQueueToastVisible(false), 5400);
    return () => window.clearTimeout(id);
  }, [storyPhase]);

  // Single 60fps loop driving ALL layers:
  // - Dynamic exposure/contrast/saturation grading synced to fog reveal & moonrise
  // - Heavenly "Aaj Din Chadheya" sunbeams, parting mist ribbons & golden bokeh motes
  // - Forest-occluded slow upper-left moonrise + rippling river moonlight shimmer
  // - Twinkling stars & heart-shaped textured petals that rest on BOTH ground & guy
  useEffect(() => {
    if (!mounted) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const moonSprite = new Image();
    moonSprite.crossOrigin = 'anonymous';
    moonSprite.src = moonImg;
    const moonGlow = makeMoonGlow();
    const moonMaskImg = new Image();
    moonMaskImg.crossOrigin = 'anonymous';
    let canopyLight: HTMLCanvasElement | undefined;
    moonMaskImg.onload = () => {
      canopyLight = makeCanopyLight(moonMaskImg);
    };
    moonMaskImg.src = treePovMoonMask;

    // Dedicated offscreen canvases:
    // 1. moonLayer: composited with forest/blossom destination-out mask
    // 2. pileCanvas: resting heart petals on grassy bank + guy's visible body/lap
    const moonLayer = document.createElement('canvas');
    const moonCtx = moonLayer.getContext('2d')!;
    const pileCanvas = document.createElement('canvas');
    const pileCtx = pileCanvas.getContext('2d')!;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let lastPileNightMix = -1;

    const resting: RestingPetal[] = [];

    const drawSingleResting = (r: RestingPetal, nightMix: number) => {
      const { ox, oy, drawW, drawH, scale } = getCoverTransform(w, h);
      const px = ox + r.u * drawW;
      const py = oy + r.v * drawH;
      pileCtx.save();
      pileCtx.translate(px, py);
      pileCtx.scale(1, r.flat); // lying gently flat in perspective
      pileCtx.rotate(r.angle);
      drawSakuraPetal(pileCtx, petalSizeForScale(r.srcSize, scale), r.variant, nightMix, {
        resting: true,
        palette: 'tree-pov',
      });
      pileCtx.restore();
    };

    const repaintPile = (nightMix: number) => {
      pileCtx.clearRect(0, 0, w, h);
      for (let i = 0; i < resting.length; i++) {
        drawSingleResting(resting[i], nightMix);
      }
      lastPileNightMix = nightMix;
    };

    // Repaint resting pile cleanly once the real sakura sprite atlas finishes decoding
    ensurePetalAtlas(() => {
      if (w > 0 && h > 0) repaintPile(Math.max(0, lastPileNightMix));
    });

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      const { ox, oy, drawW, drawH } = getCoverTransform(w, h);
      sceneStackRef.current?.querySelectorAll('img').forEach((image) => {
        image.style.objectPosition = oy > h - drawH ? `center ${oy}px` : 'center bottom';
      });
      if (bloomRef.current) {
        const center = `${ox + SUN_U * drawW}px ${oy + SUN_V * drawH}px`;
        bloomRef.current.style.background = `radial-gradient(circle ${drawW * 0.42}px at ${center},
          rgba(255,246,195,0.96), rgba(255,202,130,0.55) 21%, rgba(255,163,119,0.18) 52%, transparent)`;
      }
      for (const c of [canvas, moonLayer, pileCanvas]) {
        c.width = Math.max(1, Math.floor(w * dpr));
        c.height = Math.max(1, Math.floor(h * dpr));
        c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      repaintPile(Math.max(0, lastPileNightMix));
    };
    resize();
    window.addEventListener('resize', resize);

    let shownPov = povRef.current;
    let petals = prewarmPetals(shownPov ? 28 : 22, shownPov, w, h);
    let spawnDebt = 0;
    const stars: Star[] = makeStars(130);
    const sparkle = makeSparkleSprite();
    const motes: GoldenMote[] = makeGoldenMotes(42);
    const mistRibbons: MistRibbon[] = makeMistRibbons();

    // Smoothly damped state so transitions never snap or flicker on phase shifts
    let smFog = fogClearedRef.current || storyPhaseRef.current === 'done' ? 0 : 1;
    let smSunset = storyPhaseRef.current === 'playing_next' || storyPhaseRef.current === 'done' ? 1 : 0;
    let smDusk = storyPhaseRef.current === 'done' ? 1 : 0;
    let smNightMix = storyPhaseRef.current === 'done' ? 1 : 0;
    let smExposure = storyPhaseRef.current === 'done' ? 0.95 : 1;
    let smContrast = storyPhaseRef.current === 'done' ? 0.96 : 1;
    let smSat = storyPhaseRef.current === 'done' ? 0.92 : 1;
    let smStars = storyPhaseRef.current === 'done' ? 0.92 : 0;
    let smSunRays = 0;
    let smMotes = 0;
    let smBloom = 0;

    let raf = 0;
    let last = performance.now();
    let lastPhase: StoryPhase = storyPhaseRef.current;
    let lastReportedTime = 0;
    let lastReportedAt = performance.now();
    let smoothSongTime = 0;

    const frame = (now: number) => {
      const clockDelta = Math.max(0, (now - last) / 1000);
      const dt = Math.min(0.05, clockDelta);
      last = now;
      const t = now / 1000;
      const phase = storyPhaseRef.current;

      // Reset smooth audio clock cleanly when switching from song5 -> song6
      if (phase !== lastPhase) {
        lastPhase = phase;
        lastReportedTime = 0;
        lastReportedAt = now;
        smoothSongTime = 0;
      }

      let songTime = 0;
      if (phase === 'playing' || phase === 'playing_next') {
        const rawTime = storyTimeRef.current ?? 0;
        const updated = rawTime !== lastReportedTime;
        if (updated) lastReportedAt = now;
        const estimate = rawTime + Math.min(0.25, (now - lastReportedAt) / 1000);
        if (phase === 'playing_next' && rawTime > 0) {
          // Follow seeks immediately but spread small corrections between 100 ms audio ticks.
          const projected = smoothSongTime + clockDelta;
          const error = estimate - projected;
          // After buffering this clock is up to 0.25 s ahead: wait for the song, never step back.
          const seek = rawTime < lastReportedTime || Math.abs(error) > 0.4;
          smoothSongTime = seek ? estimate : Math.max(smoothSongTime, Math.min(rawTime + 0.25,
            projected + error * (1 - Math.exp(-clockDelta * 5))));
        } else {
          smoothSongTime = updated || !rawTime ? rawTime : Math.max(smoothSongTime, estimate);
        }
        lastReportedTime = rawTime;
        songTime = smoothSongTime;
      }

      const target = getStoryAtmosphereCurve(
        phase,
        songTime,
        fogClearedRef.current || phase === 'done',
      );

      // Gentle exponential damping factor for ultra-silky 60fps transitions
      const k = 1 - Math.exp(-dt * 2.8);
      const kSlow = 1 - Math.exp(-dt * 1.4);
      smFog += (target.fogOpacity - smFog) * k;
      smSunset += (target.sunsetOpacity - smSunset) * kSlow;
      smDusk += (target.duskOpacity - smDusk) * kSlow;
      smNightMix += (target.nightMix - smNightMix) * kSlow;
      smExposure += (target.exposure - smExposure) * kSlow;
      smContrast += (target.contrast - smContrast) * kSlow;
      smSat += (target.saturation - smSat) * kSlow;
      smStars += (target.starsOpacity - smStars) * kSlow;
      smSunRays += (target.sunRays - smSunRays) * k;
      smMotes += (target.goldenMotes - smMotes) * k;
      smBloom += (target.bloom - smBloom) * (1 - Math.exp(-dt * 10));

      const { ox, oy, drawW, drawH } = getCoverTransform(w, h);
      // the climb is already smooth, so follow the song exactly (no extra lag)
      const moonExp = target.moonExposure;
      const moonPxX = ox + target.moonU * drawW;
      const moonPxY = oy + target.moonV * drawH;
      const moonR = drawW * MOON_RADIUS_FRAC;
      const sunPxX = ox + SUN_U * drawW;
      const sunPxY = oy + SUN_V * drawH;

      // Dynamic environment exposure, contrast & saturation adjustment
      if (sceneStackRef.current) {
        sceneStackRef.current.style.filter = `brightness(${smExposure.toFixed(4)}) contrast(${smContrast.toFixed(4)}) saturate(${smSat.toFixed(4)})`;
      }
      if (sunsetRef.current) {
        sunsetRef.current.style.opacity = smSunset.toFixed(4);
      }
      if (duskRef.current) {
        duskRef.current.style.opacity = smDusk.toFixed(4);
      }
      if (fogRef.current) {
        fogRef.current.style.opacity = smFog.toFixed(4);
        // Only the veil moves: both paintings include the same blossoms and foreground.
        const opening = Math.max(target.bloom, Math.min(1, target.fogDrift * 2));
        if (opening > 0 && smFog > 0.001) {
          const rx = drawW * (0.16 + target.fogDrift * 0.94);
          const ry = drawH * (0.065 + target.fogDrift * 0.39);
          fogRef.current.style.maskImage = `radial-gradient(ellipse ${rx}px ${ry}px at ${sunPxX}px ${sunPxY}px,
            rgba(0,0,0,${1 - opening}) 12%, rgba(0,0,0,${1 - opening * 0.65}) 45%, black 100%)`;
        } else {
          fogRef.current.style.maskImage = 'none';
        }
      }
      // Gentle airy twilight wash: deepens softly for dusk, then eases back slightly
      // as moonlight enters so shadows stay open and lush instead of crushed.
      if (nightWashRef.current) {
        const washOp = Math.max(0, Math.min(0.2, smDusk * 0.18 - moonExp * 0.04));
        nightWashRef.current.style.opacity = washOp.toFixed(4);
      }
      if (bloomRef.current) {
        bloomRef.current.style.opacity = povRef.current ? (smBloom * 0.62).toFixed(4) : '0';
      }
      ctx.clearRect(0, 0, w, h);

      // 1. Stars and the slowly rising moon share one layer, and the pixel-accurate
      // forest silhouette (+ foreground pink petal) is cut out of it, so neither the
      // moon nor its soft atmospheric scatter ever bleeds across the trees.
      const glowVisible = target.moonAura > 0;
      const glowAlpha = target.moonAura + (1 - target.moonAura) * 0.6 * target.moonSwell;
      if (povRef.current && canopyLight && (smStars > 0.01 || glowVisible)) {
        moonCtx.clearRect(0, 0, w, h);
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const wave = Math.sin(t * s.twinkleSpeed + s.phase);
          const twinkle = 0.62 + 0.38 * wave;
          const sx = s.x * w;
          const sy = s.y * h;
          // the moon's own light drowns out the stars right next to it
          const distance = Math.hypot(sx - moonPxX, sy - moonPxY) / moonR;
          const scatter = target.moonAura * Math.max(0, 1 - distance / 4);
          moonCtx.globalAlpha = smStars * s.baseAlpha * twinkle * (1 - scatter);
          if (s.r > 2) {
            const reach = s.r * (0.82 + 0.18 * wave);
            moonCtx.drawImage(sparkle, sx - reach, sy - reach, reach * 2, reach * 2);
          } else {
            moonCtx.fillStyle = s.tint;
            moonCtx.beginPath();
            moonCtx.arc(sx, sy, s.r, 0, Math.PI * 2);
            moonCtx.fill();
          }
        }
        moonCtx.globalAlpha = 1;
        if (glowVisible) {
          moonCtx.globalAlpha = glowAlpha;
          const reach = moonR * 8 * (1 + 0.22 * target.moonSwell);
          moonCtx.drawImage(moonGlow, moonPxX - reach, moonPxY - reach, reach * 2, reach * 2);
          moonCtx.globalAlpha = 1;
          if (moonSprite.complete && moonSprite.naturalWidth) {
            moonCtx.save();
            moonCtx.imageSmoothingQuality = 'high';
            moonCtx.drawImage(moonSprite, moonPxX - moonR, moonPxY - moonR, moonR * 2, moonR * 2);
            moonCtx.restore();
          }
        }
        moonCtx.globalCompositeOperation = 'destination-out';
        moonCtx.drawImage(moonMaskImg, ox, oy, drawW, drawH * MASK_HEIGHT);
        moonCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(moonLayer, 0, 0, w, h);

        if (glowVisible) {
          ctx.globalAlpha = glowAlpha;
          ctx.drawImage(canopyLight, ox, oy, drawW, drawH * MASK_HEIGHT);
          ctx.globalAlpha = 1;
          // The strip of water directly below the notch ends at the near bank, not the rocks.
          drawMoonReflection(ctx, moonPxX, oy + drawH * 0.484, moonR, drawH * 0.069, moonExp, t);
        }
      }

      // 4. Heavenly "Aaj Din Chadheya" parting mist ribbons & volumetric sunbeams
      if (povRef.current && smFog > 0.01 && smBloom > 0.001) {
        for (const m of mistRibbons) {
          const drift = m.dir * target.fogDrift * (0.32 + m.speed * 5);
          const lift = target.fogDrift * 0.055 + Math.sin(t * 0.35 + m.phase) * 0.004;
          ctx.save();
          ctx.translate(sunPxX + drift * drawW, oy + (m.y + m.h * 0.4 - lift) * drawH);
          ctx.scale(drawW * 0.65 * target.fogScale, drawH * m.h * 0.38);
          ctx.globalAlpha = m.alpha * smFog * smBloom;
          const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          mist.addColorStop(0, '#ffe8da');
          mist.addColorStop(1, 'rgba(255, 216, 212, 0)');
          ctx.fillStyle = mist;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
      }

      if (povRef.current && smSunRays > 0.01) {
        for (let i = 0; i < 7; i++) {
          const sway = Math.sin(t * 0.24 + i * 0.9) * 0.025;
          const length = drawW * (0.44 + (i % 3) * 0.12);
          ctx.save();
          ctx.translate(sunPxX, sunPxY);
          ctx.rotate(-2.86 + i * 0.34 + sway);
          ctx.scale(length, length * (0.05 + (i % 2) * 0.045));
          ctx.globalAlpha = smSunRays * (0.13 + 0.035 * Math.sin(t * 0.72 + i * 1.4));
          const beam = ctx.createRadialGradient(0.15, 0, 0, 0.15, 0, 0.85);
          beam.addColorStop(0, '#fff0ce');
          beam.addColorStop(1, 'rgba(255, 190, 168, 0)');
          ctx.fillStyle = beam;
          ctx.fillRect(0, -1, 1, 2);
          ctx.restore();
        }
      }

      // 5. Shimmering golden dust motes & sunlit bokeh orbs during the reveal
      if (povRef.current && smMotes > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < motes.length; i++) {
          const mt = motes[i];
          mt.y += mt.vy * dt;
          mt.x += (mt.vx + Math.sin(t * 0.55 + mt.phase) * 0.006) * dt;
          if (mt.y < 0.05) {
            mt.y = 0.78;
            mt.x = 0.14 + Math.random() * 0.82;
          }
          const twinkle = 0.55 + 0.45 * Math.sin(t * 2.1 + mt.phase);
          const alpha = smMotes * mt.alpha * twinkle;
          const mx = mt.x * w;
          const my = mt.y * h;
          const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mt.r * 2.6);
          mg.addColorStop(0, `rgba(255, 248, 224, ${alpha.toFixed(4)})`);
          mg.addColorStop(0.5, `rgba(255, 214, 162, ${(alpha * 0.45).toFixed(4)})`);
          mg.addColorStop(1, 'rgba(255, 200, 150, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(mx, my, mt.r * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 6. Resting real sakura petals on grassy bank AND guy's lap/legs/arm/shoes
      // Re-tint the resting canvas smoothly as dusk/moonlight progresses
      if (Math.abs(smNightMix - lastPileNightMix) > 0.03 && resting.length > 0) {
        repaintPile(smNightMix);
      }
      // the settled petals belong to the close look only
      if (povRef.current && resting.length > 0) {
        ctx.drawImage(pileCanvas, 0, 0, w, h);
      }

      // 7. Free-falling realistic sakura blossom petals
      if (povRef.current !== shownPov) {
        shownPov = povRef.current;
        petals = prewarmPetals(shownPov ? 28 : 22, shownPov, w, h);
      }
      // a few at a time, so even a gust never pops a crowd into the air.
      // Fewer in the back view, where they fade sooner and gather up top.
      const maxPetals = Math.round(target.targetPetals * (shownPov ? 0.7 : 0.52));
      spawnDebt = Math.min(2, spawnDebt + dt * Math.min(10, maxPetals / 11));
      while (spawnDebt >= 1 && petals.length < maxPetals) {
        petals.push(makePetal(shownPov, w, h));
        spawnDebt -= 1;
      }

      const coverScale = drawW / SCENE_W;
      const activePalette = shownPov ? 'tree-pov' : 'tree-sit';

      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        const breezeBoost = target.surge * (0.045 + p.depth * 0.065);
        p.age += dt;
        // let go gently: a slow start, then the breeze takes over
        const drop = Math.min(1, 0.2 + p.age / 2);
        p.x +=
          (p.vx * target.speedScale +
            breezeBoost +
            Math.sin(t * 0.55 + p.phase) * 0.008) *
          dt;
        p.y += p.vy * target.speedScale * drop * dt;

        const turn = t * p.spin + p.phase;
        const px = (p.x + Math.cos(turn) * p.swirl) * w;
        const py = (p.y + Math.sin(turn) * p.swirl * 0.55) * h;

        // Land accurately using the petal's ACTUAL horizontal position so petals never rest on water
        if (shownPov && p.willLand) {
          const sceneU = (px - ox) / drawW;
          const sceneV = (py - oy) / drawH;
          if (sceneU >= 0.02 && sceneU <= 0.98) {
            const actualBank = bankYAt(sceneU) + 0.022;
            const actualLandV = actualBank + p.landDepth * (0.982 - actualBank);
            if (sceneV >= actualLandV) {
              const surface: 'ground' | 'guy' = isOnGuyBody(sceneU, sceneV)
                ? 'guy'
                : 'ground';
              const rp: RestingPetal = {
                u: sceneU,
                v: sceneV,
                angle: Math.random() * Math.PI * 2,
                flat: surface === 'guy' ? 0.56 + Math.random() * 0.28 : 0.42 + Math.random() * 0.30,
                srcSize: p.srcSize * (0.82 + Math.random() * 0.20),
                variant: p.variant,
                surface,
              };
              resting.push(rp);

              // Keep ground and guy counts cleanly bounded independently
              let needRepaint = false;
              let groundCount = 0;
              let guyCount = 0;
              for (let j = 0; j < resting.length; j++) {
                if (resting[j].surface === 'guy') guyCount++;
                else groundCount++;
              }
              if (guyCount > MAX_RESTING_GUY) {
                const idx = resting.findIndex((item) => item.surface === 'guy');
                if (idx >= 0) {
                  resting.splice(idx, 1);
                  needRepaint = true;
                }
              }
              if (groundCount > MAX_RESTING_GROUND) {
                const idx = resting.findIndex((item) => item.surface === 'ground');
                if (idx >= 0) {
                  resting.splice(idx, 1);
                  needRepaint = true;
                }
              }
              if (needRepaint) {
                repaintPile(smNightMix);
              } else {
                drawSingleResting(rp, smNightMix);
              }

              petals.splice(i, 1);
              continue;
            }
          }
        }

        // Recycle petals that float past the screen edge.
        // Back view melts away mid-screen; non-landing POV petals softly fade at 65%–80%.
        const pyFrac = py / h;
        const fadeOut = shownPov
          ? p.willLand
            ? 1
            : clamp01((p.fadeStartY + 0.14 - pyFrac) / 0.14)
          : clamp01((0.66 - pyFrac) / 0.18);
        if (p.y > 1.08 || p.x > 1.12 || p.x < -0.12 || fadeOut <= 0) {
          petals.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha * Math.min(1, p.age / 0.9) * fadeOut;
        ctx.translate(px, py);
        ctx.rotate(turn * 0.68);
        ctx.scale(0.34 + Math.abs(Math.cos(turn * 1.15)) * 0.66, 1);
        drawSakuraPetal(ctx, petalSizeForScale(p.srcSize, coverScale), p.variant, smNightMix, {
          palette: activePalette,
        });
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [mounted, storyTimeRef]);

  if (!mounted) return null;

  return (
    <div
      data-shot="tree-sit"
      className={`fixed inset-0 z-30 overflow-hidden bg-[#12162b] transition-opacity duration-[1400ms] ease-out ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      {/* Back view under the sakura tree */}
      <img
        src={treeSitImg}
        data-shot
        alt="Sitting peacefully beneath the sakura tree"
        draggable={false}
        className={`absolute inset-0 h-full w-full select-none object-cover object-left-bottom transition-opacity duration-[900ms] ease-in-out ${
          pov ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {/* POV (close look): pixel-aligned stages with dynamic exposure/contrast grading */}
      <div
        ref={sceneStackRef}
        className={`absolute inset-0 will-change-[filter,opacity] transition-opacity duration-[900ms] ease-in-out ${
          pov ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <img
          src={treePovClear}
          data-shot
          alt="Looking out across the lake from beneath the sakura tree"
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover object-bottom"
        />
        <img
          ref={sunsetRef}
          src={treePovSunset}
          data-shot
          alt=""
          aria-hidden="true"
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover object-bottom will-change-[opacity]"
          style={{ opacity: storyPhase === 'playing_next' || storyPhase === 'done' ? 1 : 0 }}
        />
        <img
          ref={duskRef}
          src={treePovDusk}
          data-shot
          alt=""
          aria-hidden="true"
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover object-bottom will-change-[opacity]"
          style={{ opacity: storyPhase === 'done' ? 1 : 0 }}
        />
        <img
          ref={fogRef}
          src={treePovFog}
          data-shot
          alt=""
          aria-hidden="true"
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover object-bottom will-change-[opacity]"
          style={{ opacity: fogCleared ? 0 : 1 }}
        />
      </div>

      {/* Velvet indigo twilight wash that deepens with the dusk */}
      <div
        ref={nightWashRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-multiply will-change-[opacity]"
        style={{
          opacity: storyPhase === 'done' ? 0.14 : 0,
          background:
            'linear-gradient(180deg, rgba(16, 26, 62, 0.92) 0%, rgba(22, 34, 72, 0.72) 48%, rgba(18, 22, 48, 0.56) 100%)',
        }}
      />

      {/* Subtle golden heaven-like bloom synced to Aaj Din Chadheya's vocal swell */}
      <div
        ref={bloomRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-screen will-change-[opacity]"
        style={{ opacity: 0 }}
      />

      {/* Twinkling stars, forest-occluded moonrise, rippling moonlight reflection,
          heavenly sunbeams, golden motes & resting + falling heart blossom petals */}
      <canvas
        ref={canvasRef}
        data-shot
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Soft floating queue notification when Bade Achhe Lagte Hain auto-starts */}
      <div
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] z-40 flex justify-center px-4 transition-all duration-[1200ms] ease-out ${
          queueToastVisible ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
        }`}
      >
        <div className="flex items-center gap-2.5 rounded-full border border-white/35 bg-[#191d3a]/60 px-4 py-2 text-white shadow-[0_10px_32px_rgba(8,10,28,0.45)] backdrop-blur-md">
          <Music size={14} className="shrink-0 text-[#f9b5cb]" aria-hidden="true" />
          <div className="text-[11px] leading-tight sm:text-xs">
            <span className="block font-medium text-white/95">Next song playing in queue</span>
            <span className="block text-[10px] text-white/70 sm:text-[11px]">
              Bade Achhe Lagte Hain
            </span>
          </div>
        </div>
      </div>

      {/* Toggle button between Back view and POV — fades out cleanly once notification arrives */}
      <button
        type="button"
        onClick={onTogglePov}
        aria-label={pov ? 'Switch to back view' : 'Switch to POV'}
        className={`fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-4 z-40 flex items-center gap-2 rounded-full border border-white/75 bg-white/45 px-4 py-2 text-xs font-medium text-[#7a3350] shadow-[0_8px_24px_rgba(120,60,90,0.22)] backdrop-blur-md transition-all duration-[1000ms] ease-out active:scale-95 ${
          hideToggle
            ? 'pointer-events-none invisible translate-y-2 opacity-0'
            : 'visible translate-y-0 opacity-100'
        }`}
      >
        {pov ? (
          <>
            <User size={15} strokeWidth={1.8} aria-hidden="true" />
            Back view
          </>
        ) : (
          <>
            <Eye size={15} strokeWidth={1.8} aria-hidden="true" />
            POV
          </>
        )}
      </button>
    </div>
  );
}
