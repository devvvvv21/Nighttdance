import { Coffee } from 'lucide-react';
import {
  LETTER_BODY,
  LETTER_BUTTON_LABEL,
  LETTER_FADE_DURATION_MS,
  LETTER_HEADING,
} from './cafeContent';
import { CAFE_GLASS } from './cafeStyles';

export default function LetterOverlay({
  visible,
  onWannaDrink,
}: {
  visible: boolean;
  onWannaDrink: () => void;
}) {
  const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div
      className={`fixed inset-0 z-[52] flex items-center justify-center overflow-hidden p-5 ${
        visible ? 'visible opacity-100' : 'pointer-events-none invisible opacity-0'
      }`}
      style={{
        transitionProperty: 'opacity, visibility',
        transitionDuration: `${LETTER_FADE_DURATION_MS}ms`,
        transitionTimingFunction: ease,
        background:
          'radial-gradient(ellipse at center, rgba(30,20,14,0.38) 0%, rgba(18,12,8,0.62) 100%)',
        backdropFilter: 'blur(2.5px)',
        willChange: 'opacity',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={LETTER_HEADING}
    >
      {/* Subtle handmade cream stationery card — stays fixed in place */}
      <div
        className={`relative flex max-h-[min(34rem,calc(100dvh-2.5rem))] w-full max-w-[20.5rem] flex-col overflow-hidden rounded-[6px] ${
          visible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-[0.985] opacity-0'
        }`}
        style={{
          transitionProperty: 'opacity, transform',
          transitionDuration: `${LETTER_FADE_DURATION_MS}ms`,
          transitionTimingFunction: ease,
          willChange: 'opacity, transform',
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

        {/* Content: only the inner body words scroll; the page, heading, and button stay fixed */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-7 pb-8 pt-9 text-center text-[#3f2b1d]">
          {/* Scrollable note body */}
          <div
            className="letter-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1.5 space-y-3.5 text-left text-[0.95rem] leading-[1.68] tracking-[0.01em] text-[#4a3322] touch-pan-y"
            style={{
              fontFamily: "'Jost', sans-serif",
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {LETTER_BODY.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          {/* Ornamental divider above the bottom heading */}
          <div className="my-6 flex shrink-0 items-center justify-center gap-3 opacity-65">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#8d6340]/55" />
            <span className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[#8d6340]/70" />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#8d6340]/55" />
          </div>

          {/* Bottom heading */}
          <h2
            className="shrink-0 font-serif text-[2rem] font-normal leading-none tracking-[0.04em] text-[#3a2517]"
            style={{ textShadow: '0 1px 0 rgba(255,248,236,0.65)' }}
          >
            {LETTER_HEADING}
          </h2>

          {/* Single action button on the paper — no back or close button */}
          <button
            type="button"
            onClick={onWannaDrink}
            className={`${CAFE_GLASS} mx-auto mt-6 shrink-0 px-8 py-3 text-[0.92rem]`}
          >
            <Coffee size={15} strokeWidth={1.8} className="opacity-90" aria-hidden="true" />
            {LETTER_BUTTON_LABEL}
          </button>
        </div>
      </div>
    </div>
  );
}
