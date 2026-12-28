import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronUp } from 'lucide-react';
import sakura from './sakura.webp';
import lookoutPhone from './lookout-phone.webp';
import lookoutEmpty from './lookout-empty.webp';
import viewFar from './view-far.webp';
import viewNear from './view-near.webp';
import benchPov from './bench-pov.webp';
import benchBack from './bench-back.webp';
import phoneImg from './phone.webp';
import sideButton from './side-button.webp';
import sakuraLogo from './sakura-logo.webp';
import song1 from './song1.webp';
import song2 from './song2.webp';
import song3 from './song3.webp';
import song4 from './song4.webp';
import { preloadFlute } from './fluteAudio';
import { chimeReady } from './phoneSound';
import { ALL_WALLPAPER_IMAGES } from './wallpapers';

const ALL_IMAGES = [
  sakura,
  lookoutPhone,
  lookoutEmpty,
  viewFar,
  viewNear,
  benchPov,
  benchBack,
  phoneImg,
  sideButton,
  sakuraLogo,
  song1,
  song2,
  song3,
  song4,
  ...ALL_WALLPAPER_IMAGES,
];

// Retain decoded image elements in memory so browsers never evict or
// lazily re-decode them when the phone or wallpaper picker is opened.
const DECODED_IMAGE_CACHE: HTMLImageElement[] = [];

const PER_ITEM_TIMEOUT = 18000;
const MAX_TOTAL_WAIT = 30000;
const MIN_SETTLE_MS = 650;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | void> {
  return new Promise((resolve) => {
    const id = window.setTimeout(() => resolve(), ms);
    promise.then(
      (v) => {
        window.clearTimeout(id);
        resolve(v);
      },
      () => {
        window.clearTimeout(id);
        resolve();
      },
    );
  });
}

function loadAndDecodeImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'sync';
    img.src = src;
    DECODED_IMAGE_CACHE.push(img);
    const finish = () => resolve();
    if (img.complete) {
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
      return;
    }
    img.addEventListener(
      'load',
      () => {
        if (typeof img.decode === 'function') {
          img.decode().then(finish, finish);
        } else {
          finish();
        }
      },
      { once: true },
    );
    img.addEventListener('error', finish, { once: true });
  });
}

