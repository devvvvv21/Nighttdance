import { useEffect, useMemo, useRef, useState } from 'react';
import { DoorOpen } from 'lucide-react';
import cafeImg from './cafe.webp';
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

const SCENE_W = 941;
const SCENE_H = 1671;

// Logical dimensions of the warped phone display (matches song*.webp 796x1536 ratio)
const SCREEN_W = 210;
const SCREEN_H = 405;

// Measured inner display corners of the phone resting on the table in src/cafe.webp (941x1671)
const PHONE_CORNERS: Array<[number, number]> = [
  [678, 824], // top-left
  [861, 837], // top-right
  [779, 1112], // bottom-right
  [570, 1084], // bottom-left
];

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
    const scale = Math.max(size.w / SCENE_W, size.h / SCENE_H);
    const drawW = SCENE_W * scale;
    const drawH = SCENE_H * scale;
    const ox = (size.w - drawW) * 0.5;
    const oy = (size.h - drawH) * 0.5; // matches object-cover object-center

    const dst = PHONE_CORNERS.map(([px, py]): [number, number] => [
      ox + px * scale,
      oy + py * scale,
    ]);
    return {
      matrix3d: solveHomographyMatrix3d(SCREEN_W, SCREEN_H, dst),
      ready: true,
    };
  }, [size.w, size.h]);

  const progress =
    track.duration > 0 ? Math.min(100, Math.max(0, (track.time / track.duration) * 100)) : 0;
  const coverSrc = getAssetUrl(SONG_ART[track.index] ?? song2);
  // Screen stays lit while music is actively playing and the phone is resting on the table
  const screenLit = phoneOnTable && track.playing;

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[53] overflow-hidden bg-[#1b120c] transition-opacity duration-[1600ms] ease-out"
      aria-label="Cafe scene"
    >
      {/* Golden-hour Cafe background */}
      <img
        src={getAssetUrl(cafeImg)}
        alt="Warm sunlit cafe table with coffee and a phone"
        draggable={false}
        className="h-full w-full select-none object-cover object-center"
      />

      {/* Perspective-locked phone screen resting on the table */}
      {ready && (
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
          ) : (
            /* Sleek dark screen-off OLED glass with warm cafe window reflection */
            <div
              className="relative h-full w-full"
              style={{
                background:
                  'linear-gradient(142deg, #1b1716 0%, #0e0c0d 48%, #070607 100%)',
                boxShadow: 'inset 0 0 22px rgba(0, 0, 0, 0.85)',
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(118deg, rgba(255,222,178,0.14) 0%, rgba(255,222,178,0.05) 26%, transparent 48%, rgba(255,214,170,0.04) 76%, transparent 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[12%] top-[8%] h-[42%] w-[24%] rotate-[18deg] rounded-full bg-white/[0.035] blur-[6px]"
              />
            </div>
          )}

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

      {/* Subtle warm top-left exit button (available immediately upon entering the cafe) */}
      {!phoneOpen && !inkActive && (
        <button
          type="button"
          onClick={onRequestFinish}
          aria-label="Finish journey"
          className="fixed left-4 top-[max(1.1rem,env(safe-area-inset-top))] z-[54] flex h-10 w-10 items-center justify-center rounded-full border border-[#f5e3c9]/45 bg-[#2d1e13]/45 text-[#f7e7cf] shadow-[0_8px_24px_rgba(18,10,6,0.34)] backdrop-blur-md transition hover:bg-[#3a2618]/65 active:scale-90"
        >
          <DoorOpen size={18} strokeWidth={1.7} aria-hidden="true" />
        </button>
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
                className="flex-1 rounded-full border border-[#7c5638]/35 bg-[#e6d3b6]/70 px-4 py-2 text-[0.85rem] font-medium text-[#4a311f] transition hover:bg-[#dec7a5] active:scale-95"
              >
                {END_DIALOG_KEEP_LABEL}
              </button>
              <button
                type="button"
                onClick={onConfirmFinish}
                className="flex-1 rounded-full border border-[#4a2e1b]/40 px-4 py-2 text-[0.85rem] font-medium text-[#fbf3e6] shadow-[0_6px_16px_rgba(58,35,18,0.3)] transition hover:brightness-110 active:scale-95"
                style={{
                  background: 'linear-gradient(180deg, #69452c 0%, #482d1a 100%)',
                }}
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
