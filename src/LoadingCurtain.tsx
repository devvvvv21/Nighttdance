import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronUp, RotateCw } from 'lucide-react';
import { preloadAllAssets, type PreloadSnapshot } from './preloadRegistry';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const INITIAL_SNAPSHOT: PreloadSnapshot = {
  percent: 0,
  bytesLoaded: 0,
  bytesTotal: 0,
  itemsDone: 0,
  itemsTotal: 0,
  stage: 'Preparing resources…',
  verifying: false,
  verified: false,
  failed: [],
  retrying: false,
};

export default function LoadingCurtain({
  gateAudioReady,
  onEnter,
}: {
  gateAudioReady?: Promise<void> | null;
  onEnter: () => void;
}) {
  const [snapshot, setSnapshot] = useState<PreloadSnapshot>(INITIAL_SNAPSHOT);
  const [ready, setReady] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [gone, setGone] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Tactile upward drag to literally lift the velvet curtain (only once verified)
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);
  const lastSampleRef = useRef<{ y: number; t: number; v: number }>({ y: 0, t: 0, v: 0 });
  const gateAudioRef = useRef<Promise<void> | null>(gateAudioReady ?? null);

  useEffect(() => {
    gateAudioRef.current = gateAudioReady ?? null;
  }, [gateAudioReady]);

  useEffect(() => {
    const controller = new AbortController();
    setReady(false);

    preloadAllAssets((next) => {
      if (!controller.signal.aborted) {
        setSnapshot(next);
      }
    }, controller.signal).then((finalSnap) => {
      if (controller.signal.aborted) return;
      setSnapshot(finalSnap);
      if (finalSnap.verified && finalSnap.failed.length === 0) {
        setReady(true);
      }
    });

    return () => {
      controller.abort();
    };
  }, [attempt]);

  const handleRetry = useCallback(() => {
    if (ready || lifting) return;
    setSnapshot((prev) => ({
      ...prev,
      stage: 'Retrying missing assets…',
      failed: [],
      retrying: true,
    }));
    setAttempt((n) => n + 1);
  }, [ready, lifting]);

  const lift = useCallback(() => {
    // Strictly refuse to lift unless every asset is genuinely verified.
    if (!ready || !snapshot.verified || snapshot.failed.length > 0 || lifting) return;
    setDragging(false);
    setDragY(0);
    setLifting(true);
    onEnter();
    window.setTimeout(() => setGone(true), 1750);
  }, [ready, snapshot.verified, snapshot.failed.length, lifting, onEnter]);

  // Allow keyboard Enter / Space strictly once verified ready
  useEffect(() => {
    if (!ready || !snapshot.verified || lifting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        lift();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, snapshot.verified, lifting, lift]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!ready || !snapshot.verified || lifting) return;
    if ((e.target as Element).closest('button')) return;
    const now = performance.now();
    startYRef.current = e.clientY;
    lastSampleRef.current = { y: e.clientY, t: now, v: 0 };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null || !ready || !snapshot.verified || lifting) return;
    const now = performance.now();
    const dt = Math.max(8, now - lastSampleRef.current.t);
    const instantV = (lastSampleRef.current.y - e.clientY) / dt; // positive when dragging upward (px/ms)
    lastSampleRef.current = {
      y: e.clientY,
      t: now,
      v: lastSampleRef.current.v * 0.45 + instantV * 0.55,
    };
    const dy = Math.max(0, startYRef.current - e.clientY);
    setDragY(dy);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = Math.max(0, startYRef.current - e.clientY);
    const upwardVelocity = lastSampleRef.current.v;
    startYRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const threshold = Math.min(115, window.innerHeight * 0.14);
    const flicked = dy > 26 && upwardVelocity > 0.45;
    if ((dy >= threshold || flicked) && ready && snapshot.verified) {
      lift();
    } else {
      setDragY(0);
    }
  };

  if (gone) return null;

  const hasFailure = snapshot.failed.length > 0 && !snapshot.retrying && !ready;
  const pct = snapshot.verified ? 100 : Math.min(99, snapshot.percent);
  const vh = typeof window !== 'undefined' ? Math.max(1, window.innerHeight) : 800;
  // Soft progressive silk curve while dragging
  const easedDragY = dragY > 0 ? Math.pow(dragY, 0.96) * 1.18 : 0;
  const dragRatio = lifting ? 1 : Math.min(1, easedDragY / (vh * 0.48));
  const transform = lifting
    ? 'translate3d(0, -108%, 0)'
    : easedDragY > 0
      ? `translate3d(0, ${-easedDragY}px, 0)`
      : 'translate3d(0, 0, 0)';
  const curtainTransition = dragging
    ? 'none'
    : lifting
      ? 'transform 1550ms cubic-bezier(0.22, 1, 0.36, 1), opacity 1300ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'transform 620ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease-out';

  // Decoupled motion for typography & ember so they dissolve gracefully instead of sliding like a box
  const contentParallaxY = lifting ? -42 : -Math.min(36, easedDragY * 0.28);
  const contentOpacity = lifting ? 0 : Math.max(0, 1 - dragRatio * 1.35);
  const contentScale = lifting ? 0.96 : 1 - dragRatio * 0.045;
  const contentBlur = lifting ? 6 : dragRatio * 5;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ready ? 'Ready to enter' : 'Loading scene'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="fixed inset-0 z-[90] flex touch-none select-none flex-col items-center justify-center bg-black text-[#fff3f6]"
      style={{
        transform,
        transition: curtainTransition,
        willChange: 'transform',
      }}
    >
      <style>{`
        @keyframes curtainBreath {
          0%, 100% { transform: scale(0.92); opacity: 0.45; }
          50% { transform: scale(1.08); opacity: 0.92; }
        }
        @keyframes curtainHalo {
          0%, 100% { opacity: 0.22; transform: scale(0.98); }
          50% { opacity: 0.62; transform: scale(1.07); }
        }
        @keyframes curtainFloat {
          0%, 100% { transform: translate3d(0, 0, 0); opacity: 0.7; }
          50% { transform: translate3d(0, -4px, 0); opacity: 1; }
        }
        @keyframes curtainTitleIn {
          0% { opacity: 0; letter-spacing: 0.14em; transform: scale(0.97); filter: blur(6px); }
          100% { opacity: 1; letter-spacing: 0.05em; transform: scale(1); filter: blur(0); }
        }
        @keyframes curtainSubIn {
          0% { opacity: 0; letter-spacing: 0.22em; filter: blur(4px); }
          100% { opacity: 1; letter-spacing: 0.14em; filter: blur(0); }
        }
        @keyframes curtainButtonIn {
          0% { opacity: 0; transform: scale(0.94); filter: blur(4px); }
          100% { opacity: 1; transform: scale(1); filter: blur(0); }
        }
        @keyframes curtainHintIn {
          0% { opacity: 0; letter-spacing: 0.4em; }
          100% { opacity: 1; letter-spacing: 0.3em; }
        }
      `}</style>

      {/* Whisper-faint atmospheric radial glow so the blackness feels like velvet, never harsh */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-[1400ms]"
        style={{
          opacity: lifting ? 0 : ready ? 1 - dragRatio * 0.6 : 0.4,
          background:
            'radial-gradient(circle at 50% 48%, rgba(232, 145, 174, 0.09) 0%, rgba(160, 100, 130, 0.035) 28%, rgba(0, 0, 0, 0) 64%)',
        }}
        aria-hidden="true"
      />

      {/* Luminous center stage — decoupled motion so fonts melt away instead of sliding like a box */}
      <div
        className="relative z-10 flex w-full max-w-xs flex-col items-center px-8 text-center"
        style={{
          transform: `translate3d(0, ${contentParallaxY}px, 0) scale(${contentScale})`,
          opacity: contentOpacity,
          filter: contentBlur > 0.2 ? `blur(${contentBlur.toFixed(1)}px)` : 'none',
          transition: dragging
            ? 'none'
            : lifting
              ? 'transform 900ms cubic-bezier(0.22, 1, 0.36, 1), opacity 650ms cubic-bezier(0.22, 1, 0.36, 1), filter 700ms ease-out'
              : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease-out, filter 420ms ease-out',
          willChange: 'transform, opacity, filter',
        }}
      >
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
              {hasFailure ? 'Could not finish loading' : 'Setting the evening…'}
            </p>

            {/* Real byte-accurate progress bar (never starts above actual %; 0% is truly 0%) */}
            <div className="mt-6 h-[1.5px] w-52 overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#e99cb7] via-[#f8d0dd] to-[#ffe7c7] transition-[width] duration-200 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-3 flex w-52 items-center justify-between text-[11px] font-light tabular-nums tracking-[0.12em] text-[#f5dce4]/55">
              <span>{pct}%</span>
              <span>
                {snapshot.itemsTotal > 0
                  ? `${snapshot.itemsDone}/${snapshot.itemsTotal}`
                  : '…'}
              </span>
            </div>

            <p className="mt-2.5 text-[11px] font-light tracking-[0.06em] text-[#f5dce4]/50">
              {snapshot.retrying ? 'Slow connection — retrying…' : snapshot.stage}
            </p>

            {snapshot.bytesTotal > 0 && !hasFailure && (
              <p className="mt-1 text-[10px] font-light tabular-nums tracking-[0.14em] text-[#f5dce4]/35">
                {formatBytes(snapshot.bytesLoaded)} / {formatBytes(snapshot.bytesTotal)}
              </p>
            )}

            {hasFailure && (
              <div className="mt-5 flex flex-col items-center gap-3">
                <p className="text-[11px] leading-relaxed text-[#f8c4d4]/80">
                  {snapshot.failed.length} resource{snapshot.failed.length === 1 ? '' : 's'} failed
                  to load ({snapshot.failed.slice(0, 2).map((f) => f.label).join(', ')}
                  {snapshot.failed.length > 2 ? '…' : ''}). Check your connection and retry.
                </p>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="flex items-center gap-2 rounded-full border border-[#f8d4e0]/45 bg-white/[0.08] px-5 py-2 text-xs font-medium tracking-[0.12em] text-[#fff6f8] transition hover:bg-white/[0.14] active:scale-95"
                >
                  <RotateCw size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>Retry loading</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex w-full flex-col items-center">
            <p
              className="font-serif text-3xl font-light text-[#fff2f5]"
              style={{ animation: 'curtainTitleIn 1100ms cubic-bezier(0.22, 1, 0.36, 1) both' }}
            >
              Everything is ready
            </p>
            <p
              className="mt-2.5 text-xs font-light text-[#f4d6df]/65"
              style={{ animation: 'curtainSubIn 950ms cubic-bezier(0.22, 1, 0.36, 1) 140ms both' }}
            >
              All {snapshot.itemsTotal} assets verified
            </p>

            <button
              type="button"
              onClick={lift}
              disabled={!ready || !snapshot.verified}
              style={{ animation: 'curtainButtonIn 950ms cubic-bezier(0.22, 1, 0.36, 1) 280ms both' }}
              className="group relative mt-10 flex items-center gap-2 rounded-full border border-[#f8d4e0]/45 bg-white/[0.06] px-7 py-3 font-serif text-lg font-light tracking-[0.08em] text-[#fff6f8] shadow-[0_0_40px_rgba(240,160,185,0.16)] backdrop-blur-sm transition duration-300 hover:border-[#ffe1c8]/70 hover:bg-white/[0.11] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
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

            <p
              className="mt-5 text-[10px] font-light uppercase text-[#f5dce4]/40"
              style={{ animation: 'curtainHintIn 900ms ease-out 440ms both' }}
            >
              Tap or swipe up
            </p>
          </div>
        )}
      </div>

      {/* Feathered silk veil trailing beneath the bottom edge so lifting feels soft, never boxed */}
      <div
        className="pointer-events-none absolute inset-x-0 top-full h-24 transition-opacity duration-500"
        style={{
          opacity: lifting || dragY > 0 ? 1 : 0,
          background:
            'linear-gradient(to bottom, rgba(0, 0, 0, 0.96) 0%, rgba(18, 10, 16, 0.62) 38%, rgba(18, 10, 16, 0.18) 72%, rgba(0, 0, 0, 0) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Warm rose-gold silk edge along the bottom of the curtain as it lifts upward */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 transition-opacity duration-500"
        style={{
          height: '2px',
          opacity: lifting || dragY > 0 ? 0.95 : 0.3,
          background:
            'linear-gradient(90deg, rgba(255,210,224,0) 0%, rgba(255,212,226,0.5) 28%, rgba(255,232,204,0.82) 50%, rgba(255,212,226,0.5) 72%, rgba(255,210,224,0) 100%)',
          boxShadow: '0 8px 34px 10px rgba(248, 178, 200, 0.25)',
        }}
        aria-hidden="true"
      />
    </div>
  );
}
