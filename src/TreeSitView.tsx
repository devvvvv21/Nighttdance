import { useEffect, useRef, useState, type RefObject } from 'react';
import { Eye, Music, User } from 'lucide-react';
import treeSitImg from './tree-sit.webp';
import treePovFog from './tree-pov-fog.webp';
import treePovClear from './tree-pov-clear.webp';
import treePovSunset from './tree-pov-sunset.webp';
import treePovDusk from './tree-pov-dusk.webp';
import treePovMoon from './tree-pov-moon.webp';
import { getStoryAtmosphereCurve, type StoryPhase } from './storyMoment';

const WARM_PETALS: [number, number, number][] = [
  [247, 188, 203],
  [244, 169, 189],
  [251, 211, 222],
  [239, 155, 178],
  [255, 224, 232],
];

const MOON_PETALS: [number, number, number][] = [
  [222, 208, 238],
  [208, 198, 232],
  [236, 224, 246],
  [196, 188, 226],
  [242, 234, 250],
];

const blendPetalColor = (idx: number, nightMix: number) => {
  const a = WARM_PETALS[idx];
  const b = MOON_PETALS[idx];
  const r = Math.round(a[0] + (b[0] - a[0]) * nightMix);
  const g = Math.round(a[1] + (b[1] - a[1]) * nightMix);
  const bl = Math.round(a[2] + (b[2] - a[2]) * nightMix);
  return `rgb(${r},${g},${bl})`;
};

interface FreePetal {
  x: number; // 0..1 viewport fraction
  y: number; // 0..1 viewport fraction
  vx: number;
  vy: number;
  swirl: number;
  spin: number;
  phase: number;
  size: number;
  colorIdx: number;
  depth: number; // 0 = distant soft, 1 = close larger
  alpha: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  twinkleSpeed: number;
  phase: number;
  baseAlpha: number;
}

function makePetal(spawnTopOrLeft = false, surge = 0): FreePetal {
  const depth = Math.pow(Math.random(), 0.85);
  const fromBranch = surge > 0.25 ? Math.random() < 0.72 : Math.random() < 0.45;
  return {
    x: spawnTopOrLeft
      ? fromBranch
        ? -0.04 + Math.random() * 0.52
        : Math.random() * 1.05
      : Math.random(),
    y: spawnTopOrLeft
      ? fromBranch
        ? -0.05 + Math.random() * 0.36
        : -0.08 - Math.random() * 0.14
      : Math.random(),
    vx: 0.022 + depth * 0.045 + Math.random() * 0.022,
    vy: 0.042 + depth * 0.048 + Math.random() * 0.025,
    swirl: 0.008 + Math.random() * 0.022,
    spin: (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 1.6),
    phase: Math.random() * Math.PI * 2,
    size: 3.4 + depth * 4.8,
    colorIdx: Math.floor(Math.random() * WARM_PETALS.length),
    depth,
    alpha: 0.48 + depth * 0.44,
  };
}

function makeStars(count: number): Star[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random() * 0.42, // upper sky only
    r: 0.6 + Math.random() * 1.35,
    twinkleSpeed: 0.7 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2,
    baseAlpha: 0.28 + Math.random() * 0.62,
  }));
}

