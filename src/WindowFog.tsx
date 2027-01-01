import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';
import {
  WINDOW_DROP_MS,
  WINDOW_REFOG_MS,
  WINDOW_STEAM_DELAY_MS,
  WINDOW_STEAM_RISE_MS,
  WINDOW_TEXT,
  WINDOW_WRITE_MS,
  WINDOW_WRITE_START_MS,
} from './cafeContent';
import { createFogSurface, FOG_H, FOG_W, type Drop } from './fogSurface';
import { createHandwriting, type Box } from './handwriting';
import type { Camera, Rect } from './useSceneCamera';

const FINGER_PX = 6.5; // radius of a fingertip on the screen
const SETTLE_EVERY_MS = 90;
const QUICK_STEAM_MS = 1500; // the journey may be ended before the glass has misted
const LAYER_FADE_MS = 700; // a little longer than the pictures take to dissolve

export type FogPane = {
  name: string;
  /** Lays the flat glass into this view's picture. */
  transform: string;
  picture: Rect;
  /** Corners of the big upper pane, on the screen. */
  writeOn: Array<[number, number]>;
};

/** Where a point of the scene lies on the flat glass. */
function toGlass(transform: string, x: number, y: number) {
  const p = new DOMMatrix(transform).inverse().transformPoint({ x, y });
  return { x: p.x / p.w, y: p.y / p.w };
}

function writingBox({ transform, writeOn }: FogPane): { box: Box; floor: number } {
  const [tl, tr, br, bl] = writeOn.map(([x, y]) => toGlass(transform, x, y));
  const left = Math.max(tl.x, bl.x, 0);
  const right = Math.min(tr.x, br.x);
  const top = Math.max(tl.y, tr.y, 0);
  const floor = Math.min(bl.y, br.y);
  const w = right - left;
  const h = floor - top;
  return { box: { x: left + w * 0.07, y: top + h * 0.1, w: w * 0.84, h: h * 0.68 }, floor };
}

// it gathers, lets go, catches on the glass and runs on
function dropAt(from: { x: number; y: number }, floor: number, size: number, u: number): Drop {
  const swell = Math.min(1, u / 0.22);
  const t = Math.max(0, (u - 0.22) / 0.78);
  const run = t * t * (3 - 2 * t) + Math.sin(t * Math.PI * 3) * 0.045 * (1 - t);
  return { x: from.x, y: from.y + (floor - from.y) * Math.max(0, run), fromY: from.y, size: size * swell };
}

export type FogCanvases = Map<string, HTMLCanvasElement>;

/** Shows the shared mist inside one picture layer, so it dissolves together with that picture. */
export function FogGlass({
  layerKey,
  pane: { name, transform, picture },
  mask,
  canvasesRef,
}: {
  layerKey: string;
  pane: FogPane;
  /** Opaque where there is glass: keeps mist off the frame, the flowers and the head. */
  mask: string;
  canvasesRef: RefObject<FogCanvases>;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{
        ...picture,
        maskImage: `url(${mask})`,
        maskSize: '100% 100%',
        maskRepeat: 'no-repeat',
        WebkitMaskImage: `url(${mask})`,
        WebkitMaskSize: '100% 100%',
        WebkitMaskRepeat: 'no-repeat',
      }}
    >
      <div className="absolute" style={{ left: -picture.left, top: -picture.top }}>
        <canvas
          ref={(el) => {
            if (el) canvasesRef.current?.set(layerKey, el);
            else canvasesRef.current?.delete(layerKey);
          }}
          data-window-fog={name}
          width={FOG_W * 2}
          height={FOG_H * 2}
          className="absolute left-0 top-0 max-w-none"
          style={{ width: FOG_W, height: FOG_H, transform, transformOrigin: '0 0' }}
        />
      </div>
    </div>
  );
}

