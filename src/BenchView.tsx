import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Eye, PersonStanding, User } from 'lucide-react';
import benchPov from './bench-pov.webp';
import benchBack from './bench-back.webp';
import { getAssetUrl } from './preloadRegistry';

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

// Delicate ambient heart-shaped blossom petals drifting from the upper-left sakura branch
const PETALS = [
  { left: '8%', delay: '0s', dur: '11s', size: 11, drift: 48, from: '#fff0f4', to: '#f29eb9' },
  { left: '16%', delay: '3.2s', dur: '13s', size: 9, drift: 62, from: '#ffdbe6', to: '#e48ba8' },
  { left: '4%', delay: '6.1s', dur: '12s', size: 10, drift: 55, from: '#ffe4dc', to: '#eea0a2' },
  { left: '22%', delay: '8.4s', dur: '14s', size: 8.5, drift: 42, from: '#f9d4e4', to: '#d47ea2' },
  { left: '12%', delay: '1.8s', dur: '15s', size: 9.5, drift: 70, from: '#ffeaf0', to: '#eb96b4' },
  { left: '28%', delay: '5.0s', dur: '12.5s', size: 8, drift: 46, from: '#ffd6e2', to: '#dc82a4' },
];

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
        @keyframes benchPetal {
          0% { transform: translate3d(0, -5vh, 0) rotate(0deg); opacity: 0; }
          12% { opacity: 0.72; }
          85% { opacity: 0.55; }
          100% { transform: translate3d(var(--drift, 50px), 82vh, 0) rotate(240deg); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .bench-petal { display: none; }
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

        {/* Soft drifting heart-shaped sakura petals matching the branch in the upper-left corner */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {PETALS.map((p, idx) => (
            <svg
              key={idx}
              viewBox="-12 -12 24 24"
              className="bench-petal absolute -top-4"
              style={
                {
                  left: p.left,
                  width: p.size,
                  height: p.size,
                  ['--drift' as string]: `${p.drift}px`,
                  filter: 'drop-shadow(0 0 4px rgba(255, 200, 216, 0.38))',
                  animation: `benchPetal ${p.dur} linear ${p.delay} infinite`,
                } as CSSProperties
              }
            >
              <defs>
                <linearGradient id={`bp-${idx}`} x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor={p.from} />
                  <stop offset="100%" stopColor={p.to} />
                </linearGradient>
              </defs>
              <path
                d="M0 10.5 C-5.5 6.4 -10.2 0.4 -8.5 -5.2 C-7 -9.8 -1.4 -9.8 0 -5.2 C1.4 -9.8 7 -9.8 8.5 -5.2 C10.2 0.4 5.5 6.4 0 10.5 Z"
                fill={`url(#bp-${idx})`}
                stroke={p.to}
                strokeWidth="0.6"
                strokeOpacity="0.45"
              />
            </svg>
          ))}
        </div>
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
