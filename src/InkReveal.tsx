import { useEffect, useRef } from 'react';
import {
  INK_BROWN_FILL_DURATION_MS,
  INK_GLOW_FADE_MS,
  INK_HOLD_AFTER_FILL_MS,
  INK_REVEAL_CENTER_Y,
  INK_REVEAL_CREAM_LIFT,
  INK_REVEAL_DURATION_MS,
  INK_REVEAL_TEXT,
} from './cafeContent';

interface InkSource {
  nx: number; // normalized anchor x (0..1)
  ny: number; // normalized anchor y (0..1)
  delay: number; // normalized start offset
  speed: number; // relative expansion rate
  maxR: number; // max radius as fraction of viewport diagonal
  phase1: number;
  phase2: number;
  phase3: number;
  phase4: number;
  wobble: number;
  driftX: number;
  driftY: number;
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

  const pushSource = (
    nx: number,
    ny: number,
    delay: number,
    speed: number,
    maxR: number,
    wobble: number,
  ) => {
    sources.push({
      nx,
      ny,
      delay,
      speed,
      maxR,
      phase1: rng() * Math.PI * 2,
      phase2: rng() * Math.PI * 2,
      phase3: rng() * Math.PI * 2,
      phase4: rng() * Math.PI * 2,
      wobble,
      driftX: (0.5 - nx) * (0.04 + rng() * 0.05),
      driftY: (0.5 - ny) * (0.04 + rng() * 0.05),
    });
  };

  // Primary corner pours — arrive first with organic curling lobes
  const corners: Array<[number, number]> = [
    [-0.04, -0.04],
    [1.04, -0.04],
    [1.04, 1.04],
    [-0.04, 1.04],
  ];
  for (const [cx, cy] of corners) {
    for (let k = 0; k < 3; k++) {
      pushSource(
        cx + (rng() - 0.5) * 0.14,
        cy + (rng() - 0.5) * 0.14,
        k * 0.045 + rng() * 0.045,
        0.78 + rng() * 0.34,
        0.62 + rng() * 0.18,
        0.16 + rng() * 0.08,
      );
    }
  }

  // Staggered organic plumes creeping inward along all 4 edges
  const edgeCount = 8;
  for (let i = 0; i < edgeCount; i++) {
    const f = (i + 0.5) / edgeCount;
    // top
    pushSource(
      f + (rng() - 0.5) * 0.1,
      -0.06,
      0.04 + rng() * 0.24,
      0.66 + rng() * 0.32,
      0.54 + rng() * 0.18,
      0.16 + rng() * 0.09,
    );
    // bottom
    pushSource(
      f + (rng() - 0.5) * 0.1,
      1.06,
      0.04 + rng() * 0.24,
      0.68 + rng() * 0.32,
      0.56 + rng() * 0.18,
      0.16 + rng() * 0.09,
    );
    // left
    pushSource(
      -0.07,
      f + (rng() - 0.5) * 0.1,
      0.06 + rng() * 0.26,
      0.65 + rng() * 0.3,
      0.52 + rng() * 0.18,
      0.17 + rng() * 0.09,
    );
    // right
    pushSource(
      1.07,
      f + (rng() - 0.5) * 0.1,
      0.06 + rng() * 0.26,
      0.65 + rng() * 0.3,
      0.52 + rng() * 0.18,
      0.17 + rng() * 0.09,
    );
  }

  // Delicate secondary satellite bleeds slightly ahead of the main tide
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const dist = 0.48 + rng() * 0.12;
    pushSource(
      0.5 + Math.cos(angle) * dist,
      0.5 + Math.sin(angle) * dist,
      0.18 + rng() * 0.28,
      0.6 + rng() * 0.28,
      0.42 + rng() * 0.16,
      0.2 + rng() * 0.09,
    );
  }

  return sources;
}

