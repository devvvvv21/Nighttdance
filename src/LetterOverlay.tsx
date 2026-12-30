import { Coffee } from 'lucide-react';
import {
  LETTER_BODY,
  LETTER_BUTTON_LABEL,
  LETTER_FADE_DURATION_MS,
  LETTER_HEADING,
} from './cafeContent';

export default function LetterOverlay({
  visible,
  onWannaDrink,
}: {
  visible: boolean;
  onWannaDrink: () => void;
}) {
  return (
    <div
      className={`fixed inset-0 z-[52] flex items-center justify-center p-5 transition-all ease-out ${
        visible
          ? 'visible opacity-100'
          : 'pointer-events-none invisible opacity-0'
      }`}
      style={{
        transitionDuration: `${LETTER_FADE_DURATION_MS}ms`,
        background:
          'radial-gradient(ellipse at center, rgba(30,20,14,0.38) 0%, rgba(18,12,8,0.62) 100%)',
        backdropFilter: visible ? 'blur(2.5px)' : 'blur(0px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={LETTER_HEADING}
    >
      {/* Subtle handmade cream stationery card */}
      <div
        className={`relative w-full max-w-[20.5rem] overflow-hidden rounded-[6px] transition-all ease-out ${
          visible ? 'translate-y-0 scale-100' : 'translate-y-5 scale-[0.97]'
        }`}
        style={{
          transitionDuration: `${LETTER_FADE_DURATION_MS}ms`,
          background:
            'linear-gradient(166deg, #f8f0e2 0%, #f1e3cb 46%, #e7d2b3 100%)',
          boxShadow:
            '0 28px 70px rgba(10, 6, 4, 0.58), 0 6px 18px rgba(45, 26, 14, 0.28), inset 0 1px 0 rgba(255, 250, 240, 0.8), inset 0 0 38px rgba(122, 84, 52, 0.16)',
          border: '1px solid rgba(133, 94, 62, 0.34)',
        }}
      >
        {/* Tactile fine paper fiber noise overlay */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22] mix-blend-multiply"
        >
          <filter id="paper-grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="3"
              stitchTiles="stitch"
            />
            <feColorMatrix
              type="matrix"
              values="0.55 0 0 0 0.42  0 0.42 0 0 0.29  0 0 0.28 0 0.16  0 0 0 0.48 0"
            />
          </filter>
          <rect width="100%" height="100%" filter="url(#paper-grain)" />
        </svg>

        {/* Soft pressed horizontal paper fold crease */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[52%] h-[2px] opacity-35"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(112,76,46,0.28) 18%, rgba(255,248,236,0.55) 50%, rgba(112,76,46,0.22) 82%, transparent 100%)',
            boxShadow: '0 1px 2px rgba(96, 63, 38, 0.16)',
          }}
        />

        {/* Delicate inset double hairline border */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[10px] rounded-[3px]"
          style={{
            border: '1px solid rgba(128, 88, 54, 0.22)',
            boxShadow: 'inset 0 0 0 3px transparent, inset 0 0 0 4px rgba(128, 88, 54, 0.08)',
          }}
        />

        {/* Warm corner deckle darkening */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 45%, transparent 56%, rgba(125, 84, 48, 0.18) 100%)',
          }}
        />

        {/* Content */}
        <div className="relative z-10 flex flex-col px-7 pb-8 pt-9 text-center text-[#3f2b1d]">
          {/* Note body */}
          <div
            className="space-y-3.5 text-left text-[0.95rem] leading-[1.68] tracking-[0.01em] text-[#4a3322]"
            style={{ fontFamily: "'Jost', sans-serif" }}
          >
            {LETTER_BODY.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          {/* Ornamental divider above the bottom heading */}
          <div className="my-6 flex items-center justify-center gap-3 opacity-65">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#8d6340]/55" />
            <span className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[#8d6340]/70" />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#8d6340]/55" />
          </div>

          {/* Bottom heading */}
          <h2
            className="font-serif text-[2rem] font-normal leading-none tracking-[0.04em] text-[#3a2517]"
            style={{ textShadow: '0 1px 0 rgba(255,248,236,0.65)' }}
          >
            {LETTER_HEADING}
          </h2>

          {/* Single action button on the paper — no back or close button */}
          <button
            type="button"
            onClick={onWannaDrink}
            className="mx-auto mt-6 inline-flex items-center justify-center gap-2 rounded-full border border-[#5d3d25]/40 px-7 py-2.5 text-[0.92rem] font-medium tracking-[0.04em] text-[#fbf3e6] shadow-[0_8px_22px_rgba(62,38,20,0.34)] transition duration-200 hover:brightness-110 active:scale-95"
            style={{
              background: 'linear-gradient(180deg, #6b472d 0%, #4b301d 100%)',
              fontFamily: "'Jost', sans-serif",
            }}
          >
            <Coffee size={15} strokeWidth={1.8} className="opacity-90" aria-hidden="true" />
            {LETTER_BUTTON_LABEL}
          </button>
        </div>
      </div>
    </div>
  );
}
