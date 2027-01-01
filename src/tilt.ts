type Sensor = { requestPermission?: () => Promise<PermissionState> };
let allowed: Promise<boolean> | undefined;

export function requestTilt() {
  if (allowed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const orientation = window.DeviceOrientationEvent as Sensor | undefined;
  const motion = window.DeviceMotionEvent as Sensor | undefined;
  const sensor = orientation?.requestPermission ? orientation : motion;
  try {
    allowed = sensor?.requestPermission
      ? sensor.requestPermission().then(answer => answer === 'granted', () => false)
      : Promise.resolve(true);
  } catch {
    allowed = undefined;
  }
}

export type Lean = { roll: number; pitch: number };
const RAD = Math.PI / 180;

export function watchTilt(onLean: (lean: Lean) => void) {
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  let source: string | undefined;
  let last = -Infinity;
  const gravity = (kind: string, x: number, y: number, z: number) => {
    const now = performance.now();
    if (source !== kind && now - last < 700) return;
    const length = Math.hypot(x, y, z);
    if (!Number.isFinite(length) || length < 0.1) return;
    last = now;
    source = kind;
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD;
    const horizontal = x * Math.cos(angle) - y * Math.sin(angle);
    const vertical = x * Math.sin(angle) + y * Math.cos(angle);
    onLean({ roll: Math.asin(Math.max(-1, Math.min(1, horizontal / length))), pitch: Math.atan2(-vertical, z) });
  };
  const orient = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta == null || gamma == null) return;
    const c = Math.cos(beta * RAD);
    gravity('orientation', c * Math.sin(gamma * RAD), -Math.sin(beta * RAD), c * Math.cos(gamma * RAD));
  };
  const motion = ({ accelerationIncludingGravity: a }: DeviceMotionEvent) => {
    if (a?.x == null || a.y == null || a.z == null) return;
    gravity('motion', -a.x, -a.y, a.z);
  };
  allowed?.then(granted => {
    if (!granted || controller.signal.aborted) return;
    window.addEventListener('deviceorientation', orient, options);
    window.addEventListener('devicemotion', motion, options);
  });
  return () => controller.abort();
}