const INK_SOURCES = buildInkSources();
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutSine = (u: number) => -(Math.cos(Math.PI * clamp01(u)) - 1) / 2;
const smootherstep = (u: number) => {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

function traceOrganicBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  s: InkSource,
  t: number,
) {
  const steps = 40;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    // Multi-harmonic domain-warped silhouette resembling natural ink capillary plumes
    const warp = Math.sin(a * 2 + s.phase4 + t * 0.32) * 0.45;
    const mod =
      1 +
      Math.sin(a * 3 + warp + s.phase1 + t * 0.48) * s.wobble * 0.52 +
      Math.sin(a * 5 - warp * 0.7 + s.phase2 - t * 0.62) * s.wobble * 0.32 +
      Math.sin(a * 8 + s.phase3 + t * 0.44) * s.wobble * 0.18 +
      Math.sin(a * 13 + s.phase4 - t * 0.35) * s.wobble * 0.08;
    const rr = r * mod;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  ctx.beginPath();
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

interface TextLayout {
  fontSize: number;
  letterGap: number;
  font: string;
  glyphs: Array<{ ch: string; x: number; w: number }>;
  totalWidth: number;
  baselineY: number;
  topY: number;
  bottomY: number;
}

/**
 * Computes exact mathematical horizontal & vertical optical centering for any phone
 * size using per-glyph measurements (avoids browser trailing letterSpacing skew).
 */
function measureCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  vw: number,
  vh: number,
): TextLayout {
  const probeSize = 100;
  const trackingRatio = 0.065;
  const chars = Array.from(text);

  const measureAt = (size: number) => {
    const font = `800 ${size}px 'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.font = font;
    const gap = size * trackingRatio;
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((sum, cw) => sum + cw, 0) + gap * Math.max(0, chars.length - 1);
    return { font, gap, widths, total };
  };

  // Fit big, bold, and commanding across every phone width (~86% of viewport width max)
  const probe = measureAt(probeSize);
  const maxWidth = vw * 0.86;
  const maxHeightCap = vh * 0.14;
  const rawSize = (probeSize * maxWidth) / Math.max(1, probe.total);
  const fontSize = Math.round(Math.max(30, Math.min(132, maxHeightCap, rawSize)));

  const final = measureAt(fontSize);
  ctx.font = final.font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  let cursor = (vw - final.total) * 0.5;
  const glyphs = chars.map((ch, i) => {
    const w = final.widths[i];
    const g = { ch, x: cursor, w };
    cursor += w + final.gap;
    return g;
  });

  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent || fontSize * 0.73;
  const descent = m.actualBoundingBoxDescent || fontSize * 0.02;
  const visualCenterY = vh * INK_REVEAL_CENTER_Y;
  const baselineY = visualCenterY + (ascent - descent) * 0.5;
  const topY = baselineY - ascent;
  const bottomY = baselineY + descent;

  return {
    fontSize,
    letterGap: final.gap,
    font: final.font,
    glyphs,
    totalWidth: final.total,
    baselineY,
    topY,
    bottomY,
  };
}

function drawCenteredText(ctx: CanvasRenderingContext2D, layout: TextLayout) {
  ctx.font = layout.font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const g of layout.glyphs) {
    ctx.fillText(g.ch, g.x, layout.baselineY);
  }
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

    // Dedicated offscreen layers:
    // 1. inkCanvas: organic ink fill with destination-out THANK YOU cutout
    // 2. letterCanvas: rising gradient-brown fluid masked strictly inside THANK YOU
    const inkCanvas = document.createElement('canvas');
    const inkCtx = inkCanvas.getContext('2d');
    const letterCanvas = document.createElement('canvas');
    const letterCtx = letterCanvas.getContext('2d');
    if (!inkCtx || !letterCtx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let disposed = false;
    let layout: TextLayout = measureCenteredText(ctx, INK_REVEAL_TEXT, 390, 844);
    const startAt = performance.now();
    let audioMuted = false;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      canvas.width = pw;
      canvas.height = ph;
      inkCanvas.width = pw;
      inkCanvas.height = ph;
      letterCanvas.width = pw;
      letterCanvas.height = ph;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout = measureCenteredText(ctx, INK_REVEAL_TEXT, w, h);
    };
    resize();
    // Re-measure cleanly once Inter 800 finishes loading (if it wasn't cached yet)
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!disposed && w > 0 && h > 0) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          layout = measureCenteredText(ctx, INK_REVEAL_TEXT, w, h);
        }
      });
    }
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);

    const fillEnd = INK_REVEAL_DURATION_MS;
    const holdEnd = fillEnd + INK_HOLD_AFTER_FILL_MS;
    const brownEnd = holdEnd + INK_BROWN_FILL_DURATION_MS;

    const tick = (now: number) => {
      const elapsed = now - startAt;
      const tSec = elapsed * 0.001;
      const pFill = clamp01(elapsed / INK_REVEAL_DURATION_MS);
      const pBrown = elapsed <= holdEnd ? 0 : clamp01((elapsed - holdEnd) / INK_BROWN_FILL_DURATION_MS);
      const pGlow = elapsed <= brownEnd ? 0 : clamp01((elapsed - brownEnd) / INK_GLOW_FADE_MS);
      const diag = Math.hypot(w, h);
      const centerX = w * 0.5;
      const centerY = (layout.topY + layout.bottomY) * 0.5;

      // Gentle audio fade into complete stillness over the slow organic ink fill
      if (pFill < 1) {
        const volScale = pFill < 0.35 ? 1 : Math.pow(1 - clamp01((pFill - 0.35) / 0.65), 1.6);
        volumeCbRef.current?.(volScale);
      } else if (!audioMuted) {
        audioMuted = true;
        volumeCbRef.current?.(0);
      }

      // ── 1. Optional luminous ivory whisper behind the cutout before brown arrives ──
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (INK_REVEAL_CREAM_LIFT > 0 && pFill > 0.38 && pBrown < 1) {
        const liftIn = easeInOutSine(clamp01((pFill - 0.38) / 0.45));
        const liftOut = 1 - smootherstep(clamp01(pBrown / 0.85));
        const liftAlpha = liftIn * liftOut * INK_REVEAL_CREAM_LIFT;
        if (liftAlpha > 0.004) {
          ctx.save();
          ctx.fillStyle = `rgba(255, 245, 224, ${liftAlpha.toFixed(4)})`;
          ctx.shadowColor = `rgba(255, 236, 200, ${(liftAlpha * 0.9).toFixed(4)})`;
          ctx.shadowBlur = 18;
          drawCenteredText(ctx, layout);
          ctx.restore();
        }
      }

      // ── 2. Organic fluid India-ink waves creeping inward over 15–20 seconds ──
      inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      inkCtx.globalCompositeOperation = 'source-over';
      inkCtx.clearRect(0, 0, w, h);

      if (pFill < 1) {
        for (const s of INK_SOURCES) {
          const span = Math.max(0.24, 1 - s.delay - 0.04);
          const local = clamp01((pFill - s.delay) / span);
          if (local <= 0) continue;
          // Slow organic capillary creep with smooth S-curve easing
          const grow = Math.pow(smootherstep(local), 0.88) * s.speed;
          const r = Math.min(s.maxR * diag * 1.15, grow * s.maxR * diag);
          if (r < 2) continue;

          const cx = (s.nx + s.driftX * grow) * w;
          const cy = (s.ny + s.driftY * grow) * h;

          // Layer A: soft damp sepia-espresso capillary soak halo
          traceOrganicBlob(inkCtx, cx, cy, r * 1.11, s, tSec);
          inkCtx.fillStyle = 'rgba(18, 11, 8, 0.22)';
          inkCtx.fill();

          // Layer B: translucent wet mid-bleed
          traceOrganicBlob(inkCtx, cx, cy, r * 1.045, s, tSec);
          inkCtx.fillStyle = 'rgba(8, 5, 4, 0.48)';
          inkCtx.fill();

          // Layer C: deep velvety matte ink body
          traceOrganicBlob(inkCtx, cx, cy, r, s, tSec);
          inkCtx.fillStyle = '#050404';
          inkCtx.fill();
        }

        // Gentle final close only in the last 20% so organic veins visibly unite
        if (pFill > 0.8) {
          const washAlpha = smootherstep(clamp01((pFill - 0.8) / 0.2));
          inkCtx.fillStyle = `rgba(4, 3, 3, ${washAlpha.toFixed(4)})`;
          inkCtx.fillRect(0, 0, w, h);
        }
      } else {
        // Screen is 100% filled with velvety matte dark ink
        inkCtx.fillStyle = '#040303';
        inkCtx.fillRect(0, 0, w, h);
      }

      // Carve clean THANK YOU cutout right out of the ink sheet
      inkCtx.globalCompositeOperation = 'destination-out';
      inkCtx.save();
      inkCtx.fillStyle = '#000';
      inkCtx.shadowColor = '#000';
      inkCtx.shadowBlur = Math.max(1.5, layout.fontSize * 0.032);
      drawCenteredText(inkCtx, layout);
      inkCtx.shadowBlur = 0;
      drawCenteredText(inkCtx, layout);
      inkCtx.restore();

      // Composite masked ink sheet over the real café scene
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(inkCanvas, 0, 0);

      // ── 3. Soft warm-brown ambient glow & subtle volumetric light rays behind text ──
      if (pGlow > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const glowEase = smootherstep(pGlow);
        const breathe = 0.9 + 0.1 * Math.sin((elapsed - brownEnd) * 0.0012);

        // Subtle warm-brown light rays fanning softly outward from behind THANK YOU
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const rayCount = 14;
        const maxLen = Math.max(w, h) * 0.68;
        for (let i = 0; i < rayCount; i++) {
          const baseAngle = (i / rayCount) * Math.PI * 2;
          const sway = Math.sin(tSec * 0.22 + i * 1.15) * 0.04;
          const angle = baseAngle + sway;
          const spread = 0.055 + (i % 3) * 0.025;
          const pulse = 0.62 + 0.38 * Math.sin(tSec * 0.68 + i * 1.65);
          const alpha = glowEase * breathe * pulse * (0.045 + (i % 2) * 0.028);

          const rayGrad = ctx.createRadialGradient(
            centerX,
            centerY,
            layout.fontSize * 0.12,
            centerX,
            centerY,
            maxLen,
          );
          rayGrad.addColorStop(0, `rgba(218, 152, 92, ${(alpha * 1.4).toFixed(4)})`);
          rayGrad.addColorStop(0.32, `rgba(156, 94, 48, ${(alpha * 0.78).toFixed(4)})`);
          rayGrad.addColorStop(0.7, `rgba(92, 48, 22, ${(alpha * 0.22).toFixed(4)})`);
          rayGrad.addColorStop(1, 'rgba(54, 28, 12, 0)');

          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(centerX, centerY);
          ctx.lineTo(
            centerX + Math.cos(angle - spread) * maxLen,
            centerY + Math.sin(angle - spread) * maxLen,
          );
          ctx.lineTo(
            centerX + Math.cos(angle + spread) * maxLen,
            centerY + Math.sin(angle + spread) * maxLen,
          );
          ctx.closePath();
          ctx.fill();
        }

        // Soft diffused brown atmospheric halo around the text
        const rx = Math.max(layout.totalWidth * 0.72, 160);
        const ry = Math.max(layout.fontSize * 2.6, 120);
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.scale(1, ry / rx);
        const halo = ctx.createRadialGradient(0, 0, layout.fontSize * 0.25, 0, 0, rx);
        halo.addColorStop(0, `rgba(196, 126, 72, ${(0.34 * glowEase * breathe).toFixed(4)})`);
        halo.addColorStop(0.38, `rgba(128, 72, 34, ${(0.18 * glowEase * breathe).toFixed(4)})`);
        halo.addColorStop(0.74, `rgba(74, 38, 18, ${(0.06 * glowEase * breathe).toFixed(4)})`);
        halo.addColorStop(1, 'rgba(40, 20, 10, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.restore();

        // Tight soft warm-brown glow hugging the letter outlines directly
        ctx.save();
        ctx.globalAlpha = glowEase * breathe * 0.85;
        ctx.fillStyle = '#5c3118';
        ctx.shadowColor = 'rgba(186, 118, 62, 0.9)';
        ctx.shadowBlur = layout.fontSize * 0.42;
        drawCenteredText(ctx, layout);
        ctx.shadowColor = 'rgba(224, 164, 104, 0.65)';
        ctx.shadowBlur = layout.fontSize * 0.18;
        drawCenteredText(ctx, layout);
        ctx.restore();
      }

      // ── 4. Gradient-brown fluid gradually filling the THANK YOU letters ──
      if (pBrown > 0) {
        letterCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        letterCtx.globalCompositeOperation = 'source-over';
        letterCtx.clearRect(0, 0, w, h);

        // Draw crisp THANK YOU mask
        letterCtx.fillStyle = '#000';
        drawCenteredText(letterCtx, layout);

        // Fill strictly inside the letterforms with a rich rising gradient-brown fluid
        letterCtx.globalCompositeOperation = 'source-in';
        const pad = layout.fontSize * 0.25;
        const fillProgress = easeInOutSine(pBrown);
        const crestY = layout.bottomY + pad - fillProgress * (layout.bottomY - layout.topY + pad * 2.2);
        const waveAmp = pBrown < 0.98 ? (1 - pBrown * 0.65) * Math.max(4, layout.fontSize * 0.1) : 0;

        // Multi-stop warm espresso -> roasted mocha -> caramel -> honey crema gradient
        const grad = letterCtx.createLinearGradient(
          layout.glyphs[0]?.x ?? centerX - layout.totalWidth * 0.5,
          layout.bottomY,
          (layout.glyphs[layout.glyphs.length - 1]?.x ?? centerX) + layout.fontSize * 0.6,
          layout.topY,
        );
        grad.addColorStop(0, '#3e1f0e');
        grad.addColorStop(0.28, '#6f3b1e');
        grad.addColorStop(0.56, '#a56235');
        grad.addColorStop(0.8, '#c9884f');
        grad.addColorStop(1, '#e3b27e');

        const leftX = centerX - layout.totalWidth * 0.55;
        const rightX = centerX + layout.totalWidth * 0.55;
        const waveSteps = 32;

        letterCtx.beginPath();
        letterCtx.moveTo(leftX, layout.bottomY + pad * 2);
        for (let i = 0; i <= waveSteps; i++) {
          const u = i / waveSteps;
          const x = leftX + u * (rightX - leftX);
          const wy =
            crestY +
            Math.sin(u * Math.PI * 3.5 + tSec * 2.1) * waveAmp * 0.62 +
            Math.cos(u * Math.PI * 6.0 - tSec * 1.45) * waveAmp * 0.38;
          letterCtx.lineTo(x, wy);
        }
        letterCtx.lineTo(rightX, layout.bottomY + pad * 2);
        letterCtx.closePath();
        letterCtx.fillStyle = grad;
        letterCtx.fill();

        // Delicate luminous crema meniscus shimmer along the rising liquid surface
        if (pBrown > 0.02 && pBrown < 0.99) {
          letterCtx.save();
          letterCtx.strokeStyle = `rgba(248, 214, 174, ${(0.55 * (1 - pBrown * 0.4)).toFixed(4)})`;
          letterCtx.lineWidth = Math.max(1.5, layout.fontSize * 0.045);
          letterCtx.beginPath();
          for (let i = 0; i <= waveSteps; i++) {
            const u = i / waveSteps;
            const x = leftX + u * (rightX - leftX);
            const wy =
              crestY +
              Math.sin(u * Math.PI * 3.5 + tSec * 2.1) * waveAmp * 0.62 +
              Math.cos(u * Math.PI * 6.0 - tSec * 1.45) * waveAmp * 0.38;
            if (i === 0) letterCtx.moveTo(x, wy);
            else letterCtx.lineTo(x, wy);
          }
          letterCtx.stroke();
          letterCtx.restore();
        }

        // Composite the rising gradient-brown fluid text onto the main canvas
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(letterCanvas, 0, 0);
      }

      // Keep animating gently so the soft brown glow & light rays breathe seamlessly
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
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
