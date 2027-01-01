import { useLayoutEffect, useRef, type RefObject } from 'react';
import { watchTilt, type Lean } from './tilt';

export type Rect = { left: number; top: number; width: number; height: number };
export type Camera = { scale: number; x: number; y: number };

const REST_SCALE = 1.05;
const EDGE_PX = 1; // the photo's very rim is soft, so it stays just out of sight
const TILT_REACH_PX = 12;
const TILT_FULL = 0.3; // radians of lean that move the scene most of the way
const TILT_SMOOTH_SEC = 0.24;
const TILT_RECENTER_SEC = 20; // however the phone is held slowly becomes the new middle
const FOCUS_IN_SEC = 1.9;
const FOCUS_OUT_SEC = 2.8;
const FOCUS_MAX_SCALE = 2.8;

const TURN = Math.PI * 2;
const ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const shortWay = (angle: number) => angle - TURN * Math.round(angle / TURN);

/**
 * Moves the whole cafe scene as one sheet: it follows the phone's tilt, and leans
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
}: {
  sceneRef: RefObject<HTMLDivElement>;
  active: boolean;
  size: { w: number; h: number };
  picture: Rect | null;
  target: Rect | null;
  focused: boolean;
}) {
  const camera = useRef<Camera>({ scale: 1, x: 0, y: 0 });
  const latest = useRef({ size, picture, target, focused });
  latest.current = { size, picture, target, focused };

  useLayoutEffect(() => {
    if (!active) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lean: Lean | null = null;
    let middle: Lean | null = null;
    const first = { x: 0, y: 0 };
    const shift = { x: 0, y: 0 };
    let focus = 0;
    let written = '';
    let last = performance.now();
    let frame = 0;

    const stopTilt = calm
      ? () => undefined
      : watchTilt((next) => {
          lean = next;
          middle ??= { ...next };
        });

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { size: view, picture: photo, target: aim, focused: leaning } = latest.current;
      const scene = sceneRef.current;
      if (!scene || !photo) return;

      const goal = { x: 0, y: 0 };
      if (lean && middle) {
        const roll = shortWay(lean.roll - middle.roll);
        const pitch = shortWay(lean.pitch - middle.pitch);
        middle.roll += (roll * dt) / TILT_RECENTER_SEC;
        middle.pitch += (pitch * dt) / TILT_RECENTER_SEC;
        goal.x = -Math.tanh(roll / TILT_FULL) * TILT_REACH_PX;
        goal.y = Math.tanh(pitch / TILT_FULL) * TILT_REACH_PX;
      }
      // smoothed twice, so neither the sensor's shake nor a sudden start comes through
      const follow = 1 - Math.exp(-dt / TILT_SMOOTH_SEC);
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
      const transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      if (transform !== written) {
        written = transform;
        scene.style.transform = transform;
      }
    };
    tick(last);
    return () => {
      stopTilt();
      cancelAnimationFrame(frame);
    };
  }, [active, sceneRef]);

  return camera;
}