function copyCanvas(from: HTMLCanvasElement, to: HTMLCanvasElement) {
  const ctx = to.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(from, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/** The one live mist on the window: its timing, the finger and the last words. */
export default function WindowFog({
  panes,
  activeName,
  activeLayer,
  previousLayer,
  canvasesRef,
  inCafe,
  writable,
  finale,
  containerRef,
  cameraRef,
}: {
  panes: FogPane[];
  activeName: string;
  activeLayer: string;
  /** Still visible underneath while the active layer dissolves in. */
  previousLayer: string | null;
  canvasesRef: RefObject<FogCanvases>;
  inCafe: boolean;
  writable: boolean;
  finale: boolean;
  containerRef: RefObject<HTMLDivElement>;
  cameraRef: RefObject<Camera>;
}) {
  const surface = useRef<ReturnType<typeof createFogSurface> | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const dirty = useRef(true);
  const active = panes.find((pane) => pane.name === activeName);
  const latest = useRef({ active, activeLayer, previousLayer, finale });
  latest.current = { active, activeLayer, previousLayer, finale };

  useEffect(() => {
    if (!inCafe) return;
    const fog = (surface.current ??= createFogSurface());
    const enteredAt = performance.now();
    let level = 0;
    let lastFrame = enteredAt;
    let lastSettle = enteredAt;
    let marks = false;
    let wasReady = false;
    let finaleAt = 0;
    let writing: { text: ReturnType<typeof createHandwriting>; floor: number } | null = null;
    let shownLayer = '';
    let fadeUntil = 0;
    let frame = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const { active: pane, activeLayer: layer, previousLayer: below, finale: ending } = latest.current;
      const canvas = canvasesRef.current?.get(layer);
      if (!pane || !canvas || !fog.ready) return;
      const dt = now - lastFrame;
      lastFrame = now;
      let changed = dirty.current || !wasReady;
      wasReady = true;
      if (layer !== shownLayer) {
        shownLayer = layer;
        fadeUntil = now + LAYER_FADE_MS;
        changed = true;
      }

      if (ending && !writing) {
        finaleAt = now;
        const { box, floor } = writingBox(pane);
        writing = { text: createHandwriting(WINDOW_TEXT, box, WINDOW_WRITE_MS), floor };
      }

      if (level < 1 && (ending || now - enteredAt > WINDOW_STEAM_DELAY_MS)) {
        level = Math.min(1, level + dt / (ending ? QUICK_STEAM_MS : WINDOW_STEAM_RISE_MS));
        changed = true;
      }

      if (now - lastSettle >= SETTLE_EVERY_MS) {
        // old marks close quickly to leave room for the last words
        const life = ending ? QUICK_STEAM_MS : WINDOW_REFOG_MS;
        if (fingers.current.size === 0 || ending) marks = fog.settle((now - lastSettle) / life);
        lastSettle = now;
        changed ||= marks;
      }

      const ms = now - finaleAt - WINDOW_WRITE_START_MS;
      const dropMs = ms - WINDOW_WRITE_MS;
      if (writing && ms > 0 && dropMs < WINDOW_DROP_MS + 200) changed = true;
      if (!changed) return;
      dirty.current = false;

      const size = writing ? writing.text.lineWidth * 0.95 : 0;
      fog.paint(
        canvas,
        level,
        writing && {
          text: writing.text,
          ms,
          drop:
            dropMs > 0
              ? dropAt(writing.text.dripFrom, writing.floor - size * 1.4, size, Math.min(1, dropMs / WINDOW_DROP_MS))
              : null,
        },
      );
      const fading = now < fadeUntil && below ? canvasesRef.current?.get(below) : null;
      if (fading) copyCanvas(canvas, fading);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inCafe, canvasesRef]);

  const wipeTo = (event: PointerEvent<HTMLDivElement>) => {
    const camera = cameraRef.current;
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!active || !camera || !bounds || !surface.current) return;
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY } of samples.length ? samples : [event]) {
      const sceneX = (clientX - bounds.left - camera.x) / camera.scale;
      const sceneY = (clientY - bounds.top - camera.y) / camera.scale;
      const point = toGlass(active.transform, sceneX, sceneY);
      const beside = toGlass(active.transform, sceneX + 1, sceneY);
      const perPixel = Math.hypot(beside.x - point.x, beside.y - point.y) / camera.scale;
      const from = fingers.current.get(event.pointerId) ?? point;
      surface.current.wipe(from.x, from.y, point.x, point.y, FINGER_PX * perPixel);
      fingers.current.set(event.pointerId, point);
    }
    dirty.current = true;
  };
  const lift = (event: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(event.pointerId);
  };

  // a stroke ends when the view changes, or it would streak across to the new view's spot
  useEffect(() => {
    fingers.current.clear();
  }, [writable, activeName]);

  if (!writable || !active) return null;

  return (
    <div
      aria-hidden="true"
      data-window-touch
      className="absolute left-0 top-0 z-[3] touch-none"
      style={{ width: FOG_W, height: FOG_H, transform: active.transform, transformOrigin: '0 0' }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        wipeTo(event);
      }}
      onPointerMove={(event) => {
        if (fingers.current.has(event.pointerId)) wipeTo(event);
      }}
      onPointerUp={lift}
      onPointerCancel={lift}
    />
  );
}
