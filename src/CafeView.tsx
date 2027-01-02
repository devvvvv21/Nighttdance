import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DoorOpen, Eye, User } from 'lucide-react';
import cafePovPhone from './cafe-pov-phone.webp';
import cafePov from './cafe-pov.webp';
import cafeBackPhone from './cafe-back-phone.webp';
import cafeBack from './cafe-back.webp';
import { CAFE_GLASS, CAFE_GOLD } from './cafeStyles';
import { getAssetUrl } from './preloadRegistry';
import {
  END_DIALOG_BODY,
  END_DIALOG_CONFIRM_LABEL,
  END_DIALOG_KEEP_LABEL,
  END_DIALOG_TITLE,
} from './cafeContent';
import povBlank from './card-pov-blank.webp';
import povFront from './card-pov-front.webp';
import povBack from './card-pov-back.webp';
import backBlank from './card-back-blank.webp';
import backFront from './card-back-front.webp';
import backBack from './card-back-back.webp';
import povGlassPhone from './window-mask-pov-phone.webp';
import povGlass from './window-mask-pov.webp';
import backGlassPhone from './window-mask-back-phone.webp';
import backGlass from './window-mask-back.webp';
import WindowFog, { FogGlass, type FogCanvases, type FogPane } from './WindowFog';
import { FOG_H, FOG_W } from './fogSurface';
import { useSceneCamera, type Rect, type Stick } from './useSceneCamera';
import Joystick from './Joystick';
import { Envelope, EnvelopeReader, ENVELOPE_W, ENVELOPE_H } from './Envelope';

// Logical dimensions of the warped phone display (matches song*.webp 796x1536 ratio)
const SCREEN_W = 210;
const SCREEN_H = 405;
const SCREEN_RADIUS = '22px / 18px';

// The note card on the table. It is laid over the painted card and turns over when tapped.
const CARD_W = 200;
const CARD_H = 250;
const FLIP_GAP_MS = 1100; // taps are ignored this long after a page starts to curl
const FLIP_REVEAL_MS = 100; // the next page is put underneath this long after the curl starts

// The two views. `corners` are the exact inner glass corners of the phone on the
// table (top-left, top-right, bottom-right, bottom-left) in that picture's pixels,
// and `focusX` keeps the phone in frame when a tall screen crops the sides.
// `window.corners` is the whole window, running out of the picture at the top left;
// `window.pane` is its big upper pane. The window is painted a few pixels apart with
// and without the phone, so each picture has its own `glass`.
type ViewName = 'pov' | 'back';
type View = {
  withPhone: string;
  empty: string;
  w: number;
  h: number;
  focusX: number;
  corners: Array<[number, number]>;
  envelope: Array<[number, number]>;
  card: { corners: Array<[number, number]>; blank: string; front: string; back: string };
  window: {
    corners: Array<[number, number]>;
    pane: Array<[number, number]>;
    glass: { withPhone: string; empty: string };
  };
};
const VIEWS: Record<ViewName, View> = {
  pov: {
    withPhone: cafePovPhone,
    empty: cafePov,
    w: 1080,
    h: 1920,
    focusX: 0.62,
    envelope: [[659, 856], [896, 868], [897, 942], [631, 927]],
    corners: [
      [815.3, 984.2],
      [967.6, 999.6],
      [896.3, 1238.4],
      [696.7, 1211.7],
    ],
    card: {
      corners: [[220.8, 671.8], [369.3, 646.3], [399.2, 831.5], [253.3, 866]],
      blank: povBlank,
      front: povFront,
      back: povBack,
    },
    window: {
      corners: [[-30, -5], [322, -34], [374, 622], [-12, 795]],
      pane: [[0, 0], [178, 0], [200, 332], [0, 383]],
      glass: { withPhone: povGlassPhone, empty: povGlass },
    },
  },
  back: {
    withPhone: cafeBackPhone,
    empty: cafeBack,
    w: 1080,
    h: 1918,
    focusX: 0.58,
    envelope: [[775, 812], [948, 823], [945, 876], [756, 862]],
    corners: [
      [884.7, 903.2],
      [992.6, 918.3],
      [934.4, 1062.2],
      [807.4, 1043.5],
    ],
    card: {
      corners: [[527.5, 679.5], [619.5, 661], [634.3, 787], [542.8, 805]],
      blank: backBlank,
      front: backFront,
      back: backBack,
    },
    window: {
      corners: [[-30, -5], [314, -34], [368, 625], [-12, 790]],
      pane: [[0, 0], [170, 0], [198, 331], [0, 378]],
      glass: { withPhone: backGlassPhone, empty: backGlass },
    },
  },
};

