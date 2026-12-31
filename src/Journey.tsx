import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Search, Smartphone } from 'lucide-react';
import lookoutPhone from './lookout-phone.webp';
import lookoutEmpty from './lookout-empty.webp';
import farView from './view-far.webp';
import nearView from './view-near.webp';
import { getAssetUrl } from './preloadRegistry';
import { useLockScreenReached } from './phoneState';

export const TRAVEL = 1400; // ms for one zoom step

// Where things sit in the pictures, as fractions [across, down].
// Change these if you change the pictures.
const BINOCULARS: [number, number] = [0.244, 0.558];
const BUTTON: [number, number] = [0.244, 0.51];
const PHONE_BUTTON: [number, number] = [0.135, 0.728]; // above the phone on the left bench
const BENCH_BUTTON: [number, number] = [0.79, 0.72]; // above the second bench on the right
const FAR_TREE: [number, number] = [0.51, 0.491];
const NEAR_TREE: [number, number] = [0.501, 0.482];
const ZOOM = 2.4; // how much bigger the tree is in the near view

const at = ([x, y]: [number, number]) => `${x * 100}% ${y * 100}%`;

const SCENE_W = 941;
const SCENE_H = 1672;

// 0 before `from`, 1 after `to`, gently eased in between
const span = (t: number, from: number, to: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

// Minimalist wooden bench icon matching the lookout bench silhouette
function BenchIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 9.5h16M4 13h16M5.5 13v5M18.5 13v5M7 9.5V7.5h10v2" />
    </svg>
  );
}

// Measures the actual visible box so "100vh" behind mobile browser toolbars
// never over-scales the lookout scene or pushes the bench phone/sit buttons off-screen.
function useBoxSize(ref: RefObject<HTMLDivElement>, focusRight: boolean) {
  const measure = () => {
    const el = ref.current;
    const vw = el?.clientWidth || window.visualViewport?.width || window.innerWidth;
    const vh = el?.clientHeight || window.visualViewport?.height || window.innerHeight;
    const width = Math.min(Math.max(vw, (vh * SCENE_W) / SCENE_H), vh * 0.75);
    const height = (width * SCENE_H) / SCENE_W;
    // On ultra-tall narrow phones (e.g. 20:9 / 21:9), centered cropping can push
    // edge buttons off-screen. Nudge the lookout slightly left or right (never
    // past the available bleed) so the active bench button stays easy to tap.
    const cropX = Math.max(0, (width - vw) / 2);
    let shiftX = 0;
    if (!focusRight) {
      const minBtnX = 28;
      const phoneBtnX = PHONE_BUTTON[0] * width - cropX;
      shiftX = Math.min(cropX, Math.max(0, minBtnX - phoneBtnX));
    } else {
      const maxBtnX = vw - 36;
      const benchBtnX = BENCH_BUTTON[0] * width - cropX;
      shiftX = -Math.min(cropX, Math.max(0, benchBtnX - maxBtnX));
    }
    return { width, height, shiftX };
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
  }, [ref, focusRight]);
  return size;
}

