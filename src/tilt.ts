// Which way the phone leans, for looking around the cafe.

type AskingOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };

let asked: Promise<boolean> | null = null;

/**
 * Call from a tap: an iPhone only shows its question then. It is asked once per
 * visit, and a refusal is final; other phones have nothing to ask.
 */
export function requestTilt() {
  if (asked) return;
  const Orientation = window.DeviceOrientationEvent as AskingOrientation | undefined;
  if (!Orientation) asked = Promise.resolve(false);
  else if (typeof Orientation.requestPermission !== 'function') asked = Promise.resolve(true);
  else {
    try {
      asked = Orientation.requestPermission().then((answer) => answer === 'granted', () => false);
    } catch {
      asked = Promise.resolve(false);
    }
  }
}

/** The lean to the right and the lean upright, in radians. */
export type Lean = { roll: number; pitch: number };

const RAD = Math.PI / 180;

// worked out through gravity, because the raw angles jump when a phone is held upright
function readLean({ beta, gamma }: DeviceOrientationEvent): Lean | null {
  if (beta === null || gamma === null) return null;
  const downX = Math.cos(beta * RAD) * Math.sin(gamma * RAD);
  const downY = -Math.sin(beta * RAD);
  const faceUp = Math.cos(beta * RAD) * Math.cos(gamma * RAD);
  const turned = (window.screen.orientation?.angle ?? 0) * RAD;
  const screenX = downX * Math.cos(turned) - downY * Math.sin(turned);
  const screenY = downX * Math.sin(turned) + downY * Math.cos(turned);
  return {
    roll: Math.asin(Math.min(1, Math.max(-1, screenX))),
    pitch: Math.atan2(-screenY, faceUp),
  };
}

/** Reports every reading once permission is there; returns a function that stops it. */
export function watchTilt(onLean: (lean: Lean) => void) {
  let stopped = false;
  const listen = (event: DeviceOrientationEvent) => {
    const lean = readLean(event);
    if (lean) onLean(lean);
  };
  asked?.then((allowed) => {
    if (allowed && !stopped) window.addEventListener('deviceorientation', listen);
  });
  return () => {
    stopped = true;
    window.removeEventListener('deviceorientation', listen);
  };
}