export default function LoadingCurtain({
  gateAudioReady,
  onEnter,
}: {
  gateAudioReady: Promise<void> | null;
  onEnter: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [gone, setGone] = useState(false);

  // Tactile upward drag to literally lift the velvet curtain
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    if (!gateAudioReady) {
      // Safety fallback in case gateAudioReady is not supplied (e.g. standalone mount)
      const wait = window.setTimeout(() => {
        if (!startedRef.current) startedRef.current = true;
      }, 1500);
      return () => window.clearTimeout(wait);
    }
    startedRef.current = true;
    let cancelled = false;
    const began = performance.now();

    const tasks: Array<Promise<unknown>> = [
      ...ALL_IMAGES.map((src) => withTimeout(loadAndDecodeImage(src), PER_ITEM_TIMEOUT)),
      withTimeout(preloadFlute(), PER_ITEM_TIMEOUT),
      withTimeout(chimeReady, PER_ITEM_TIMEOUT),
      withTimeout(gateAudioReady, PER_ITEM_TIMEOUT),
      withTimeout(
        typeof document !== 'undefined' && 'fonts' in document
          ? document.fonts.ready.then(() => undefined)
          : Promise.resolve(),
        6000,
      ),
    ];

    const total = tasks.length;
    let doneCount = 0;

    const tracked = tasks.map((p) =>
      p.finally(() => {
        doneCount += 1;
        if (!cancelled) setProgress(doneCount / total);
      }),
    );

    Promise.race([
      Promise.all(tracked),
      new Promise<void>((resolve) => window.setTimeout(resolve, MAX_TOTAL_WAIT)),
    ]).then(() => {
      if (cancelled) return;
      setProgress(1);
      const elapsed = performance.now() - began;
      const waitMore = Math.max(0, MIN_SETTLE_MS - elapsed);
      window.setTimeout(() => {
        if (!cancelled) setReady(true);
      }, waitMore);
    });

    return () => {
      cancelled = true;
    };
  }, [gateAudioReady]);

  const lift = useCallback(() => {
    if (!ready || lifting) return;
    setDragging(false);
    setDragY(0);
    setLifting(true);
    onEnter();
    window.setTimeout(() => setGone(true), 1650);
  }, [ready, lifting, onEnter]);

  // Allow keyboard Enter / Space once ready
  useEffect(() => {
    if (!ready || lifting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        lift();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, lifting, lift]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!ready || lifting) return;
    if ((e.target as Element).closest('button')) return;
    startYRef.current = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null || !ready || lifting) return;
    const dy = Math.max(0, startYRef.current - e.clientY);
    setDragY(dy);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = Math.max(0, startYRef.current - e.clientY);
    startYRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const threshold = Math.min(110, window.innerHeight * 0.14);
    if (dy >= threshold) {
      lift();
    } else {
      setDragY(0);
    }
  };

  if (gone) return null;

  const pct = Math.round(progress * 100);
  const easedDragY = dragY > 0 ? Math.pow(dragY, 0.94) * 1.25 : 0;
  const transform = lifting
    ? 'translate3d(0, -104%, 0)'
    : easedDragY > 0
      ? `translate3d(0, ${-easedDragY}px, 0)`
      : 'translate3d(0, 0, 0)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ready ? 'Ready to enter' : 'Loading scene'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="fixed inset-0 z-[90] flex touch-none select-none flex-col items-center justify-center overflow-hidden bg-black text-[#fff3f6]"
      style={{
        transform,
        transition: dragging
          ? 'none'
          : lifting
            ? 'transform 1450ms cubic-bezier(0.55, 0.02, 0.14, 1)'
            : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: 'transform',
      }}
    >
      <style>{`
        @keyframes curtainBreath {
          0%, 100% { transform: scale(0.92); opacity: 0.45; }
          50% { transform: scale(1.08); opacity: 0.9; }
        }
        @keyframes curtainHalo {
          0%, 100% { opacity: 0.25; transform: scale(1); }
          50% { opacity: 0.65; transform: scale(1.06); }
        }
        @keyframes curtainFloat {
          0%, 100% { transform: translateY(0); opacity: 0.65; }
          50% { transform: translateY(-4px); opacity: 1; }
        }
        @keyframes curtainRevealText {
          from { opacity: 0; transform: translateY(10px); filter: blur(4px); }
          to { opacity: 1; transform: translateY(0); filter: blur(0); }
        }
      `}</style>

      {/* Whisper-faint atmospheric radial glow so the blackness feels like velvet, never harsh */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-[1400ms]"
        style={{
          opacity: ready ? 1 : 0.4,
          background:
            'radial-gradient(circle at 50% 48%, rgba(232, 145, 174, 0.08) 0%, rgba(160, 100, 130, 0.03) 28%, rgba(0, 0, 0, 0) 62%)',
        }}
        aria-hidden="true"
      />

      {/* Luminous center stage */}
      <div className="relative z-10 flex w-full max-w-xs flex-col items-center px-8 text-center">
        {/* Delicate glowing sakura ember */}
        <div className="relative mb-8 flex h-12 w-12 items-center justify-center" aria-hidden="true">
          <span
            className="absolute inset-0 rounded-full border border-[#f5c6d6]/25 transition-all duration-1000"
            style={{
              transform: ready ? 'scale(1.18)' : 'scale(0.9)',
              opacity: ready ? 0.6 : 0.35,
            }}
          />
          <span
            className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-[#f2a8c2] to-[#ffe6cf] shadow-[0_0_24px_rgba(255,198,218,0.85)]"
            style={{ animation: 'curtainBreath 2.8s ease-in-out infinite' }}
          />
        </div>

        {!ready ? (
          <div className="flex w-full flex-col items-center">
            <p className="font-serif text-2xl font-light tracking-[0.06em] text-[#fceef2]/85">
              Setting the evening…
            </p>
            <div className="mt-6 h-[1.5px] w-48 overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#e99cb7] via-[#f8d0dd] to-[#ffe7c7] transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
            <p className="mt-3 text-[11px] font-light tabular-nums tracking-[0.28em] text-[#f5dce4]/45">
              {pct}%
            </p>
          </div>
        ) : (
          <div
            className="flex w-full flex-col items-center"
            style={{ animation: 'curtainRevealText 900ms ease-out both' }}
          >
            <p className="font-serif text-3xl font-light tracking-[0.05em] text-[#fff2f5]">
              Everything is ready
            </p>
            <p className="mt-2.5 text-xs font-light tracking-[0.14em] text-[#f4d6df]/65">
              The evening waits behind the curtain
            </p>

            <button
              type="button"
              onClick={lift}
              className="group relative mt-10 flex items-center gap-2 rounded-full border border-[#f8d4e0]/45 bg-white/[0.06] px-7 py-3 font-serif text-lg font-light tracking-[0.08em] text-[#fff6f8] shadow-[0_0_40px_rgba(240,160,185,0.16)] backdrop-blur-sm transition duration-300 hover:border-[#ffe1c8]/70 hover:bg-white/[0.11] active:scale-95"
            >
              <span
                className="pointer-events-none absolute -inset-[4px] rounded-full border border-[#ffd8e4]/30"
                style={{ animation: 'curtainHalo 3s ease-in-out infinite' }}
                aria-hidden="true"
              />
              <ChevronUp
                size={18}
                strokeWidth={1.6}
                className="text-[#ffdde7]"
                style={{ animation: 'curtainFloat 1.8s ease-in-out infinite' }}
                aria-hidden="true"
              />
              <span>Lift the curtain</span>
            </button>

            <p className="mt-5 text-[10px] font-light uppercase tracking-[0.3em] text-[#f5dce4]/40">
              Tap or swipe up
            </p>
          </div>
        )}
      </div>

      {/* Warm rose-gold silk edge along the bottom of the curtain as it lifts upward */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 transition-opacity duration-500"
        style={{
          height: '3px',
          opacity: lifting || dragY > 0 ? 1 : 0.35,
          background:
            'linear-gradient(90deg, rgba(255,210,224,0) 0%, rgba(255,212,226,0.55) 28%, rgba(255,232,204,0.85) 50%, rgba(255,212,226,0.55) 72%, rgba(255,210,224,0) 100%)',
          boxShadow: '0 8px 34px 10px rgba(248, 178, 200, 0.28)',
        }}
        aria-hidden="true"
      />
    </div>
  );
}
