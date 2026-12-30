import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Eye, PersonStanding, User } from 'lucide-react';
import benchPov from './bench-pov.webp';
import benchBack from './bench-back.webp';
import { getAssetUrl } from './preloadRegistry';
import {
  drawSakuraPetal,
  ensurePetalAtlas,
  petalSizeForScale,
  pickPetalVariant,
  type PetalVariant,
} from './petals';

const SCENE_W = 941;
const SCENE_H = 1672;

// Minimalist bamboo bansuri icon drawn in the same soft stroke style as Lucide
function FluteIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3.5 18.5 19.5 5.5" strokeWidth="2.8" />
      <path d="M6.4 16.1l0.01 0" strokeWidth="2.2" />
      <circle cx="9.6" cy="13.5" r="0.6" fill="currentColor" stroke="none" />
      <circle cx="12.2" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="9.3" r="0.6" fill="currentColor" stroke="none" />
      <path d="M19.8 3.6c1.1.4 1.6 1.5 1.1 2.4" strokeWidth="1.2" opacity="0.7" />
    </svg>
  );
}

// Gentle breathing 3-bar equalizer while the flute is playing
function SoundWave() {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
      <span
        className="w-[2px] rounded-full bg-[#ffe5ec]"
        style={{ height: '45%', animation: 'fluteBar 1.3s ease-in-out infinite' }}
      />
      <span
        className="w-[2px] rounded-full bg-[#ffe5ec]"
        style={{ height: '90%', animation: 'fluteBar 1.1s ease-in-out 0.25s infinite' }}
      />
      <span
        className="w-[2px] rounded-full bg-[#ffe5ec]"
        style={{ height: '60%', animation: 'fluteBar 1.45s ease-in-out 0.5s infinite' }}
      />
    </span>
  );
}

// Painted blossom anchor positions in normalized image coords (941x1672)
const BENCH_BACK_BLOSSOMS: Array<[number, number]> = [
  [0.03, 0.03], [0.09, 0.03], [0.16, 0.03], [0.24, 0.03], [0.33, 0.03], [0.42, 0.02],
  [0.04, 0.08], [0.12, 0.07], [0.21, 0.08], [0.30, 0.07], [0.36, 0.09],
  [0.06, 0.13], [0.15, 0.12], [0.24, 0.12], [0.32, 0.14],
  [0.04, 0.18], [0.12, 0.17], [0.21, 0.17], [0.06, 0.22], [0.14, 0.21],
];

const BENCH_POV_BLOSSOMS: Array<[number, number]> = [
  [0.02, 0.02], [0.08, 0.02], [0.14, 0.02],
  [0.03, 0.05], [0.09, 0.05], [0.16, 0.05],
  [0.04, 0.08], [0.11, 0.07], [0.19, 0.07], [0.25, 0.08],
  [0.06, 0.10], [0.14, 0.10], [0.21, 0.10],
  [0.03, 0.12], [0.08, 0.13], [0.15, 0.12], [0.11, 0.15],
];

interface BenchPetal {
  x: number; // normalized frame X (0..1)
  y: number; // normalized frame Y (0..1)
  vx: number;
  vy: number;
  swirl: number;
  spin: number;
  phase: number;
  srcSize: number; // painted petal length in source-image px (941x1672)
  variant: PetalVariant;
  alpha: number;
  age: number;
  fadeStartY: number; // gracefully melt away at 65%..80% down
}

function makeBenchPetal(backView: boolean): BenchPetal {
  const anchors = backView ? BENCH_BACK_BLOSSOMS : BENCH_POV_BLOSSOMS;
  const [ax, ay] = anchors[Math.floor(Math.random() * anchors.length)];
  const depth = Math.random();
  return {
    x: ax + (Math.random() - 0.5) * 0.035,
    y: ay + (Math.random() - 0.5) * 0.02,
    vx: 0.012 + Math.random() * 0.032 + depth * 0.01,
    vy: 0.032 + depth * 0.028 + Math.random() * 0.014,
    swirl: 0.008 + Math.random() * 0.014,
    spin: (Math.random() < 0.5 ? -1 : 1) * (0.65 + Math.random() * 1.25),
    phase: Math.random() * Math.PI * 2,
    // Calibrated to the delicate upper-left twigs in each bench painting
    srcSize: backView ? 10 + depth * 5 : 11 + depth * 6,
    variant: pickPetalVariant(),
    alpha: 0.72 + depth * 0.24,
    age: 0,
    fadeStartY: 0.65 + Math.random() * 0.15,
  };
}

