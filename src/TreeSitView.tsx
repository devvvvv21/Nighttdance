import { useEffect, useRef, useState, type RefObject } from 'react';
import { Eye, Music, User } from 'lucide-react';
import treeSitImg from './tree-sit.webp';
import treePovFog from './tree-pov-fog.webp';
import treePovClear from './tree-pov-clear.webp';
import treePovSunset from './tree-pov-sunset.webp';
import treePovDusk from './tree-pov-dusk.webp';
import treePovMoonMask from './tree-pov-moon-mask.webp';
import {
  drawSakuraPetal,
  ensurePetalAtlas,
  pickPetalVariant,
  type PetalVariant,
} from './petals';
import { getStoryAtmosphereCurve, type StoryPhase } from './storyMoment';

const SCENE_W = 940;
const SCENE_H = 1672;
const SUN_U = 0.775;
const SUN_V = 0.376;
const MOON_RADIUS_FRAC = 0.082; // fraction of scene width (matches painterly scale)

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
    oy: h - drawH, // matches CSS object-bottom
    drawW,
    drawH,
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
  size: number;
  variant: PetalVariant;
  depth: number; // 0 = distant soft, 1 = close larger
  alpha: number;
  // Landing destination depth relative to the shoreline at the petal's ACTUAL x
  willLand: boolean;
  landDepth: number;
}

export interface RestingPetal {
  u: number; // normalized scene image X (0..1)
  v: number; // normalized scene image Y (0..1)
  angle: number;
  flat: number;
  size: number;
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

const MAX_RESTING_GROUND = 120;
const MAX_RESTING_GUY = 36;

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
    size: 3.1 + depth * 3.4,
    variant: pickPetalVariant(),
    depth,
    alpha: 0.72 + depth * 0.26,
    // ~44% of petals gently settle on the grass or the guy's lap
    willLand: Math.random() < 0.44,
    landDepth: Math.pow(Math.random(), 0.88),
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
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random() * 0.44, // upper sky only
    r: 0.55 + Math.random() * 1.45,
    twinkleSpeed: 0.55 + Math.random() * 1.75,
    phase: Math.random() * Math.PI * 2,
    baseAlpha: 0.24 + Math.random() * 0.72,
    tint: tints[Math.floor(Math.random() * tints.length)],
  }));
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

