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
    window.setTimeout(() => setGone(true), 1650);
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
    startYRef.current = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null || !ready || !snapshot.verified || lifting) return;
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
    if (dy >= threshold && ready && snapshot.verified) {
      lift();
    } else {
      setDragY(0);
    }
  };

  if (gone) return null;

  const hasFailure = snapshot.failed.length > 0 && !snapshot.retrying && !ready;
  const pct = snapshot.verified ? 100 : Math.min(99, snapshot.percent);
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
          <div
            className="flex w-full flex-col items-center"
            style={{ animation: 'curtainRevealText 900ms ease-out both' }}
          >
            <p className="font-serif text-3xl font-light tracking-[0.05em] text-[#fff2f5]">
              Everything is ready
            </p>
            <p className="mt-2.5 text-xs font-light tracking-[0.14em] text-[#f4d6df]/65">
              All {snapshot.itemsTotal} assets verified
            </p>

            <button
              type="button"
              onClick={lift}
              disabled={!ready || !snapshot.verified}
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
