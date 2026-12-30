import { useEffect, useRef } from 'react';
import {
  INK_REVEAL_CENTER_Y,
  INK_REVEAL_CREAM_LIFT,
  INK_REVEAL_DURATION_MS,
  INK_REVEAL_TEXT,
} from './cafeContent';

interface InkSource {
  nx: number; // normalized anchor x (0..1)
  ny: number; // normalized anchor y (0..1)
  delay: number; // 0..0.38 normalized start offset
  speed: number; // relative expansion rate
  maxR: number; // max radius as fraction of viewport diagonal
  phase1: number;
  phase2: number;
  phase3: number;
  wobble: number;
}

// Deterministic pseudo-random helper so every replay flows with the same painterly choreography
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildInkSources(): InkSource[] {
  const rng = mulberry32(21072026);
  const sources: InkSource[] = [];

  // 4 dense corner pours (arrive first, curling inward like ink dropped on corners)
  const corners: Array<[number, number]> = [
    [-0.04, -0.04],
    [1.04, -0.04],
    [1.04, 1.04],
    [-0.04, 1.04],
  ];
  for (const [cx, cy] of corners) {
    for (let k = 0; k < 2; k++) {
      sources.push({
        nx: cx + (rng() - 0.5) * 0.08,
        ny: cy + (rng() - 0.5) * 0.08,
        delay: k * 0.04 + rng() * 0.04,
        speed: 0.92 + rng() * 0.28,
        maxR: 0.82 + rng() * 0.16,
        phase1: rng() * Math.PI * 2,
        phase2: rng() * Math.PI * 2,
        phase3: rng() * Math.PI * 2,
        wobble: 0.11 + rng() * 0.06,
      });
    }
  }

  // Advancing organic blooms along all 4 edges
  const edgeCount = 7;
  for (let i = 0; i < edgeCount; i++) {
    const f = (i + 0.5) / edgeCount;
    // top edge
    sources.push({
      nx: f + (rng() - 0.5) * 0.08,
      ny: -0.05,
      delay: 0.06 + rng() * 0.16,
      speed: 0.78 + rng() * 0.32,
      maxR: 0.68 + rng() * 0.16,
      phase1: rng() * Math.PI * 2,
      phase2: rng() * Math.PI * 2,
      phase3: rng() * Math.PI * 2,
      wobble: 0.12 + rng() * 0.07,
    });
    // bottom edge
    sources.push({
      nx: f + (rng() - 0.5) * 0.08,
      ny: 1.05,
      delay: 0.05 + rng() * 0.15,
      speed: 0.82 + rng() * 0.32,
      maxR: 0.72 + rng() * 0.16,
      phase1: rng() * Math.PI * 2,
      phase2: rng() * Math.PI * 2,
      phase3: rng() * Math.PI * 2,
      wobble: 0.12 + rng() * 0.07,
    });
    // left edge
    sources.push({
      nx: -0.06,
      ny: f + (rng() - 0.5) * 0.08,
      delay: 0.07 + rng() * 0.17,
      speed: 0.76 + rng() * 0.3,
      maxR: 0.66 + rng() * 0.16,
      phase1: rng() * Math.PI * 2,
      phase2: rng() * Math.PI * 2,
      phase3: rng() * Math.PI * 2,
      wobble: 0.13 + rng() * 0.07,
    });
    // right edge
    sources.push({
      nx: 1.06,
      ny: f + (rng() - 0.5) * 0.08,
      delay: 0.07 + rng() * 0.17,
      speed: 0.76 + rng() * 0.3,
      maxR: 0.66 + rng() * 0.16,
      phase1: rng() * Math.PI * 2,
      phase2: rng() * Math.PI * 2,
      phase3: rng() * Math.PI * 2,
      wobble: 0.13 + rng() * 0.07,
    });
  }

  return sources;
}