// Painterly offscreen cratered full moon sprite so the moon stays crisp and
// organic at any DPR — never looking like a flat circle being dragged.
function buildMoonSprite(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.36;

  // Soft outer pearl bloom around the lunar limb
  const outer = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, size * 0.5);
  outer.addColorStop(0, 'rgba(232, 240, 255, 0.58)');
  outer.addColorStop(0.45, 'rgba(182, 204, 248, 0.22)');
  outer.addColorStop(1, 'rgba(140, 170, 232, 0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Base luminous ivory-silver moon face with subtle limb darkening
  const face = ctx.createRadialGradient(
    cx - r * 0.24,
    cy - r * 0.22,
    r * 0.08,
    cx,
    cy,
    r * 1.04,
  );
  face.addColorStop(0, '#fdfeff');
  face.addColorStop(0.48, '#edf3ff');
  face.addColorStop(0.84, '#cddbf5');
  face.addColorStop(1, '#9fb5de');
  ctx.fillStyle = face;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Soft painterly lunar maria shading (gives depth and character)
  const maria: Array<[number, number, number, number, number, number]> = [
    [-0.28, -0.18, 0.34, 0.24, -0.35, 0.14],
    [0.14, -0.22, 0.28, 0.22, 0.4, 0.12],
    [-0.08, 0.18, 0.32, 0.21, 0.12, 0.11],
    [0.32, 0.14, 0.2, 0.17, -0.2, 0.13],
    [-0.42, 0.22, 0.18, 0.14, 0.25, 0.1],
    [0.02, -0.02, 0.16, 0.12, -0.1, 0.09],
    [-0.18, -0.44, 0.15, 0.1, 0.3, 0.08],
  ];
  for (const [mx, my, rx, ry, rot, a] of maria) {
    ctx.save();
    ctx.translate(cx + mx * r, cy + my * r);
    ctx.rotate(rot);
    const mg = ctx.createRadialGradient(0, 0, rx * r * 0.1, 0, 0, rx * r);
    mg.addColorStop(0, `rgba(116, 138, 178, ${a})`);
    mg.addColorStop(1, 'rgba(116, 138, 178, 0)');
    ctx.fillStyle = mg;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle smaller craters for close-up organic texture
  const craters: Array<[number, number, number, number]> = [
    [-0.18, 0.38, 0.07, 0.13],
    [0.24, -0.04, 0.055, 0.11],
    [-0.36, -0.02, 0.048, 0.1],
    [0.06, -0.34, 0.04, 0.09],
    [0.38, 0.32, 0.05, 0.1],
    [-0.04, 0.06, 0.036, 0.08],
  ];
  for (const [ox, oy, cr, ca] of craters) {
    ctx.fillStyle = `rgba(126, 146, 184, ${ca})`;
    ctx.beginPath();
    ctx.arc(cx + ox * r, cy + oy * r, cr * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${ca * 1.4})`;
    ctx.lineWidth = Math.max(0.8, size * 0.004);
    ctx.beginPath();
    ctx.arc(cx + ox * r - 1, cy + oy * r - 1, cr * r, 0.9, 3.6);
    ctx.stroke();
  }

  // Gentle top-left luminous crescent kiss
  const rim = ctx.createRadialGradient(
    cx - r * 0.3,
    cy - r * 0.3,
    r * 0.65,
    cx,
    cy,
    r,
  );
  rim.addColorStop(0, 'rgba(255, 255, 255, 0)');
  rim.addColorStop(0.85, 'rgba(255, 255, 255, 0.12)');
  rim.addColorStop(1, 'rgba(255, 255, 255, 0.32)');
  ctx.fillStyle = rim;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  ctx.restore();
  return c;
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
  const moonHaloRef = useRef<HTMLDivElement>(null);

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
    [treePovFog, treePovClear, treePovSunset, treePovDusk, treePovMoonMask].forEach(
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

    const moonSprite = buildMoonSprite(256);
    const moonMaskImg = new Image();
    let moonMaskReady = false;
    moonMaskImg.onload = () => {
      moonMaskReady = true;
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
      const { ox, oy, drawW, drawH } = getCoverTransform(w, h);
      const px = ox + r.u * drawW;
      const py = oy + r.v * drawH;
      pileCtx.save();
      pileCtx.translate(px, py);
      pileCtx.scale(1, r.flat); // lying gently flat in perspective
      pileCtx.rotate(r.angle);
      drawSakuraPetal(pileCtx, r.size, r.variant, nightMix, { resting: true });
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
    let petals = prewarmPetals(40, shownPov, w, h);
    let spawnDebt = 0;
    const stars: Star[] = makeStars(74);
    const motes: GoldenMote[] = makeGoldenMotes(42);
    const mistRibbons: MistRibbon[] = makeMistRibbons();

    // Smoothly damped state so transitions never snap or flicker on phase shifts
    let smFog = fogClearedRef.current || storyPhaseRef.current === 'done' ? 0 : 1;
    let smSunset = storyPhaseRef.current === 'playing_next' || storyPhaseRef.current === 'done' ? 1 : 0;
    let smDusk = storyPhaseRef.current === 'done' ? 1 : 0;
    let smMoonVis = storyPhaseRef.current === 'done' ? 1 : 0;
    let smMoonExp = storyPhaseRef.current === 'done' ? 1 : 0;
    let smMoonU = storyPhaseRef.current === 'done' ? 0.214 : 0.082;
    let smMoonV = storyPhaseRef.current === 'done' ? 0.268 : 0.348;
    let smRiverMoon = storyPhaseRef.current === 'done' ? 0.88 : 0;
    let smNightMix = storyPhaseRef.current === 'done' ? 1 : 0;
    let smExposure = storyPhaseRef.current === 'done' ? 0.86 : 1;
    let smContrast = storyPhaseRef.current === 'done' ? 1.08 : 1;
    let smSat = storyPhaseRef.current === 'done' ? 0.92 : 1;
    let smStars = storyPhaseRef.current === 'done' ? 0.96 : 0;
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
      const dt = Math.min(0.05, (now - last) / 1000);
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
        if (rawTime !== lastReportedTime) {
          lastReportedTime = rawTime;
          lastReportedAt = now;
          smoothSongTime = rawTime;
        } else if (rawTime > 0) {
          const sinceUpdate = Math.min(0.25, (now - lastReportedAt) / 1000);
          smoothSongTime = Math.max(smoothSongTime, rawTime + sinceUpdate);
        } else {
          smoothSongTime = 0;
        }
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
      smMoonVis += (target.moonVisible - smMoonVis) * kSlow;
      smMoonExp += (target.moonExposure - smMoonExp) * kSlow;
      smMoonU += (target.moonU - smMoonU) * kSlow;
      smMoonV += (target.moonV - smMoonV) * kSlow;
      smRiverMoon += (target.riverMoon - smRiverMoon) * kSlow;
      smNightMix += (target.nightMix - smNightMix) * kSlow;
      smExposure += (target.exposure - smExposure) * kSlow;
      smContrast += (target.contrast - smContrast) * kSlow;
      smSat += (target.saturation - smSat) * kSlow;
      smStars += (target.starsOpacity - smStars) * kSlow;
      smSunRays += (target.sunRays - smSunRays) * k;
      smMotes += (target.goldenMotes - smMotes) * k;
      smBloom += (target.bloom - smBloom) * k;

      const { ox, oy, drawW, drawH } = getCoverTransform(w, h);
      const moonPxX = ox + smMoonU * drawW;
      const moonPxY = oy + smMoonV * drawH;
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
        const driftX = target.fogDrift * 2.2;
        const driftY = target.fogDrift * -1.4;
        fogRef.current.style.transform = `translate3d(${driftX.toFixed(2)}%, ${driftY.toFixed(2)}%, 0) scale(${target.fogScale.toFixed(4)})`;
      }
      // Velvet night sky wash deepens seamlessly with dusk + emerging moonlight
      if (nightWashRef.current) {
        const washOp = Math.min(0.58, smDusk * 0.28 + smMoonExp * 0.26);
        nightWashRef.current.style.opacity = washOp.toFixed(4);
      }
      if (bloomRef.current) {
        bloomRef.current.style.opacity = (smBloom * 0.52).toFixed(4);
      }
      if (moonHaloRef.current) {
        const haloBreath = 0.92 + 0.08 * Math.sin(t * 0.65);
        const haloOp = (smMoonVis * target.moonGlow * haloBreath * 0.72).toFixed(4);
        const hx = ((moonPxX / w) * 100).toFixed(2);
        const hy = ((moonPxY / h) * 100).toFixed(2);
        moonHaloRef.current.style.opacity = haloOp;
        moonHaloRef.current.style.background = `radial-gradient(circle at ${hx}% ${hy}%, rgba(226, 238, 255, 0.78) 0%, rgba(162, 194, 248, 0.34) 22%, rgba(98, 134, 206, 0.1) 46%, rgba(64, 92, 160, 0) 70%)`;
      }

      ctx.clearRect(0, 0, w, h);

      // 1. Delicate twinkling stars + whisper-soft milky-way band in upper twilight sky
      if (smStars > 0.01) {
        if (smMoonExp > 0.05) {
          ctx.save();
          const mwAlpha = smMoonExp * 0.13;
          const mwGrad = ctx.createLinearGradient(ox + drawW * 0.15, oy + drawH * 0.02, ox + drawW * 0.85, oy + drawH * 0.32);
          mwGrad.addColorStop(0, 'rgba(196, 212, 255, 0)');
          mwGrad.addColorStop(0.5, `rgba(216, 226, 255, ${mwAlpha.toFixed(4)})`);
          mwGrad.addColorStop(1, 'rgba(196, 212, 255, 0)');
          ctx.fillStyle = mwGrad;
          ctx.fillRect(0, 0, w, h * 0.44);
          ctx.restore();
        }
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const twinkle = 0.52 + 0.48 * Math.sin(t * s.twinkleSpeed + s.phase);
          ctx.globalAlpha = smStars * s.baseAlpha * twinkle;
          ctx.fillStyle = s.tint;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // 2. Slow, painterly, forest-occluded moon crawling gently from upper-left
      if (smMoonVis > 0.008) {
        moonCtx.clearRect(0, 0, w, h);
        const spriteSize = moonR * 2.75;
        moonCtx.save();
        moonCtx.globalAlpha = Math.min(1, smMoonVis);
        // Subtle organic vertical breathing drift (never looks like a dragged circle)
        const breathY = Math.sin(t * 0.28) * 1.4;
        moonCtx.drawImage(
          moonSprite,
          moonPxX - spriteSize / 2,
          moonPxY + breathY - spriteSize / 2,
          spriteSize,
          spriteSize,
        );
        // Cut out real painted forest trees, twigs, cherry blossoms & floating petals
        if (moonMaskReady) {
          moonCtx.globalCompositeOperation = 'destination-out';
          moonCtx.globalAlpha = 1;
          moonCtx.drawImage(
            moonMaskImg,
            ox,
            oy,
            drawW,
            drawH * 0.48,
          );
        }
        moonCtx.restore();
        ctx.drawImage(moonLayer, 0, 0, w, h);
      }

      // 3. Dynamic animated silver moonlight reflection shimmering on the river
      // Aligned directly underneath the crawling moon's ACTUAL horizontal position!
      if (smRiverMoon > 0.01) {
        const waterTop = oy + drawH * 0.482;
        const waterBot = oy + drawH * 0.695;
        const waterH = waterBot - waterTop;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 18; i++) {
          const frac = i / 17;
          const ry = waterTop + frac * waterH;
          const spread = (moonR * (0.45 + frac * 1.35));
          const wave = Math.sin(t * (1.1 + (i % 4) * 0.22) + i * 1.3) * (6 + frac * 10);
          const rx = moonPxX + wave;
          const shimmer = 0.55 + 0.45 * Math.sin(t * 1.65 + i * 2.1);
          const bandAlpha = smRiverMoon * (0.06 + (1 - Math.abs(frac - 0.35)) * 0.14) * shimmer;
          const g = ctx.createLinearGradient(rx - spread, ry, rx + spread, ry);
          g.addColorStop(0, 'rgba(182, 206, 250, 0)');
          g.addColorStop(0.5, `rgba(228, 238, 255, ${bandAlpha.toFixed(4)})`);
          g.addColorStop(1, 'rgba(182, 206, 250, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(rx - spread, ry, spread * 2, 2.2 + frac * 4.5);
        }
        ctx.restore();
      }

      // 4. Heavenly "Aaj Din Chadheya" parting mist ribbons & volumetric sunbeams
      if (smFog > 0.03 && smSunRays > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < mistRibbons.length; i++) {
          const m = mistRibbons[i];
          const my = m.y * h + Math.sin(t * 0.35 + m.phase) * 8;
          const drift = m.dir * target.fogDrift * w * 0.18;
          const op = m.alpha * smFog * (0.4 + smSunRays * 0.6);
          const mg = ctx.createLinearGradient(0, my, 0, my + m.h * h);
          mg.addColorStop(0, 'rgba(255, 226, 206, 0)');
          mg.addColorStop(0.5, `rgba(255, 232, 218, ${op.toFixed(4)})`);
          mg.addColorStop(1, 'rgba(255, 216, 212, 0)');
          ctx.fillStyle = mg;
          ctx.fillRect(drift - w * 0.1, my, w * 1.2, m.h * h);
        }
        ctx.restore();
      }

      if (smSunRays > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const rayCount = 9;
        const maxLen = Math.hypot(w, h) * 0.92;
        for (let i = 0; i < rayCount; i++) {
          const spreadAngle = -2.72 + (i / (rayCount - 1)) * 1.95;
          const sway = Math.sin(t * 0.24 + i * 0.9) * 0.035;
          const angle = spreadAngle + sway;
          const width = 0.038 + (i % 3) * 0.024;
          const pulse = 0.68 + 0.32 * Math.sin(t * 0.72 + i * 1.4);
          const alpha = smSunRays * pulse * (0.08 + (i % 2) * 0.055);
          const grad = ctx.createRadialGradient(
            sunPxX,
            sunPxY,
            8,
            sunPxX,
            sunPxY,
            maxLen * 0.78,
          );
          grad.addColorStop(0, `rgba(255, 240, 206, ${(alpha * 1.55).toFixed(4)})`);
          grad.addColorStop(0.35, `rgba(255, 210, 178, ${(alpha * 0.92).toFixed(4)})`);
          grad.addColorStop(1, 'rgba(255, 190, 168, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(sunPxX, sunPxY);
          ctx.lineTo(
            sunPxX + Math.cos(angle - width) * maxLen,
            sunPxY + Math.sin(angle - width) * maxLen,
          );
          ctx.lineTo(
            sunPxX + Math.cos(angle + width) * maxLen,
            sunPxY + Math.sin(angle + width) * maxLen,
          );
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Shimmering golden dust motes & sunlit bokeh orbs during the reveal
      if (smMotes > 0.01) {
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
        petals = prewarmPetals(40, shownPov, w, h);
      }
      // a few at a time, so even a gust never pops a crowd into the air
      spawnDebt = Math.min(2, spawnDebt + dt * Math.min(14, target.targetPetals / 11));
      while (spawnDebt >= 1 && petals.length < target.targetPetals) {
        petals.push(makePetal(shownPov, w, h));
        spawnDebt -= 1;
      }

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
                size: p.size * (0.82 + Math.random() * 0.20),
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

        // Recycle petals that float past the screen edge
        if (p.y > 1.08 || p.x > 1.12 || p.x < -0.12) {
          petals.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha * Math.min(1, p.age / 0.9);
        ctx.translate(px, py);
        ctx.rotate(turn * 0.68);
        ctx.scale(0.34 + Math.abs(Math.cos(turn * 1.15)) * 0.66, 1);
        drawSakuraPetal(ctx, p.size, p.variant, smNightMix);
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
          alt="Looking out at the sunset lake from beneath the sakura tree"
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
          className="absolute inset-0 h-full w-full select-none object-cover object-bottom will-change-[opacity,transform]"
          style={{ opacity: fogCleared ? 0 : 1 }}
        />
      </div>

      {/* Velvet indigo twilight wash that deepens seamlessly as the moon emerges */}
      <div
        ref={nightWashRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-multiply will-change-[opacity]"
        style={{
          opacity: storyPhase === 'done' ? 0.54 : 0,
          background:
            'linear-gradient(180deg, rgba(16, 26, 62, 0.92) 0%, rgba(22, 34, 72, 0.72) 48%, rgba(18, 22, 48, 0.56) 100%)',
        }}
      />

      {/* Subtle golden heaven-like bloom synced to Aaj Din Chadheya's vocal swell */}
      <div
        ref={bloomRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-screen will-change-[opacity]"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 76% 38%, rgba(255, 232, 186, 0.96) 0%, rgba(255, 192, 160, 0.52) 34%, rgba(255, 180, 162, 0) 72%)',
        }}
      />

      {/* Luminous silver atmospheric halo following the slow upper-left moonrise */}
      <div
        ref={moonHaloRef}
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
