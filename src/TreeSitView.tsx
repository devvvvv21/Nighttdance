import { useEffect, useRef, useState, type RefObject } from 'react';
import { Eye, User } from 'lucide-react';
import treeSitImg from './tree-sit.webp';
import treePovFog from './tree-pov-fog.webp';
import treePovClear from './tree-pov-clear.webp';
import { getVocalTransitionCurve, type StoryPhase } from './storyMoment';

const PETAL_COLORS = ['#f7bccb', '#f4a9bd', '#fbd3de', '#ef9bb2', '#ffe0e8'];

interface FreePetal {
  x: number; // 0..1 viewport fraction
  y: number; // 0..1 viewport fraction
  vx: number;
  vy: number;
  swirl: number;
  spin: number;
  phase: number;
  size: number;
  color: string;
  depth: number; // 0 = distant soft, 1 = close larger
  alpha: number;
}

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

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
    color: pick(PETAL_COLORS),
    depth,
    alpha: 0.48 + depth * 0.44,
  };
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

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fogRef = useRef<HTMLImageElement>(null);
  const bloomRef = useRef<HTMLDivElement>(null);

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

  // Preload POV images smoothly once the tree-sit scene mounts
  useEffect(() => {
    if (!open) return;
    new Image().src = treePovFog;
    new Image().src = treePovClear;
  }, [open]);

  // Single 60fps loop driving BOTH the free-floating petals and the fog/bloom
  // along the exact same "Aaj Din Chadheya" vocal curve.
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
    let raf = 0;
    let last = performance.now();
    let lastReportedTime = 0;
    let lastReportedAt = performance.now();
    let smoothSongTime = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      let songTime = 0;
      if (storyPhaseRef.current === 'playing') {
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
      } else {
        lastReportedTime = 0;
        lastReportedAt = now;
        smoothSongTime = 0;
      }

      const curve = getVocalTransitionCurve(
        songTime,
        fogClearedRef.current || storyPhaseRef.current === 'done',
      );

      // Update fog opacity & warm golden bloom directly for butter-smooth sync
      if (fogRef.current) {
        fogRef.current.style.opacity = curve.fogOpacity.toFixed(4);
      }
      if (bloomRef.current) {
        bloomRef.current.style.opacity = (curve.bloom * 0.42).toFixed(4);
      }

      // Gently spawn more petals during the vocal surge (all stay free in the air)
      while (petals.length < curve.targetPetals) {
        petals.push(makePetal(true, curve.surge));
      }

      ctx.clearRect(0, 0, w, h);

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
        drawPetal(ctx, p.size, p.color);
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
      className={`fixed inset-0 z-30 overflow-hidden bg-[#f5e6e3] transition-opacity duration-[1400ms] ease-out ${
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

      {/* POV (close look): clear sunset lake underneath, foggy layer lifted along the vocal curve */}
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

      {/* Subtle golden sunset bloom synced to the vocal swell */}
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

      {/* Lush, free-floating cherry blossom petals synced to the vocal curve */}
      <canvas
        ref={canvasRef}
        data-shot
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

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