export type CafeTrackState = {
  index: number;
  playing: boolean;
  time: number;
  duration: number;
};

/**
 * Solves an 8x8 linear system (Gaussian elimination with partial pivoting)
 * and returns the exact CSS `matrix3d(...)` mapping (0,0)-(w,h) onto 4 target points.
 */
function solveHomographyMatrix3d(
  w: number,
  h: number,
  dst: Array<[number, number]>,
): string {
  const src: Array<[number, number]> = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    if (Math.abs(A[pivot][col]) < 1e-12) return 'none';
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= div;
    b[col] /= div;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  const [pa, pb, pc, pd, pe, pf, pg, ph] = b;
  // Column-major 4x4 CSS matrix3d
  return `matrix3d(${pa},${pd},0,${pg},${pb},${pe},0,${ph},0,0,1,0,${pc},${pf},0,1)`;
}

export default function CafeView({
  letter,
  open,
  phoneOnTable,
  phoneOpen,
  inCafe,
  windowFinale,
  inkActive,
  onPickUpPhone,
  onRequestFinish,
  confirmOpen,
  onKeepGoing,
  onConfirmFinish,
}: {
  letter: string | null; // null: no envelope
  open: boolean;
  phoneOnTable: boolean;
  phoneOpen: boolean;
  inCafe: boolean;
  windowFinale: boolean;
  inkActive: boolean;
  onPickUpPhone: () => void;
  onRequestFinish: () => void;
  confirmOpen: boolean;
  onKeepGoing: () => void;
  onConfirmFinish: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const ending = windowFinale || inkActive;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [viewName, setViewName] = useState<ViewName>('pov');
  const [reading, setReading] = useState(false);
  const closeLetter = useCallback(() => setReading(false), []);
  const canRead = !!letter && inCafe && !phoneOpen && !ending && !confirmOpen;
  useEffect(() => {
    if (!canRead) setReading(false);
  }, [canRead]);

  // the phone is in the picture only while it really lies on the table
  const phoneResting = phoneOnTable && !phoneOpen;
  const activeKey = `${viewName}-${phoneResting}`;
  const [layerState, setLayerState] = useState<{ active: string; prev: string | null }>({
    active: activeKey,
    prev: null,
  });
  if (layerState.active !== activeKey) {
    setLayerState({ active: activeKey, prev: layerState.active });
  }
  const pickingUp =
    layerState.prev === `${viewName}-true` && layerState.active === `${viewName}-false`;
  const settingDown =
    layerState.prev === `${viewName}-false` && layerState.active === `${viewName}-true`;

  // one count for all four pictures, so the same page shows when the view changes
  const [flips, setFlips] = useState(0);
  const lastFlip = useRef(-FLIP_GAP_MS);
  const [turned, setTurned] = useState(0); // follows `flips` a moment later
  useEffect(() => {
    const timer = window.setTimeout(() => setTurned(flips), FLIP_REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [flips]);
  const flipPage = () => {
    const now = performance.now();
    if (now - lastFlip.current < FLIP_GAP_MS) return;
    lastFlip.current = now;
    setFlips((n) => n + 1);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [open]);

  const { matrices, cardMatrices, envelopeMatrices, pictures, fogPanes, ready } = useMemo(() => {
    if (!size.w || !size.h) {
      return {
        matrices: { pov: 'none', back: 'none' } as Record<ViewName, string>,
        cardMatrices: { pov: 'none', back: 'none' } as Record<ViewName, string>,
        envelopeMatrices: { pov: 'none', back: 'none' },
        pictures: null,
        fogPanes: [] as FogPane[],
        ready: false,
      };
    }
    // covers the screen, like the pictures' object-fit and object-position
    const place = (v: View): Rect => {
      const scale = Math.max(size.w / v.w, size.h / v.h);
      const width = v.w * scale;
      const height = v.h * scale;
      return { left: (size.w - width) * v.focusX, top: (size.h - height) * 0.5, width, height };
    };
    const onScreen = (v: View, points: View['corners']) => {
      const { left, top, width } = place(v);
      const scale = width / v.w;
      return points.map(([px, py]): [number, number] => [left + px * scale, top + py * scale]);
    };
    const build = (v: View, corners: View['corners'], w: number, h: number) =>
      solveHomographyMatrix3d(w, h, onScreen(v, corners));
    return {
      matrices: {
        pov: build(VIEWS.pov, VIEWS.pov.corners, SCREEN_W, SCREEN_H),
        back: build(VIEWS.back, VIEWS.back.corners, SCREEN_W, SCREEN_H),
      },
      cardMatrices: {
        pov: build(VIEWS.pov, VIEWS.pov.card.corners, CARD_W, CARD_H),
        back: build(VIEWS.back, VIEWS.back.card.corners, CARD_W, CARD_H),
      },
      envelopeMatrices: {
        pov: build(VIEWS.pov, VIEWS.pov.envelope, ENVELOPE_W, ENVELOPE_H),
        back: build(VIEWS.back, VIEWS.back.envelope, ENVELOPE_W, ENVELOPE_H),
      },
      pictures: { pov: place(VIEWS.pov), back: place(VIEWS.back) },
      fogPanes: (Object.entries(VIEWS) as Array<[ViewName, View]>).map(
        ([name, v]): FogPane => ({
          name,
          transform: build(v, v.window.corners, FOG_W, FOG_H),
          picture: place(v),
          writeOn: onScreen(v, v.window.pane),
        }),
      ),
      ready: true,
    };
  }, [size.w, size.h]);

  const pane = fogPanes.find(({ name }) => name === viewName)?.writeOn;
  const fogCanvases = useRef<FogCanvases>(new Map());
  const stickRef = useRef<Stick>({ x: 0, y: 0 });
  const cameraRef = useSceneCamera({
    sceneRef,
    active: inCafe,
    size,
    picture: pictures?.[viewName] ?? null,
    target: pane
      ? { left: pane[0][0], top: pane[0][1], width: pane[2][0] - pane[0][0], height: pane[3][1] - pane[0][1] }
      : null,
    focused: windowFinale && !inkActive,
    stick: stickRef,
  });

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[53] overflow-hidden bg-[#1b120c]"
      aria-label="Cafe scene"
    >
      {/* the page peels from its lower right corner up to the binding; the top never moves */}
      <style>{`
        @keyframes pagePeel {
          0% { clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%) }
          35% { clip-path: polygon(0 0, 100% 0, 100% 62%, 0 86%) }
          70% { clip-path: polygon(0 0, 100% 0, 100% 22%, 0 42%) }
          100% { clip-path: polygon(0 0, 100% 0, 100% 0, 0 0) }
        }
        @keyframes pageCurl {
          0% { bottom: 0%; height: 0%; transform: skewY(0deg); opacity: 1 }
          35% { bottom: 26%; height: 17%; transform: skewY(-16.7deg) }
          70% { bottom: 68%; height: 14%; transform: skewY(-14deg); opacity: 1 }
          100% { bottom: 100%; height: 2%; transform: skewY(0deg); opacity: 0 }
        }
        @keyframes pageShade {
          0% { top: 100%; transform: skewY(0deg); opacity: 0 }
          35% { top: 74%; transform: skewY(-16.7deg); opacity: 1 }
          70% { top: 32%; transform: skewY(-14deg); opacity: 0.8 }
          100% { top: 0%; transform: skewY(0deg); opacity: 0 }
        }
      `}</style>
      {/* everything painted moves together, so the page, the phone and the mist stay in place on it */}
      <div ref={sceneRef} className="absolute inset-0 origin-top-left">
      {/* Each view keeps its own perspective-locked screen inside the same composited layer
          so switching modes dissolves smoothly over an opaque outgoing frame with zero black flash. */}
      {(Object.entries(VIEWS) as Array<[ViewName, View]>).flatMap(([name, v]) =>
        [true, false].map((withPhone) => {
          const key = `${name}-${withPhone}`;
          const isActive = key === layerState.active;
          const isPrev = key === layerState.prev;
          const fogPane = fogPanes.find((p) => p.name === name);
          // picking up swaps at once; putting down waits for the hand to leave the screen
          const activeMotion = pickingUp
            ? 'transition-none'
            : settingDown
              ? 'transition-opacity delay-300 duration-200'
              : 'transition-opacity duration-500';
          const layerClass = isActive
            ? `z-[2] opacity-100 ${activeMotion}`
            : isPrev
              // kept underneath only while the new picture fades in, then no longer drawn
              ? 'invisible z-[1] opacity-100 [transition:visibility_0s_600ms]'
              : 'z-0 opacity-0 transition-none';

          return (
            <div
              key={key}
              className={`pointer-events-none absolute inset-0 isolate ${layerClass}`}
              style={{ willChange: 'opacity' }}
            >
              <img
                src={getAssetUrl(withPhone ? v.withPhone : v.empty)}
                alt=""
                draggable={false}
                decoding="sync"
                style={pictures ? pictures[name] : { objectPosition: `${v.focusX * 100}% 50%` }}
                className={`select-none object-cover ${pictures ? 'absolute max-w-none' : 'h-full w-full'}`}
              />

              {inCafe && fogPane && (
                <FogGlass
                  layerKey={key}
                  pane={fogPane}
                  mask={getAssetUrl(withPhone ? v.window.glass.withPhone : v.window.glass.empty)}
                  canvasesRef={fogCanvases}
                />
              )}

              {ready && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-0"
                  style={{ width: CARD_W, height: CARD_H, transform: cardMatrices[name], transformOrigin: '0 0' }}
                >
                  {/* a little pad of pages, fixed at the top: the next one lies underneath */}
                  <img src={v.card.blank} alt="" className="absolute inset-0 h-full w-full" />
                  {/* both written pages stay mounted in two stacks. Underneath, the old page stays until
                      the curl is really under way, so a late first frame cannot show the next one */}
                  {[v.card.front, v.card.back].map((src, page) => (
                    <img
                      key={`under-${page}`}
                      src={src}
                      alt=""
                      decoding="sync"
                      className="absolute inset-0 h-full w-full"
                      style={{ visibility: page === turned % 2 ? undefined : 'hidden' }}
                    />
                  ))}
                  {/* on top, the page being turned away */}
                  {[v.card.front, v.card.back].map((src, page) => {
                    const peeling = flips > 0 && page !== flips % 2;
                    return (
                      <img
                        key={`over-${page}`}
                        src={src}
                        alt=""
                        decoding="sync"
                        className="absolute inset-0 z-[1] h-full w-full"
                        style={{
                          visibility: peeling ? undefined : 'hidden',
                          animation: peeling ? 'pagePeel 1.1s cubic-bezier(0.4, 0.05, 0.3, 1) both' : 'none',
                        }}
                      />
                    );
                  })}
                  {flips > 0 && (
                    <div key={flips} className="contents">
                      {/* soft shadow the lifting paper casts on the next page */}
                      <div
                        className="absolute inset-x-[3%] h-[9%]"
                        style={{
                          transformOrigin: '50% 0',
                          background: 'linear-gradient(to bottom, rgba(45,28,14,0.32), rgba(45,28,14,0))',
                          animation: 'pageShade 1.1s cubic-bezier(0.4, 0.05, 0.3, 1) both',
                        }}
                      />
                      {/* its underside, rolled over along the fold: the pad's own paper, lightly shaded */}
                      <div
                        className="absolute inset-x-[1%] z-[2]"
                        style={{
                          transformOrigin: '50% 100%',
                          borderRadius: '6% 6% 2% 2% / 70% 45% 8% 8%',
                          background: `linear-gradient(to top, rgba(70,38,18,0.26) 0%, rgba(255,222,190,0.2) 30%, rgba(255,222,190,0.06) 65%, rgba(70,38,18,0.16) 100%), url(${v.card.blank}) center / 100% ${CARD_H}px`,
                          boxShadow: '0 -3px 7px rgba(45,28,14,0.22)',
                          animation: 'pageCurl 1.1s cubic-bezier(0.4, 0.05, 0.3, 1) both',
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {ready && letter && !reading && (
                <div
                  aria-hidden="true"
                  className="absolute left-0 top-0 origin-top-left"
                  style={{ transform: envelopeMatrices[name] }}
                >
                  <div className="cafe-envelope-shadow" />
                  <Envelope />
                </div>
              )}

              {ready && withPhone && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-0"
                  style={{ width: SCREEN_W, height: SCREEN_H, transform: matrices[name], transformOrigin: '0 0' }}
                >
                  {/* the phone's live screen is copied into this box, even while this layer is hidden.
                      The corners are rounded on the two sheets inside: rounding this filtered box
                      instead makes the browser mask the whole tilted screen again on every camera step */}
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ filter: 'blur(0.4px) brightness(0.8) contrast(0.93) saturate(0.86)' }}
                  >
                    <div
                      data-table-screen
                      className="absolute inset-0 overflow-hidden bg-[#040406]"
                      style={{ borderRadius: SCREEN_RADIUS }}
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        borderRadius: SCREEN_RADIUS,
                        background:
                          'linear-gradient(128deg, rgba(255,214,162,0.2) 0%, rgba(255,198,138,0.08) 38%, transparent 60%, rgba(18,12,8,0.22) 100%)',
                        boxShadow: 'inset 0 0 18px rgba(0, 0, 0, 0.5)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        }),
      )}

      {inCafe && (
        <WindowFog
          panes={fogPanes}
          activeName={viewName}
          activeLayer={layerState.active}
          previousLayer={layerState.prev}
          canvasesRef={fogCanvases}
          inCafe={inCafe}
          writable={!phoneOpen && !ending && !reading}
          finale={windowFinale}
          containerRef={containerRef}
          cameraRef={cameraRef}
        />
      )}

      {ready && canRead && (
        <button
          type="button"
          aria-label="Open the envelope"
          aria-haspopup="dialog"
          className="absolute left-0 top-0 z-[3] origin-top-left cursor-pointer bg-transparent before:absolute before:inset-x-0 before:-bottom-1/3 before:-top-3/4"
          style={{ width: ENVELOPE_W, height: ENVELOPE_H, transform: envelopeMatrices[viewName] }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => setReading(true)}
        />
      )}
      {reading && canRead && letter && (
        <EnvelopeReader
          letter={letter}
          sceneRef={sceneRef}
          transform={envelopeMatrices[viewName]}
          onClose={closeLetter}
        />
      )}

      {/* Tap the note to flip its page up, like a desk calendar */}
      {ready && !phoneOpen && !ending && (
        <button
          type="button"
          onClick={flipPage}
          aria-label="Flip the note page"
          className="absolute left-0 top-0 z-[3] cursor-pointer bg-transparent focus:outline-none"
          style={{ width: CARD_W, height: CARD_H, transform: cardMatrices[viewName], transformOrigin: '0 0' }}
        />
      )}

      {/* Invisible click target directly over the active view's resting phone */}
      {ready && phoneOnTable && !phoneOpen && !ending && (
        <button
          type="button"
          onClick={onPickUpPhone}
          aria-label="Pick up phone from table"
          className="absolute left-0 top-0 z-[3] cursor-pointer bg-transparent focus:outline-none"
          style={{
            width: SCREEN_W,
            height: SCREEN_H,
            transform: matrices[viewName],
            transformOrigin: '0 0',
            borderRadius: SCREEN_RADIUS,
          }}
        />
      )}

      </div>

      {!phoneOpen && !ending && (
        <>
          <Joystick stick={stickRef} />
          <button
            type="button"
            onClick={onRequestFinish}
            aria-label="Finish journey"
            className={`${CAFE_GLASS} fixed left-4 top-[max(1.1rem,env(safe-area-inset-top))] z-[54] h-11 w-11`}
          >
            <DoorOpen size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewName((v) => (v === 'pov' ? 'back' : 'pov'))}
            aria-label={viewName === 'pov' ? 'Switch to back view' : 'Switch to POV'}
            className={`${CAFE_GLASS} fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-4 z-[54] h-11 px-5 text-xs`}
          >
            {viewName === 'pov' ? (
              <User size={15} strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <Eye size={15} strokeWidth={1.6} aria-hidden="true" />
            )}
            {viewName === 'pov' ? 'Back view' : 'POV'}
          </button>
        </>
      )}

      {/* Finish-journey confirmation dialog */}
      {confirmOpen && !ending && createPortal(
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={END_DIALOG_TITLE}
        >
          <div
            className="w-full max-w-[18.5rem] rounded-2xl border border-[#8a6140]/35 px-6 pb-6 pt-7 text-center shadow-[0_24px_60px_rgba(10,6,4,0.55)]"
            style={{
              background:
                'linear-gradient(170deg, #f7efe1 0%, #ede0c8 100%)',
              color: '#3c291b',
            }}
          >
            <h3 className="font-serif text-[1.75rem] font-normal leading-tight text-[#3a2416]">
              {END_DIALOG_TITLE}
            </h3>
            <p
              className="mt-2 text-[0.9rem] leading-relaxed text-[#5a402c]"
              style={{ fontFamily: "'Jost', sans-serif" }}
            >
              {END_DIALOG_BODY}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onKeepGoing}
                className={`${CAFE_GLASS} h-10 flex-1 text-[0.85rem]`}
              >
                {END_DIALOG_KEEP_LABEL}
              </button>
              <button
                type="button"
                onClick={onConfirmFinish}
                className={`${CAFE_GOLD} h-10 flex-1 text-[0.85rem]`}
              >
                {END_DIALOG_CONFIRM_LABEL}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