const INK_SOURCES = buildInkSources();
const easeInOutSine = (u: number) => -(Math.cos(Math.PI * u) - 1) / 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function traceOrganicBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  s: InkSource,
  t: number,
) {
  const steps = 28;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const mod =
      1 +
      Math.sin(a * 3 + s.phase1 + t * 1.4) * s.wobble * 0.55 +
      Math.sin(a * 5 + s.phase2 - t * 2.1) * s.wobble * 0.32 +
      Math.sin(a * 9 + s.phase3 + t * 1.7) * s.wobble * 0.16;
    const rr = r * mod;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  ctx.beginPath();
  // Smooth closed quadratic spline around the organic points
  const midStartX = (pts[steps - 1][0] + pts[0][0]) * 0.5;
  const midStartY = (pts[steps - 1][1] + pts[0][1]) * 0.5;
  ctx.moveTo(midStartX, midStartY);
  for (let i = 0; i < steps; i++) {
    const next = pts[(i + 1) % steps];
    const mx = (pts[i][0] + next[0]) * 0.5;
    const my = (pts[i][1] + next[1]) * 0.5;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  ctx.closePath();
}

export default function InkReveal({
  active,
  onVolumeScale,
}: {
  active: boolean;
  onVolumeScale?: (scale: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const volumeCbRef = useRef(onVolumeScale);
  volumeCbRef.current = onVolumeScale;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    // Dedicated offscreen layer so `destination-out` carves ONLY through the ink,
    // leaving the real sunlit café photograph completely visible inside THANK YOU.
    const inkCanvas = document.createElement('canvas');
    const inkCtx = inkCanvas.getContext('2d');
    if (!inkCtx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    const startAt = performance.now();

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      inkCanvas.width = canvas.width;
      inkCanvas.height = canvas.height;
    };
    resize();
    window.addEventListener('resize', resize);

    const drawTextPath = (c: CanvasRenderingContext2D, fontSize: number, centerY: number) => {
      c.font = `600 ${fontSize}px 'Cormorant Garamond', Georgia, serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if ('letterSpacing' in c) {
        (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(fontSize * 0.14)}px`;
      }
      c.fillText(INK_REVEAL_TEXT, w * 0.5, centerY);
    };

    const tick = (now: number) => {
      const elapsed = now - startAt;
      const p = clamp01(elapsed / INK_REVEAL_DURATION_MS);
      const eased = easeInOutSine(p);
      const diag = Math.hypot(w, h);

      // Gentle audio fade into stillness over the second half of the ink flow
      const volScale = p < 0.35 ? 1 : Math.pow(1 - clamp01((p - 0.35) / 0.65), 1.6);
      volumeCbRef.current?.(volScale);

      // Compute balanced responsive font size for THANK YOU
      const fontSize = Math.max(38, Math.min(118, w * 0.135));
      const textY = h * INK_REVEAL_CENTER_Y;

      // 1. Optional whisper of warm cream luminescence behind the cutout once surrounded
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (INK_REVEAL_CREAM_LIFT > 0 && p > 0.42) {
        const liftAlpha = easeInOutSine(clamp01((p - 0.42) / 0.5)) * INK_REVEAL_CREAM_LIFT;
        ctx.save();
        ctx.fillStyle = `rgba(255, 245, 224, ${liftAlpha})`;
        ctx.shadowColor = `rgba(255, 236, 200, ${liftAlpha * 0.9})`;
        ctx.shadowBlur = 18;
        drawTextPath(ctx, fontSize, textY);
        ctx.restore();
      }

      // 2. Paint advancing fluid India-ink waves from every corner & edge onto inkCanvas
      inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      inkCtx.globalCompositeOperation = 'source-over';
      inkCtx.clearRect(0, 0, w, h);

      for (const s of INK_SOURCES) {
        const local = clamp01((p - s.delay) / Math.max(0.2, 1 - s.delay - 0.08));
        if (local <= 0) continue;
        // Organic capillary acceleration with gentle settle
        const grow = Math.pow(local, 0.78) * s.speed;
        const r = Math.min(s.maxR * diag * 1.18, grow * s.maxR * diag);
        if (r < 2) continue;

        const cx = s.nx * w;
        const cy = s.ny * h;

        // Soft damp outer capillary bleed halo
        traceOrganicBlob(inkCtx, cx, cy, r * 1.07, s, elapsed * 0.001);
        inkCtx.fillStyle = 'rgba(10, 7, 6, 0.34)';
        inkCtx.fill();

        // Rich velvety matte black ink body
        traceOrganicBlob(inkCtx, cx, cy, r, s, elapsed * 0.001);
        inkCtx.fillStyle = '#040304';
        inkCtx.fill();
      }

      // Smooth final closing wash so no stray corner/gap remains un-inked
      if (p > 0.62) {
        const washAlpha = easeInOutSine(clamp01((p - 0.62) / 0.34));
        inkCtx.fillStyle = `rgba(3, 2, 3, ${washAlpha})`;
        inkCtx.fillRect(0, 0, w, h);
      }

      // 3. Hydrophobic transparent ink-repellent mask: carve THANK YOU right out of the ink!
      //    Invisible before the ink arrives; reveals the bright cafe photo straight through
      //    the letterforms as soon as the fluid black ink flows around them.
      inkCtx.globalCompositeOperation = 'destination-out';
      inkCtx.save();
      inkCtx.fillStyle = '#000';
      // Soft wet-edge meniscus right where ink curls back from the wax resist
      inkCtx.shadowColor = '#000';
      inkCtx.shadowBlur = Math.max(2, fontSize * 0.045);
      drawTextPath(inkCtx, fontSize, textY);
      inkCtx.shadowBlur = 0;
      drawTextPath(inkCtx, fontSize, textY);
      inkCtx.restore();

      // 4. Composite masked ink sheet over the real café scene
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(inkCanvas, 0, 0);

      // Keep running gently once filled so the subtle frame settles cleanly
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        volumeCbRef.current?.(0);
      }
      // keep unused eased warning away (subtle future hook)
      void eased;
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      volumeCbRef.current?.(1);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[70] h-full w-full pointer-events-auto"
      aria-label={INK_REVEAL_TEXT}
    />
  );
}
