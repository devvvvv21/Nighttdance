import { useEffect, useRef, type PointerEvent } from 'react';
import type { Stick } from './useSceneCamera';

const TRAVEL_PX = 22; // how far the knob can leave the middle

export default function Joystick({ stick }: { stick: { current: Stick } }) {
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<number | null>(null);

  const place = (x: number, y: number) => {
    stick.current = { x, y };
    if (knob.current) knob.current.style.transform = `translate(${x * TRAVEL_PX}px, ${y * TRAVEL_PX}px)`;
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left - box.width / 2) / TRAVEL_PX;
    const y = (e.clientY - box.top - box.height / 2) / TRAVEL_PX;
    const length = Math.max(1, Math.hypot(x, y));
    place(x / length, y / length);
  };
  const release = (e: PointerEvent) => {
    if (e.pointerId !== finger.current) return;
    finger.current = null;
    if (knob.current) knob.current.style.transitionDuration = '300ms';
    place(0, 0);
  };
  // if the joystick is hidden mid-drag, the camera still returns to the middle
  useEffect(() => () => { stick.current = { x: 0, y: 0 }; }, [stick]);

  return (
    <div
      aria-label="Move camera"
      className="fixed bottom-[calc(max(1.5rem,env(safe-area-inset-bottom))+3.75rem)] right-4 z-[54] flex h-20 w-20 touch-none select-none items-center justify-center rounded-full border border-white/70 bg-white/10 backdrop-blur-sm"
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (knob.current) knob.current.style.transitionDuration = '0ms';
        drag(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === finger.current) drag(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span
        ref={knob}
        className="h-8 w-8 rounded-full border border-white/80 bg-white/30 transition-transform ease-out"
      />
    </div>
  );
}