// Same delicate notched sakura petal shape used in the entry scene
function drawPetal(ctx: CanvasRenderingContext2D, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, s * 1.2);
  ctx.bezierCurveTo(-s * 0.78, s * 0.48, -s * 0.82, -s * 0.68, -s * 0.2, -s);
  ctx.lineTo(0, -s * 0.8);
  ctx.lineTo(s * 0.2, -s);
  ctx.bezierCurveTo(s * 0.68, -s * 0.58, s * 0.54, s * 0.52, 0, s * 1.2);
  ctx.fill();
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

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sunsetRef = useRef<HTMLImageElement>(null);
  const duskRef = useRef<HTMLImageElement>(null);
  const moonRef = useRef<HTMLImageElement>(null);
  const fogRef = useRef<HTMLImageElement>(null);
  const bloomRef = useRef<HTMLDivElement>(null);
  const moonHaloRef = useRef<HTMLDivElement>(null);

  const storyPhaseRef = useRef(storyPhase);
  storyPhaseRef.current = storyPhase;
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

  // Preload all pixel-aligned POV stages so zero flicker ever occurs across transitions
  useEffect(() => {
    if (!open) return;
    [treePovFog, treePovClear, treePovSunset, treePovDusk, treePovMoon].forEach((src) => {
      const img = new Image();
      img.src = src;
    });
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

  // Single 60fps loop driving ALL layers (fog, post-sunset, deep dusk, moonrise,
  // ascending moonlight halo, twinkling stars, and color-shifting petals).
  useEffect(() => {
    if (!mounted) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const petals: FreePetal[] = Array.from({ length: 34 }, () => makePetal(false, 0));
    const stars: Star[] = makeStars(58);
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
          // Interpolate smoothly between 10Hz updates (capped at 0.25s to avoid drifting if stalled)
          const sinceUpdate = Math.min(0.25, (now - lastReportedAt) / 1000);
          smoothSongTime = Math.max(smoothSongTime, rawTime + sinceUpdate);
        } else {
          smoothSongTime = 0;
        }
        songTime = smoothSongTime;
      }

      const curve = getStoryAtmosphereCurve(
        phase,
        songTime,
        fogClearedRef.current || phase === 'done',
      );

      // Update stacked pixel-aligned scene layers directly for silky 60fps dissolves
      if (sunsetRef.current) {
        sunsetRef.current.style.opacity = curve.sunsetOpacity.toFixed(4);
      }
      if (duskRef.current) {
        duskRef.current.style.opacity = curve.duskOpacity.toFixed(4);
      }
      if (moonRef.current) {
        moonRef.current.style.opacity = curve.moonOpacity.toFixed(4);
      }
      if (fogRef.current) {
        fogRef.current.style.opacity = curve.fogOpacity.toFixed(4);
      }
      if (bloomRef.current) {
        bloomRef.current.style.opacity = (curve.bloom * 0.42).toFixed(4);
      }
      if (moonHaloRef.current) {
        moonHaloRef.current.style.opacity = curve.moonGlow.toFixed(4);
        moonHaloRef.current.style.background = `radial-gradient(circle at 76% ${(curve.moonGlowY * 100).toFixed(2)}%, rgba(226, 236, 255, 0.92) 0%, rgba(164, 192, 245, 0.42) 28%, rgba(105, 136, 204, 0) 68%)`;
      }

      ctx.clearRect(0, 0, w, h);

      // Delicate twinkling stars fade in gently through late dusk & moonlight
      if (curve.starsOpacity > 0.01) {
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const twinkle = 0.55 + 0.45 * Math.sin(t * s.twinkleSpeed + s.phase);
          ctx.globalAlpha = curve.starsOpacity * s.baseAlpha * twinkle;
          ctx.fillStyle = '#f2f6ff';
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Gently spawn more petals during the vocal surge (all stay free in the air)
      while (petals.length < curve.targetPetals) {
        petals.push(makePetal(true, curve.surge));
      }

      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        const breezeBoost = curve.surge * (0.06 + p.depth * 0.08);
        p.x += (p.vx * curve.speedScale + breezeBoost + Math.sin(t * 0.55 + p.phase) * 0.008) * dt;
        p.y += p.vy * curve.speedScale * dt;

        // Recycle petals that float past the screen edge (or trim excess after surge settles)
        if (p.y > 1.08 || p.x > 1.12 || p.x < -0.12) {
          if (petals.length > curve.targetPetals) {
            petals.splice(i, 1);
            continue;
          }
          petals[i] = makePetal(true, curve.surge);
          continue;
        }

        const turn = t * p.spin + p.phase;
        const px = (p.x + Math.cos(turn) * p.swirl) * w;
        const py = (p.y + Math.sin(turn) * p.swirl * 0.55) * h;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(px, py);
        ctx.rotate(turn * 0.72);
        ctx.scale(0.32 + Math.abs(Math.cos(turn * 1.25)) * 0.68, 1);
        drawPetal(ctx, p.size, blendPetalColor(p.colorIdx, curve.nightMix));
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
      className={`fixed inset-0 z-30 overflow-hidden bg-[#171d36] transition-opacity duration-[1400ms] ease-out ${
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

      {/* POV (close look): 5 pixel-aligned layers transitioning from fog -> sunset -> post-sunset -> deep dusk -> moonlit night */}
      <div
        className={`absolute inset-0 transition-opacity duration-[900ms] ease-in-out ${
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
          ref={moonRef}
          src={treePovMoon}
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

      {/* Subtle golden sunset bloom synced to Aaj Din Chadheya's vocal swell */}
      <div
        ref={bloomRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-screen will-change-[opacity]"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 76% 38%, rgba(255, 224, 178, 0.95) 0%, rgba(255, 180, 162, 0.45) 38%, rgba(255, 180, 162, 0) 72%)',
        }}
      />

      {/* Ascending silvery moonlight halo synced to 2:24–2:34 of Bade Achhe Lagte Hain */}
      <div
        ref={moonHaloRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mix-blend-screen will-change-[opacity]"
        style={{ opacity: 0 }}
      />

      {/* Twinkling stars & color-shifting free-floating cherry blossom petals */}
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