export default function Journey({
  level,
  onLook,
  onPhone,
  onSit,
  phoneTaken,
  phoneOpen = false,
  sitting = false,
}: {
  phoneTaken: boolean; // the bench is empty once the phone is picked up
  phoneOpen?: boolean; // pause button ping animations while the phone overlay is open
  onPhone: () => void;
  onSit?: () => void;
  sitting?: boolean;
  level: number; // 1 lookout, 2 far view, 3 near view, 4 under the tree
  onLook: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const size = useBoxSize(rootRef, phoneTaken);
  // binoculars and bench wait until the phone has been switched on
  const phoneReady = useLockScreenReached();
  const frame: CSSProperties = {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: size.width,
    height: size.height,
    transform: 'translate(-50%, -50%)',
  };
  const lookFrame: CSSProperties = {
    ...frame,
    left: `calc(50% + ${size.shiftX}px)`,
  };
  const [ready, setReady] = useState(false);
  const [empty, setEmpty] = useState(phoneTaken);

  // empty bench is already preloaded & verified by preloadRegistry
  useEffect(() => {
    if (!phoneTaken) return;
    const id = window.setTimeout(() => setEmpty(true), 700);
    return () => window.clearTimeout(id);
  }, [phoneTaken]);
  const backRef = useRef<HTMLDivElement>(null);
  const lookRef = useRef<HTMLImageElement>(null);
  const farRef = useRef<HTMLImageElement>(null);
  const nearRef = useRef<HTMLImageElement>(null);
  const washRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(1); // where the zoom is right now, 1 to 4
  const [restedAt, setRestedAt] = useState(level); // the level the zoom has finished arriving at

  useEffect(() => {
    if (lookRef.current?.complete) setReady(true);
    farRef.current?.decode().catch(() => undefined);
    nearRef.current?.decode().catch(() => undefined);
  }, []);

  useEffect(() => {
    // every picture depends only on the position, so going back simply reverses
    const draw = (p: number) => {
      const look = lookRef.current!;
      const far = farRef.current!;
      const near = nearRef.current!;

      const lean = span(p, 1, 1.75);
      const dx = (0.5 - BINOCULARS[0]) * 100 * lean;
      const dy = (0.5 - BINOCULARS[1]) * 100 * lean;
      look.style.transform = `translate(${dx}%, ${dy}%) scale(${Math.pow(4.5, lean)})`;
      look.style.opacity = String(1 - span(p, 1.45, 1.8));

      // only size and opacity change between 2x and 3x, which phones draw easily
      const farScale = p <= 2 ? 0.94 + 0.06 * span(p, 1.5, 2) : Math.pow(ZOOM, span(p, 2, 3));
      const blur = 6 * (1 - span(p, 1.55, 2));
      far.style.transform = `scale(${farScale})`;
      far.style.opacity = String(p < 3 ? span(p, 1.5, 1.85) : 0);
      far.style.filter = blur > 0.1 ? `blur(${blur}px)` : 'none';

      near.style.transform = `scale(${p <= 3 ? farScale / ZOOM : Math.pow(3.4, span(p, 3, 4))})`;
      near.style.opacity = String(span(p, 2.65, 2.97) * (1 - span(p, 3.55, 3.9)));

      washRef.current!.style.opacity = String(span(p, 3.35, 3.7) * (1 - span(p, 3.7, 4)));
      backRef.current!.style.opacity = String(1 - span(p, 3.6, 3.85));
    };

    const from = posRef.current;
    if (from !== level) setRestedAt(0);
    let raf = 0;
    let start = 0;
    // the 2x to 3x step is a little quicker
    const between = Math.min(from, level) >= 2 && Math.max(from, level) <= 3;
    const time = between ? 1100 : TRAVEL;
    const step = (now: number) => {
      if (!start) start = now;
      const k = Math.min(1, (now - start) / time);
      posRef.current = from + (level - from) * k;
      draw(posRef.current);
      if (k < 1) raf = requestAnimationFrame(step);
      else setRestedAt(level);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [level]);

  const picture = 'h-full w-full select-none will-change-transform';

  return (
    <div ref={rootRef} className={`absolute inset-0 z-20 overflow-hidden ${level === 4 ? 'pointer-events-none' : ''}`}>
      <div ref={backRef} data-shot className="absolute inset-0 bg-[#0b0a0d]" />
      <div style={lookFrame}>
        <img
          ref={lookRef}
          data-shot
          src={getAssetUrl(empty ? lookoutEmpty : lookoutPhone)}
          alt="A lookout with binoculars facing a blossom tree on a distant hill"
          onLoad={() => setReady(true)}
          onError={() => setReady(true)}
          className={`${picture} transition-opacity duration-500`}
          style={{ transformOrigin: at(BINOCULARS), opacity: ready ? 1 : 0 }}
        />
      </div>
      <div style={frame} className="pointer-events-none">
        <img ref={farRef} data-shot src={getAssetUrl(farView)} alt="" className={picture} style={{ transformOrigin: at(FAR_TREE), opacity: 0 }} />
      </div>
      <div style={frame} className="pointer-events-none">
        <img ref={nearRef} data-shot src={getAssetUrl(nearView)} alt="" className={picture} style={{ transformOrigin: at(NEAR_TREE), opacity: 0 }} />
      </div>
      <div
        ref={washRef}
        data-shot="wash"
        className="pointer-events-none absolute inset-0"
        style={{ opacity: 0, background: 'radial-gradient(circle at 50% 48%, #fff0f4 0%, #f9cfdc 60%, #f3bccd 100%)' }}
      />

      {/* the lookout buttons wait until the zoom-out has fully finished */}
      {ready && level === 1 && restedAt === 1 && !sitting && (
        <div style={lookFrame} className="pointer-events-none animate-[lookoutIn_450ms_ease-out_both]">
          <style>{'@keyframes lookoutIn { from { opacity: 0 } to { opacity: 1 } }'}</style>
          {phoneTaken && phoneReady && (
            <button
              type="button"
              aria-label="दूरबीन से देखो"
              onClick={onLook}
              className="pointer-events-auto absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-white/70 text-[#8a3f5c] shadow-[0_6px_20px_rgba(80,40,70,0.35)] backdrop-blur active:scale-90"
              style={{ left: `${BUTTON[0] * 100}%`, top: `${BUTTON[1] * 100}%` }}
            >
              {!phoneOpen && <span className="absolute inset-0 animate-ping rounded-full border-2 border-white" />}
              <Search size={22} aria-hidden="true" />
            </button>
          )}
          {!phoneTaken && (
            <button
              type="button"
              aria-label="Pick up the phone"
              onClick={onPhone}
              className="pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-white/75 text-[#8a3f5c] shadow-lg active:scale-90"
              style={{ left: `${PHONE_BUTTON[0] * 100}%`, top: `${PHONE_BUTTON[1] * 100}%` }}
            >
              <Smartphone size={13} aria-hidden="true" />
            </button>
          )}
          {phoneTaken && phoneReady && empty && onSit && (
            <button
              type="button"
              aria-label="Sit on the bench"
              onClick={onSit}
              className="pointer-events-auto absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/95 bg-white/75 text-[#8a3f5c] shadow-[0_6px_22px_rgba(80,40,70,0.35)] backdrop-blur transition-transform duration-200 hover:bg-white/90 active:scale-90"
              style={{ left: `${BENCH_BUTTON[0] * 100}%`, top: `${BENCH_BUTTON[1] * 100}%` }}
            >
              {!phoneOpen && <span className="absolute inset-0 animate-ping rounded-full border-2 border-white/90" />}
              <BenchIcon className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
