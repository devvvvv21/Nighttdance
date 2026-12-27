import { useRef, type PointerEvent } from 'react';

const STOPS = [4, 3, 2, 1];

// Vertical zoom bar. It only ever asks for one step up or down.
export default function ZoomSlider({
  level,
  ready,
  onStep,
}: {
  level: number;
  ready: boolean; // false while moving or holding
  onStep: (next: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const towards = (value: number) => {
    if (ready && value !== level) onStep(level + Math.sign(value - level));
  };
  const drag = (e: PointerEvent) => {
    const box = track.current!.getBoundingClientRect();
    const value = 1 + ((box.bottom - e.clientY) / box.height) * 3;
    towards(Math.round(Math.min(4, Math.max(1, value))));
  };
  const bottom = `${((level - 1) / 3) * 100}%`;

  return (
    <div className="absolute right-2 top-1/2 z-40 -translate-y-1/2 rounded-full border border-white/60 bg-white/25 px-1 py-6 shadow-[0_12px_40px_rgba(80,30,60,0.25)] backdrop-blur-xl">
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Zoom"
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={4}
        aria-valuenow={level}
        aria-valuetext={`${level}x`}
        className="relative h-52 w-9 cursor-pointer touch-none select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') towards(Math.min(4, level + 1));
          if (e.key === 'ArrowDown') towards(Math.max(1, level - 1));
        }}
      >
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/80" />
        <span
          className="absolute bottom-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-[#e8799f] transition-all duration-[1400ms] ease-in-out"
          style={{ height: bottom }}
        />
        {STOPS.map((s) => (
          <span
            key={s}
            className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 font-serif text-sm text-[#8a3f5c] [text-shadow:0_0_6px_white]"
            style={{ bottom: `${((s - 1) / 3) * 100}%` }}
          >
            {s}×
          </span>
        ))}
        <span
          className={`absolute left-1/2 flex h-10 w-10 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border font-serif text-base transition-all duration-[1400ms] ease-in-out ${
            ready
              ? 'border-white bg-white text-[#8a3f5c] shadow-[0_0_18px_rgba(232,121,159,0.8)]'
              : 'border-white/70 bg-white/70 text-[#8a3f5c]/50'
          }`}
          style={{ bottom }}
        >
          {level}×
        </span>
      </div>
    </div>
  );
}
