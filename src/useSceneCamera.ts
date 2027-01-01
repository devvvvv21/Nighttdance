import { useLayoutEffect, useRef, type RefObject } from 'react';

export type Rect = { left: number; top: number; width: number; height: number };
export type Stick = { x: number; y: number }; // each -1..1
export type Camera = { scale: number; x: number; y: number };

const REST_SCALE = 1.085;
const EDGE_PX = 1;
const STICK_REACH_PX = 23;
const STICK_SMOOTH_SEC = 0.13;
const FOCUS_IN_SEC = 1.9;
const FOCUS_OUT_SEC = 2.8;
const FOCUS_MAX_SCALE = 2.8;

const ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Moves the whole cafe scene as one sheet: it follows the joystick, and leans
 * in to `target` while `focused`. `picture` is where the photo lies on the screen;
 * its edges are never allowed to show.
 */
export function useSceneCamera({
  sceneRef,
  active,
  size,
  picture,
  target,
  focused,
  stick,
}: {
  sceneRef: RefObject<HTMLDivElement>;
  active: boolean;
  size: { w: number; h: number };
  picture: Rect | null;
  target: Rect | null;
  focused: boolean;
  stick: { current: Stick };
}) {
  const camera = useRef<Camera>({ scale: 1, x: 0, y: 0 });
  const latest = useRef({ size, picture, target, focused });
  latest.current = { size, picture, target, focused };

  useLayoutEffect(() => {
    if (!active) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const first = { x: 0, y: 0 };
    const shift = { x: 0, y: 0 };
    let focus = 0;
    let written = '';
    let last = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { size: view, picture: photo, target: aim, focused: leaning } = latest.current;
      const scene = sceneRef.current;
      if (!scene || !photo) return;

      // the camera leans toward the knob, so the scene slides the other way
      const goal = { x: -stick.current.x * STICK_REACH_PX, y: -stick.current.y * STICK_REACH_PX };
      // smoothed twice, so the camera starts and settles gently
      const follow = 1 - Math.exp(-dt / STICK_SMOOTH_SEC);
      first.x += (goal.x - first.x) * follow;
      first.y += (goal.y - first.y) * follow;
      shift.x += (first.x - shift.x) * follow;
      shift.y += (first.y - shift.y) * follow;

      focus = clamp(focus + (leaning ? dt / FOCUS_IN_SEC : -dt / FOCUS_OUT_SEC), 0, 1);
      const near = calm ? Number(leaning) : ease(focus);

      let scale = REST_SCALE;
      let centerX = view.w / 2;
      let centerY = view.h / 2;
      if (aim && near > 0) {
        const close = clamp(
          Math.min((view.w * 0.62) / aim.width, (view.h * 0.62) / aim.height),
          REST_SCALE,
          FOCUS_MAX_SCALE,
        );
        scale = REST_SCALE * Math.pow(close / REST_SCALE, near);
        centerX += (aim.left + aim.width / 2 - centerX) * near;
        centerY += (aim.top + aim.height / 2 - centerY) * near;
      }
      const x = clamp(
        view.w / 2 - centerX * scale + shift.x,
        view.w - (photo.left + photo.width - EDGE_PX) * scale,
        -(photo.left + EDGE_PX) * scale,
      );
      const y = clamp(
        view.h / 2 - centerY * scale + shift.y,
        view.h - (photo.top + photo.height - EDGE_PX) * scale,
        -(photo.top + EDGE_PX) * scale,
      );
      camera.current = { scale, x, y };
      // move the sheet as one ready-drawn layer, so the tilted phone screen is not redrawn
      // on every step. Released for the close-up, which has to be drawn sharp.
      const layer = focus === 0 && !leaning ? 'transform' : 'auto';
      if (scene.style.willChange !== layer) scene.style.willChange = layer;
      const transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      if (transform !== written) {
        written = transform;
        scene.style.transform = transform;
      }
    };
    tick(last);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [active, sceneRef, stick]);

  return camera;
}
