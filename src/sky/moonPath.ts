export interface MoonPos {
  x: number; // px across the viewport
  y: number; // px from top
  scale: number;
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

/**
 * Daytime moon path: starts pinned to the extreme left edge (half hidden),
 * rises and arcs elegantly across the sky, then exits beyond the right edge.
 */
export function daytimeMoonPos(p: number, w: number, h: number): MoonPos {
  const span = 0.66;
  const t = Math.min(1.15, Math.max(-0.15, (p - 0.02) / span));

  const xNorm = t;
  const x = xNorm * (w + w * 0.3) - w * 0.15;

  const arcY = h * 0.32 + Math.sin(clamp01(xNorm) * Math.PI) * -h * 0.16;
  const exitLift = Math.max(0, xNorm - 1) * h * 0.6;
  // sink towards the horizon on the way out, like a sunset
  const setting = Math.pow(clamp01((xNorm - 0.45) / 0.55), 2) * h * 0.36;
  const y = arcY + setting + exitLift + (xNorm < 0 ? xNorm * -h * 0.2 : 0);

  const scale = 1 + Math.sin(clamp01(xNorm) * Math.PI) * 0.08;
  return { x, y, scale };
}

/**
 * Night moon: waits until the daytime moon has fully exited, then slides in
 * from beyond the LEFT edge, rising along a gentle arc to rest in the
 * upper-left quadrant. Never pops in from the middle.
 */
export function nightMoonPos(p: number, w: number, h: number): MoonPos {
  const t = clamp01((p - 0.76) / 0.18);
  const e = 1 - Math.pow(1 - t, 3); // ease-out cubic

  const x = w * (-0.12 + e * 0.4); // off-screen left -> ~0.28w
  const arc = Math.sin(e * Math.PI) * h * 0.04;
  const y = h * (0.52 - e * 0.26) - arc;
  return { x, y, scale: 1 + e * 0.05 };
}
