import { useEffect, useRef } from 'react';
import {
  INK_BROWN_FILL_DURATION_MS,
  INK_FOCUS_SEC,
  INK_FOCUS_START_SEC,
  INK_GLOW_FADE_MS,
  INK_HOLD_AFTER_FILL_MS,
  INK_REVEAL_CENTER_Y,
  INK_REVEAL_CREAM_LIFT,
  INK_REVEAL_DURATION_MS,
  INK_REVEAL_TEXT,
} from './cafeContent';
import '@fontsource/oooh-baby/latin-400.css';
import type { startFinale } from './finaleSound';
import { createInkRenderer, INK_DROPS, INK_FILL_SEC } from './inkShader';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutSine = (u: number) => -(Math.cos(Math.PI * clamp01(u)) - 1) / 2;
const smootherstep = (u: number) => {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

const IVORY = '#f8f2e2';
const SHEEN_MS = 4200;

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
  const trackingRatio = 0;
  const chars = [text];

  const measureAt = (size: number) => {
    const font = `400 ${size}px 'Oooh Baby', cursive`;
    ctx.font = font;
    const gap = size * trackingRatio;
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((sum, cw) => sum + cw, 0) + gap * Math.max(0, chars.length - 1);
    return { font, gap, widths, total };
  };

  const probe = measureAt(probeSize);
  const maxWidth = vw * 0.78;
  const maxHeightCap = vh * 0.25;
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
  sound,
}: {
  active: boolean;
  sound: ReturnType<typeof startFinale> | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    // Dedicated offscreen layers:
    // 1. inkCanvas: organic ink fill with destination-out THANK YOU cutout
    // 2. letterCanvas: rising ivory masked strictly inside THANK YOU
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
    const ink = createInkRenderer();
    let layout: TextLayout = measureCenteredText(ctx, INK_REVEAL_TEXT, 390, 844);
    const startAt = performance.now();
    let nextDrop = 0;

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
      // ink is soft-edged, so it can be drawn a little smaller than the screen
      const inkScale = Math.min(1.25, dpr);
      ink?.resize(Math.max(1, Math.round(w * inkScale)), Math.max(1, Math.round(h * inkScale)));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout = measureCenteredText(ctx, INK_REVEAL_TEXT, w, h);
    };
    resize();
    if (document.fonts) {
      document.fonts.load(layout.font, INK_REVEAL_TEXT).then(() => {
        if (!disposed && w > 0 && h > 0) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          layout = measureCenteredText(ctx, INK_REVEAL_TEXT, w, h);
        }
      });
    }
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);

    const holdEnd = INK_REVEAL_DURATION_MS + INK_HOLD_AFTER_FILL_MS;
    const fillDone = holdEnd + INK_BROWN_FILL_DURATION_MS;
    // the chime and dust start while the ivory is still rising
    const glowStart = holdEnd + INK_BROWN_FILL_DURATION_MS * 0.5;
    // the sim keeps its own clock: the fill always spans the set duration
    const inkPace = (INK_FILL_SEC * 1000) / INK_REVEAL_DURATION_MS;

    let chimed = false;

    const tick = (now: number) => {
      const elapsed = now - startAt;
      const tSec = elapsed * 0.001;
      const pFill = clamp01(elapsed / INK_REVEAL_DURATION_MS);
      const pIvory = elapsed <= holdEnd ? 0 : clamp01((elapsed - holdEnd) / INK_BROWN_FILL_DURATION_MS);
      const pGlow = elapsed <= glowStart ? 0 : clamp01((elapsed - glowStart) / INK_GLOW_FADE_MS);
      if (!chimed && pGlow > 0) {
        chimed = true;
        sound?.chime();
      }
      const centerX = w * 0.5;
      while (nextDrop < INK_DROPS.length && INK_DROPS[nextDrop][2] <= tSec * inkPace) {
        const [x, , hit, size] = INK_DROPS[nextDrop++];
        if (tSec * inkPace - hit < 0.35) sound?.drop(x, size);
      }

      // ── 1. Optional luminous ivory whisper behind the cutout ──
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 0 = only a hazy shape the ink cannot enter, 1 = the word, sharp
      const focus = smootherstep(clamp01((elapsed * 0.001 * inkPace - INK_FOCUS_START_SEC) / INK_FOCUS_SEC));

      if (INK_REVEAL_CREAM_LIFT > 0 && focus > 0.75 && pIvory < 1) {
        const liftIn = easeInOutSine(clamp01((focus - 0.75) / 0.25));
        const liftOut = 1 - smootherstep(clamp01(pIvory / 0.85));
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

      // ── 2. Living ink ──
      inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      inkCtx.globalCompositeOperation = 'source-over';
      inkCtx.clearRect(0, 0, w, h);
      const inkSec = (elapsed * 0.001) * inkPace;
      if (pFill >= 1) {
        inkCtx.fillStyle = '#040303';
        inkCtx.fillRect(0, 0, w, h);
      } else if (ink) {
        ink.draw(inkSec);
        inkCtx.drawImage(ink.canvas, 0, 0, w, h);
      } else {
        inkCtx.fillStyle = `rgba(4, 3, 3, ${smootherstep(pFill).toFixed(4)})`;
        inkCtx.fillRect(0, 0, w, h);
      }

      // Carve the word out of the ink sheet, hazy at first and then sharp
      inkCtx.globalCompositeOperation = 'destination-out';
      inkCtx.save();
      inkCtx.fillStyle = '#000';
      inkCtx.shadowColor = '#000';
      if (focus < 1) {
        // draw the letters off-screen and keep only their blurred shadow
        // (works on every phone, unlike canvas filters)
        const haze = Math.pow(1 - focus, 1.25);
        inkCtx.shadowOffsetX = w * 2 * dpr; // shadow sizes are in device pixels
        inkCtx.shadowBlur = Math.max(1.5, layout.fontSize * (0.032 + 1.1 * haze)) * dpr;
        inkCtx.translate(-w * 2, 0);
        const passes = 2 + Math.round(focus * 2);
        for (let i = 0; i < passes; i++) drawCenteredText(inkCtx, layout);
      } else {
        inkCtx.shadowBlur = Math.max(1.5, layout.fontSize * 0.032);
        drawCenteredText(inkCtx, layout);
        inkCtx.shadowBlur = 0;
        drawCenteredText(inkCtx, layout);
      }
      inkCtx.restore();

      // Composite masked ink sheet over the real café scene
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(inkCanvas, 0, 0);

      // each splash is announced by a drop falling in
      if (ink && pFill < 1) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const [dx, dy, hit, size] of INK_DROPS) {
          const before = hit - inkSec;
          const x = dx * w;
          const y = dy * h;
          if (before > 0 && before < 0.5) {
            const k = 1 - before / 0.5;
            const fy = y - (1 - k * k) * h * 0.22;
            const r = Math.min(w, h) * 0.012 * (0.7 + size);
            ctx.fillStyle = `rgba(16, 8, 5, ${(0.25 + 0.7 * k).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(x, fy - r * (2.4 + 3 * k));
            ctx.quadraticCurveTo(x + r * 1.1, fy - r * 0.4, x + r, fy);
            ctx.arc(x, fy, r, 0, Math.PI);
            ctx.quadraticCurveTo(x - r * 1.1, fy - r * 0.4, x, fy - r * (2.4 + 3 * k));
            ctx.fill();
            ctx.fillStyle = `rgba(255,221,173,${k * 0.6})`;
            ctx.beginPath();
            ctx.ellipse(x - r * .42, fy - r * .38, r * .14, r * .37, .24, 0, Math.PI * 2);
            ctx.fill();
          } else if (before <= 0 && before > -.52) {
            const u = -before / .52;
            const radius = Math.min(w, h) * (.009 + .064 * (1 - (1 - u) ** 2));
            ctx.strokeStyle = `rgba(255,216,161,${.36 * (1 - u) ** 2})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(x, y, radius, .3, 5.6);
            ctx.stroke();
          }
        }
      }

      // A trace of the café returns beneath the signature.
      if (pIvory > 0) {
        // close the soft edge of the cutout so nothing shows around the word
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = smootherstep(pIvory);
        ctx.fillStyle = '#040303';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'destination-out';
        const memory = ctx.createRadialGradient(w * .26, h * .24, 0, centerX, h * .45, Math.max(w,h) * .8);
        memory.addColorStop(0, `rgba(0,0,0,${.23 * pGlow})`);
        memory.addColorStop(.62, `rgba(0,0,0,${.095 * pGlow})`);
        memory.addColorStop(1, 'transparent');
        ctx.fillStyle = memory;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';

        letterCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        letterCtx.globalCompositeOperation = 'source-over';
        letterCtx.clearRect(0, 0, w, h);
        letterCtx.fillStyle = '#000';
        drawCenteredText(letterCtx, layout);

        letterCtx.globalCompositeOperation = 'source-in';
        const pad = layout.fontSize * 0.25;
        const crestY = layout.bottomY + pad - easeInOutSine(pIvory) * (layout.bottomY - layout.topY + pad * 2.2);
        const waveAmp = pIvory < 0.98 ? (1 - pIvory * 0.65) * Math.max(4, layout.fontSize * 0.1) : 0;
        const leftX = centerX - layout.totalWidth * 0.55;
        const rightX = centerX + layout.totalWidth * 0.55;

        letterCtx.beginPath();
        letterCtx.moveTo(leftX, layout.bottomY + pad * 2);
        for (let i = 0; i <= 32; i++) {
          const u = i / 32;
          const wy =
            crestY +
            Math.sin(u * Math.PI * 3.5 + tSec * 2.1) * waveAmp * 0.62 +
            Math.cos(u * Math.PI * 6.0 - tSec * 1.45) * waveAmp * 0.38;
          letterCtx.lineTo(leftX + u * (rightX - leftX), wy);
        }
        letterCtx.lineTo(rightX, layout.bottomY + pad * 2);
        letterCtx.closePath();
        letterCtx.fillStyle = IVORY;
        letterCtx.fill();

        const since = elapsed - fillDone;
        const phase = since < 0 ? 1 : since / SHEEN_MS;
        if (phase < 1) {
          const band = Math.max(110, layout.totalWidth * 0.2); // half width
          const lean = 0.55; // how far the band slants
          const travel = layout.totalWidth + band * 4;
          const sx = centerX - travel / 2 + easeInOutSine(phase) * travel;
          const midY = (layout.topY + layout.bottomY) / 2;
          const nx = 1 / (1 + lean * lean);
          const ny = lean * nx;
          const sheen = letterCtx.createLinearGradient(
            sx - band * nx,
            midY - band * ny,
            sx + band * nx,
            midY + band * ny,
          );
          sheen.addColorStop(0, 'transparent');
          sheen.addColorStop(0.35, 'rgba(244, 186, 117, .48)');
          sheen.addColorStop(0.5, '#fffefa');
          sheen.addColorStop(0.65, 'rgba(244, 186, 117, .48)');
          sheen.addColorStop(1, 'transparent');
          letterCtx.globalCompositeOperation = 'source-atop';
          letterCtx.fillStyle = sheen;
          letterCtx.fillRect(0, 0, w, h);
        }

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.save();
        ctx.shadowColor = `rgba(255,201,139,${.45 * pGlow})`;
        ctx.shadowBlur = 10 * dpr;
        ctx.drawImage(letterCanvas, 0, 0);
        ctx.restore();
      }

      // ── 5. Finishing light: ivory dust ──
      if (pGlow > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 46; i++) {
          const seed = Math.sin(i * 91.7) * 43758.5453;
          const u = seed - Math.floor(seed);
          const v = (u * 7.31) % 1;
          const x = (u + Math.sin(tSec * 0.23 + i) * 0.03) * w;
          const y = ((((v - tSec * (0.008 + 0.014 * u)) % 1) + 1) % 1) * h;
          const twinkle = 0.5 + 0.5 * Math.sin(tSec * (0.9 + u) + i * 2.1);
          ctx.fillStyle = `rgba(248, 242, 226, ${(0.4 * pGlow * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.6 + 1.3 * v, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, [active, sound]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[70] h-full w-full pointer-events-auto"
      aria-label={INK_REVEAL_TEXT}
    />
  );
}