function BenchPetals({ backView, open }: { backView: boolean; open: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef(backView);
  backRef.current = backView;

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let w = 0;
    let h = 0;
    let imgScale = 1;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth || 1;
      h = canvas.clientHeight || 1;
      imgScale = w / SCENE_W;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', resize);

    ensurePetalAtlas();

    const COUNT = 10;
    let shownBack = backRef.current;
    const seed = (isBack: boolean) =>
      Array.from({ length: COUNT }, () => {
        const p = makeBenchPetal(isBack);
        const warm = Math.random() * 11;
        p.x += p.vx * warm;
        p.y += p.vy * warm;
        p.age = warm;
        return p;
      });
    let petals = seed(shownBack);

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      if (backRef.current !== shownBack) {
        shownBack = backRef.current;
        petals = seed(shownBack);
      }
      const palette = shownBack ? 'bench-back' : 'bench-pov';

      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.age += dt;
        const drop = Math.min(1, 0.25 + p.age / 1.8);
        p.x += (p.vx + Math.sin(t * 0.6 + p.phase) * 0.008) * dt;
        p.y += p.vy * drop * dt;

        const turn = t * p.spin + p.phase;
        const u = p.x + Math.cos(turn) * p.swirl;
        const v = p.y + Math.sin(turn) * p.swirl * 0.55;
        const fadeOut = Math.max(0, Math.min(1, (p.fadeStartY + 0.14 - v) / 0.14));

        if (u > 1.08 || u < -0.08 || v > 0.96 || fadeOut <= 0) {
          petals[i] = makeBenchPetal(shownBack);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha * Math.min(1, p.age / 0.9) * fadeOut;
        ctx.translate(u * w, v * h);
        ctx.rotate(turn * 0.68);
        ctx.scale(0.34 + Math.abs(Math.cos(turn * 1.15)) * 0.66, 1);
        drawSakuraPetal(ctx, petalSizeForScale(p.srcSize, imgScale), p.variant, 0, { palette });
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}

function useBoxSize(ref: RefObject<HTMLDivElement>) {
  const measure = () => {
    const el = ref.current;
    const vw = el?.clientWidth || window.visualViewport?.width || window.innerWidth;
    const vh = el?.clientHeight || window.visualViewport?.height || window.innerHeight;
    const width = Math.min(Math.max(vw, (vh * SCENE_W) / SCENE_H), vh * 0.75);
    const height = (width * SCENE_H) / SCENE_W;
    return { width, height };
  };
  const [size, setSize] = useState(measure);
  useEffect(() => {
    const update = () => setSize(measure());
    update();
    const el = ref.current;
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (el && ro) ro.observe(el);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, [ref]);
  return size;
}

export default function BenchView({
  open,
  flutePlaying,
  sakuraNotice,
  onStand,
  onToggleFlute,
}: {
  open: boolean;
  flutePlaying: boolean;
  sakuraNotice: number; // increments only when clicking flute actually paused Sakura
  onStand: () => void;
  onToggleFlute: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const size = useBoxSize(rootRef);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [backView, setBackView] = useState(false);
  const [noticeVisible, setNoticeVisible] = useState(false);
  const lastNoticeRef = useRef(0);

  // Mount smoothly when opening; keep mounted briefly while fading out on stand
  useEffect(() => {
    if (open) {
      setBackView(false);
      setMounted(true);
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
    setNoticeVisible(false);
    const id = window.setTimeout(() => setMounted(false), 750);
    return () => window.clearTimeout(id);
  }, [open]);

  // Show "Sakura stopped playing" softly below the controls ONLY when flute paused Sakura
  useEffect(() => {
    if (!sakuraNotice || sakuraNotice === lastNoticeRef.current) return;
    lastNoticeRef.current = sakuraNotice;
    setNoticeVisible(true);
    const id = window.setTimeout(() => setNoticeVisible(false), 4500);
    return () => window.clearTimeout(id);
  }, [sakuraNotice]);

  // Hide the notice immediately if flute is stopped
  useEffect(() => {
    if (!flutePlaying) setNoticeVisible(false);
  }, [flutePlaying]);

  if (!mounted) return null;

  const frame: CSSProperties = {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: size.width,
    height: size.height,
    transform: 'translate(-50%, -50%)',
  };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Sitting on the bench"
      className={`absolute inset-0 z-30 overflow-hidden bg-[#120d16] transition-opacity duration-700 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <style>{`
        @keyframes fluteBar {
          0%, 100% { transform: scaleY(0.35); opacity: 0.7; }
          50% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes fluteHalo {
          0%, 100% { opacity: 0.35; transform: scale(1); }
          50% { opacity: 0.75; transform: scale(1.06); }
        }
      `}</style>

      {/* Optimized WebP scenes framed seamlessly for instant decode on all phones */}
      <div style={frame} className="overflow-hidden">
        <img
          src={getAssetUrl(benchPov)}
          data-shot={!backView ? '' : undefined}
          alt="Looking out over the valley from the bench at sunset"
          draggable={false}
          decoding="sync"
          className={`absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-1000 ease-in-out ${
            backView ? 'opacity-0' : 'opacity-100'
          }`}
        />
        <img
          src={getAssetUrl(benchBack)}
          data-shot={backView ? '' : undefined}
          alt="Back view sitting on the bench facing the sunset"
          draggable={false}
          decoding="sync"
          className={`absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-1000 ease-in-out ${
            backView ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Dynamic scale-aware sakura petals matching each bench view's blossom tree */}
        <BenchPetals backView={backView} open={open} />
      </div>

      {/* Subtle warm darkening at bottom edge so controls always read cleanly */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#120b18]/70 via-[#120b18]/25 to-transparent"
        aria-hidden="true"
      />

      {/* Serene floating controls while sitting */}
      <div
        className="absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-10 flex flex-col items-center"
        style={{ paddingLeft: 'max(4.15rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}
      >
        <div className="flex items-center justify-center gap-1.5 sm:gap-3">
          {/* 1. Stand up & go back */}
          <button
            type="button"
            onClick={onStand}
            aria-label="Stand up and go back"
            className="flex items-center gap-1 whitespace-nowrap rounded-full border border-white/40 bg-[#1c1322]/45 px-2.5 py-2 text-[11px] font-medium tracking-wide text-[#fff4f7] shadow-[0_8px_28px_rgba(10,6,18,0.4)] backdrop-blur-md transition duration-200 hover:bg-[#1c1322]/60 active:scale-95 sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <PersonStanding size={14} strokeWidth={1.8} className="shrink-0 text-[#ffd3df] sm:h-4 sm:w-4" aria-hidden="true" />
            <span>Stand</span>
          </button>

          {/* 2. Toggle eye POV / back view */}
          <button
            type="button"
            onClick={() => setBackView((b) => !b)}
            aria-pressed={backView}
            aria-label={backView ? 'Switch to eye view' : 'See back view'}
            className={`flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-2 text-[11px] font-medium tracking-wide shadow-[0_8px_28px_rgba(10,6,18,0.4)] backdrop-blur-md transition duration-300 active:scale-95 sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-sm ${
              backView
                ? 'border-[#ffd6e3]/75 bg-[#8a3f5c]/55 text-white'
                : 'border-white/40 bg-[#1c1322]/45 text-[#fff4f7] hover:bg-[#1c1322]/60'
            }`}
          >
            {backView ? (
              <Eye size={14} strokeWidth={1.8} className="shrink-0 text-[#ffe2ec] sm:h-4 sm:w-4" aria-hidden="true" />
            ) : (
              <User size={14} strokeWidth={1.8} className="shrink-0 text-[#ffd3df] sm:h-4 sm:w-4" aria-hidden="true" />
            )}
            <span>{backView ? 'Eye view' : 'Back view'}</span>
          </button>

          {/* 3. Soothing bansuri flute */}
          <button
            type="button"
            onClick={onToggleFlute}
            aria-pressed={flutePlaying}
            aria-label={flutePlaying ? 'Stop flute music' : 'Play soothing flute music'}
            className={`relative flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-2 text-[11px] font-medium tracking-wide shadow-[0_8px_28px_rgba(10,6,18,0.4)] backdrop-blur-md transition duration-300 active:scale-95 sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-sm ${
              flutePlaying
                ? 'border-[#ffe3bd]/85 bg-gradient-to-r from-[#8c4362]/70 to-[#9e6351]/65 text-[#fff8ee]'
                : 'border-white/40 bg-[#1c1322]/45 text-[#fff4f7] hover:bg-[#1c1322]/60'
            }`}
          >
            {flutePlaying && (
              <span
                className="pointer-events-none absolute -inset-[3px] rounded-full border border-[#ffe0b8]/55"
                style={{ animation: 'fluteHalo 3.2s ease-in-out infinite' }}
                aria-hidden="true"
              />
            )}
            <FluteIcon className={`h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4 ${flutePlaying ? 'text-[#ffe6c2]' : 'text-[#ffd3df]'}`} />
            <span>Flute</span>
            {flutePlaying && <SoundWave />}
          </button>
        </div>

        {/* Appears below ONLY when tapping Flute actually paused Sakura */}
        <div className="mt-1.5 flex min-h-[22px] items-center justify-center">
          <p
            role="status"
            aria-live="polite"
            className={`whitespace-nowrap rounded-full border border-[#ffd8e4]/35 bg-[#1a1020]/60 px-3 py-0.5 text-[11px] tracking-wide text-[#ffe8ef] backdrop-blur-md transition-all duration-700 ${
              noticeVisible
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-1 opacity-0'
            }`}
          >
            Sakura stopped playing
          </p>
        </div>
      </div>
    </div>
  );
}
