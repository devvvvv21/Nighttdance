import { useEffect, useMemo, useRef, useState } from 'react';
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
import song1 from './song1.webp';
import song2 from './song2.webp';
import song3 from './song3.webp';
import song4 from './song4.webp';
import song5 from './song5.webp';
import song6 from './song6.webp';

const SONG_ART = [song1, song2, song3, song4, song5, song6];

// Logical dimensions of the warped phone display (matches song*.webp 796x1536 ratio)
const SCREEN_W = 210;
const SCREEN_H = 405;

// The two views. `corners` are the screen of the phone on the table (top-left,
// top-right, bottom-right, bottom-left) in that picture's pixels, and `focusX`
// keeps the phone in frame when a tall screen crops the sides.
type View = {
  withPhone: string;
  empty: string;
  w: number;
  h: number;
  focusX: number;
  corners: Array<[number, number]>;
};
const VIEWS: Record<'pov' | 'back', View> = {
  pov: {
    withPhone: cafePovPhone,
    empty: cafePov,
    w: 1080,
    h: 1920,
    focusX: 0.62,
    corners: [[818, 984], [966, 1000], [901, 1235], [707, 1210]],
  },
  back: {
    withPhone: cafeBackPhone,
    empty: cafeBack,
    w: 1080,
    h: 1920,
    focusX: 0.58,
    corners: [[885, 904], [994, 917], [941, 1062], [813, 1046]],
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
  open,
  phoneOnTable,
  phoneOpen,
  track,
  inkActive,
  onPickUpPhone,
  onRequestFinish,
  confirmOpen,
  onKeepGoing,
  onConfirmFinish,
}: {
  open: boolean;
  phoneOnTable: boolean;
  phoneOpen: boolean;
  track: CafeTrackState;
  inkActive: boolean;
  onPickUpPhone: () => void;
  onRequestFinish: () => void;
  confirmOpen: boolean;
  onKeepGoing: () => void;
  onConfirmFinish: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [viewName, setViewName] = useState<'pov' | 'back'>('pov');
  const view = VIEWS[viewName];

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

  const { matrix3d, ready } = useMemo(() => {
    if (!size.w || !size.h) return { matrix3d: 'none', ready: false };
    const scale = Math.max(size.w / view.w, size.h / view.h);
    const drawW = view.w * scale;
    const drawH = view.h * scale;
    const ox = (size.w - drawW) * view.focusX;
    const oy = (size.h - drawH) * 0.5; // matches the pictures' object-position

    const dst = view.corners.map(([px, py]): [number, number] => [
      ox + px * scale,
      oy + py * scale,
    ]);
    return {
      matrix3d: solveHomographyMatrix3d(SCREEN_W, SCREEN_H, dst),
      ready: true,
    };
  }, [size.w, size.h, view]);

  const progress =
    track.duration > 0 ? Math.min(100, Math.max(0, (track.time / track.duration) * 100)) : 0;
  const coverSrc = getAssetUrl(SONG_ART[track.index] ?? song2);
  // Screen stays lit while music is actively playing and the phone is resting on the table
  const screenLit = phoneOnTable && track.playing;

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[53] overflow-hidden bg-[#1b120c] "
      aria-label="Cafe scene"
    >
      {/* Both views, with and without the phone, stacked so they cross-fade */}
      {Object.entries(VIEWS).flatMap(([name, v]) =>
        [true, false].map((withPhone) => (
          <img
            key={`${name}-${withPhone}`}
            src={getAssetUrl(withPhone ? v.withPhone : v.empty)}
            alt=""
            draggable={false}
            style={{ objectPosition: `${v.focusX * 100}% 50%` }}
            className={`absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-500 ${
              name === viewName && withPhone === phoneOnTable ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )),
      )}

      {/* Perspective-locked phone screen resting on the table */}
      {ready && phoneOnTable && (
        <div
          className="absolute left-0 top-0 overflow-hidden"
          style={{
            width: SCREEN_W,
            height: SCREEN_H,
            transform: matrix3d,
            transformOrigin: '0 0',
            borderRadius: '26px / 22px',
          }}
        >
          {screenLit ? (
            /* Quality-matched active song screen + angled live moving progress bar */
            <div className="relative h-full w-full overflow-hidden bg-[#110e10]">
              <img
                src={coverSrc}
                alt=""
                draggable={false}
                className="h-full w-full select-none object-cover"
                style={{
                  // Softly match the distant painted phone screen's resolution & warm golden-hour light
                  filter: 'blur(0.55px) brightness(0.76) contrast(0.92) saturate(0.84)',
                  transform: 'scale(1.03)',
                }}
              />
              {/* Soft warm darkening band cleanly between artist name and buttons */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0"
                style={{
                  top: '75.5%',
                  height: '7.5%',
                  background:
                    'linear-gradient(to bottom, rgba(16,12,10,0) 0%, rgba(16,12,10,0.48) 50%, rgba(16,12,10,0) 100%)',
                }}
              />
              {/* Live angled progress bar — softened to match the photo's grain & distance */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[10%]"
                style={{
                  top: '79.4%',
                  filter: 'blur(0.55px)',
                  opacity: 0.78,
                }}
              >
                <div className="relative h-[3px] w-full rounded-full bg-white/30">
                  <div
                    className="h-full rounded-full bg-[#fff1dc]"
                    style={{
                      width: `${progress}%`,
                      transition: 'width 120ms linear',
                    }}
                  />
                  <span
                    className="absolute top-1/2 h-[6.5px] w-[6.5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fff1dc]/95 shadow-[0_0_4px_rgba(0,0,0,0.45)]"
                    style={{ left: `${progress}%` }}
                  />
                </div>
              </div>
              {/* Matching warm golden-hour tint & diagonal glass reflection */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(128deg, rgba(255,214,162,0.2) 0%, rgba(255,198,138,0.08) 38%, transparent 60%, rgba(18,12,8,0.22) 100%)',
                  boxShadow: 'inset 0 0 18px rgba(0, 0, 0, 0.5)',
                }}
              />
              {/* Tiny matching top speaker notch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-0 h-[4.2%] w-[48%] -translate-x-1/2 rounded-b-[11px] bg-[#0b0908]/95"
              />
            </div>
          ) : null}

          {/* Invisible click target directly over the resting phone (no visible button) */}
          {!phoneOpen && !inkActive && (
            <button
              type="button"
              onClick={onPickUpPhone}
              aria-label="Pick up phone from table"
              className="absolute inset-0 cursor-pointer bg-transparent focus:outline-none"
            />
          )}
        </div>
      )}

      {!phoneOpen && !inkActive && (
        <>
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
      {confirmOpen && !inkActive && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50 p-6 backdrop-blur-[2px]"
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
        </div>
      )}
    </div>
  );
}
