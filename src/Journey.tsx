import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Search } from 'lucide-react';
import lookout from './lookout.webp';
import farView from './view-far.webp';
import nearView from './view-near.webp';
import type { GateAudio } from './gateAudio';

// Where things sit in the pictures, as fractions [across, down].
// Change these if you change the pictures.
const BINOCULARS: [number, number] = [0.236, 0.575];
const BUTTON: [number, number] = [0.25, 0.515];
const FAR_TREE: [number, number] = [0.51, 0.491];
const NEAR_TREE: [number, number] = [0.501, 0.482];
const ZOOM = 2.4; // how much bigger the tree is in the near view

const at = ([x, y]: [number, number]) => `${x * 100}% ${y * 100}%`;

// every picture covers the screen the same way, so the positions above hold
const frame: CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: 'min(max(100vw, calc(100vh * 941 / 1672)), calc(100vh * 0.75))',
  aspectRatio: '941 / 1672',
  transform: 'translate(-50%, -50%)',
};

// 0 before `from`, 1 after `to`, gently eased in between
const span = (t: number, from: number, to: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

export default function Journey({
  sound,
  onReveal,
  onDone,
}: {
  sound: GateAudio;
  onReveal: () => void;
  onDone: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [going, setGoing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const lookRef = useRef<HTMLImageElement>(null);
  const farRef = useRef<HTMLImageElement>(null);
  const nearRef = useRef<HTMLImageElement>(null);
  const washRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (lookRef.current?.complete) setReady(true);
  }, []);

  useEffect(() => {
    if (!going) return;
    const root = rootRef.current!;
    const look = lookRef.current!;
    const far = farRef.current!;
    const near = nearRef.current!;
    const wash = washRef.current!;
    let raf = 0;
    let start = 0;
    let revealed = false;
    let cancelled = false;

    const step = (now: number) => {
      if (!start) start = now;
      const t = (now - start) / 1000;
      sound.breeze(now / 1000); // the wind begins on the way

      // 1. lean in to the binoculars
      const lean = span(t, 0, 1.3);
      // the binoculars also drift to the middle, as if we bring our eyes to them
      const dx = (0.5 - BINOCULARS[0]) * 100 * lean;
      const dy = (0.5 - BINOCULARS[1]) * 100 * lean;
      look.style.transform = `translate(${dx}%, ${dy}%) scale(${Math.pow(4.5, lean)})`;
      look.style.opacity = String(1 - span(t, 0.8, 1.3));

      // 2. the far view comes into focus, then zooms towards the tree
      const z = span(t, 2.5, 3.9);
      const settle = (0.94 + 0.06 * span(t, 1.15, 1.9)) * (1 + 0.04 * span(t, 1.9, 2.5));
      const farScale = settle * Math.pow(ZOOM / 1.04, z);
      far.style.transform = `scale(${farScale})`;
      far.style.opacity = String(span(t, 1.15, 1.7) * (1 - span(z, 0.92, 1)));
      const blur = 6 * (1 - span(t, 1.2, 2.0));
      far.style.filter = blur > 0.1 ? `blur(${blur}px)` : 'none';

      // 3. the near view takes over, then we dive into the blossoms
      const dive = span(t, 4.6, 6.0);
      const nearScale =
        t < 3.9 ? farScale / ZOOM : (1 + 0.04 * span(t, 3.9, 4.6)) * Math.pow(3.4 / 1.04, dive);
      near.style.transform = `scale(${nearScale})`;
      near.style.opacity = String(revealed ? 0 : span(z, 0.62, 0.95));
      // soft edges while it is still arriving, so no rectangle shows
      const solid = 60 + 90 * span(z, 0.75, 1);
      const mask =
        z < 1
          ? `radial-gradient(ellipse 50% 50% at 50% 50%, #000 ${solid}%, transparent ${solid + 30}%)`
          : 'none';
      near.style.maskImage = mask;
      near.style.webkitMaskImage = mask;

      // 4. a wash of blossom pink, and we are under the tree
      wash.style.opacity = String(span(t, 5.0, 5.7) * (1 - span(t, 5.9, 6.9)));
      if (!revealed && t >= 5.7) {
        revealed = true;
        near.style.opacity = '0';
        root.style.background = 'transparent';
        onReveal();
      }
      if (t >= 6.9) onDone();
      else raf = requestAnimationFrame(step);
    };

    // wait until the views are ready, so nothing pops in half way
    Promise.all([far.decode(), near.decode()])
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) raf = requestAnimationFrame(step);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [going, sound, onReveal, onDone]);

  const picture = 'h-full w-full select-none will-change-transform';

  return (
    <div ref={rootRef} className="absolute inset-0 z-20 overflow-hidden" style={{ background: '#0b0a0d' }}>
      <div style={frame}>
        <img
          ref={lookRef}
          src={lookout}
          alt="A lookout with binoculars facing a blossom tree on a distant hill"
          onLoad={() => setReady(true)}
          onError={() => setReady(true)}
          className={`${picture} transition-opacity duration-500`}
          style={{ transformOrigin: at(BINOCULARS), opacity: ready ? 1 : 0 }}
        />
      </div>
      <div style={frame} className="pointer-events-none">
        <img ref={farRef} src={farView} alt="" className={picture} style={{ transformOrigin: at(FAR_TREE), opacity: 0 }} />
      </div>
      <div style={frame} className="pointer-events-none">
        <img ref={nearRef} src={nearView} alt="" className={picture} style={{ transformOrigin: at(NEAR_TREE), opacity: 0 }} />
      </div>
      <div
        ref={washRef}
        className="pointer-events-none absolute inset-0"
        style={{ opacity: 0, background: 'radial-gradient(circle at 50% 48%, #fff0f4 0%, #f9cfdc 60%, #f3bccd 100%)' }}
      />

      {ready && !going && (
        <div style={frame} className="pointer-events-none">
          <button
            type="button"
            aria-label="दूरबीन से देखो"
            onClick={() => {
              sound.wake(); // browsers allow sound from this tap
              setGoing(true);
            }}
            className="pointer-events-auto absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-white/70 text-[#8a3f5c] shadow-[0_6px_20px_rgba(80,40,70,0.35)] backdrop-blur active:scale-90"
            style={{ left: `${BUTTON[0] * 100}%`, top: `${BUTTON[1] * 100}%` }}
          >
            <span className="absolute inset-0 animate-ping rounded-full border-2 border-white" />
            <Search size={22} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
