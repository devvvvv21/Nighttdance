export interface SkyStops {
  top: string;
  mid: string;
  horizon: string;
  sunGlow: string;
  moonTint: string;
}

interface Key {
  at: number;
  stops: SkyStops;
}

const KEYS: Key[] = [
  {
    at: 0.0,
    stops: {
      top: '#4a90d9',
      mid: '#7ab8e8',
      horizon: '#c3e3f5',
      sunGlow: 'rgba(255, 250, 235, 0.9)',
      moonTint: '#f5efc9',
    },
  },
  {
    at: 0.24,
    stops: {
      top: '#4e83c4',
      mid: '#8fa9d8',
      horizon: '#f5c98e',
      sunGlow: 'rgba(255, 225, 180, 0.85)',
      moonTint: '#f3e7bc',
    },
  },
  {
    at: 0.38,
    stops: {
      top: '#4a5a9e',
      mid: '#9c7bb8',
      horizon: '#f5a45c',
      sunGlow: 'rgba(255, 200, 130, 0.8)',
      moonTint: '#f8d9a8',
    },
  },
  {
    at: 0.52,
    stops: {
      top: '#232a54',
      mid: '#5d4a86',
      horizon: '#c8683c',
      sunGlow: 'rgba(255, 160, 100, 0.6)',
      moonTint: '#fce9c4',
    },
  },
  {
    at: 0.66,
    stops: {
      top: '#0a0f2e',
      mid: '#1c2547',
      horizon: '#4a3a5e',
      sunGlow: 'rgba(150, 130, 200, 0.3)',
      moonTint: '#eef3ff',
    },
  },
  {
    at: 0.8,
    stops: {
      top: '#050a20',
      mid: '#0d1636',
      horizon: '#1e2a52',
      sunGlow: 'rgba(140, 160, 230, 0.22)',
      moonTint: '#f2f6ff',
    },
  },
  {
    at: 1.0,
    stops: {
      top: '#030714',
      mid: '#0a1128',
      horizon: '#141f3d',
      sunGlow: 'rgba(130, 150, 220, 0.2)',
      moonTint: '#eef4ff',
    },
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function mixHex(a: string, b: string, t: number) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(lerp(r1, r2, t));
  const g = Math.round(lerp(g1, g2, t));
  const bl = Math.round(lerp(b1, b2, t));
  return `rgb(${r}, ${g}, ${bl})`;
}

export function skyAt(p: number): SkyStops {
  const x = Math.min(1, Math.max(0, p));
  let i = 0;
  while (i < KEYS.length - 2 && x > KEYS[i + 1].at) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const span = b.at - a.at;
  const t = span > 0 ? easeInOut(Math.min(1, Math.max(0, (x - a.at) / span))) : 1;

  return {
    top: mixHex(a.stops.top, b.stops.top, t),
    mid: mixHex(a.stops.mid, b.stops.mid, t),
    horizon: mixHex(a.stops.horizon, b.stops.horizon, t),
    sunGlow: a.stops.sunGlow,
    moonTint: mixHex(a.stops.moonTint, b.stops.moonTint, t),
  };
}

export function glowAlpha(p: number) {
  // crude but smooth: lerp between neighbour glows happens via rgb strings,
  // so expose numeric intensity separately for the radial glow layer.
  const x = Math.min(1, Math.max(0, p));
  const table: Array<[number, [number, number, number, number]]> = [
    [0.0, [255, 250, 235, 0.9]],
    [0.24, [255, 225, 180, 0.85]],
    [0.38, [255, 200, 130, 0.8]],
    [0.52, [255, 160, 100, 0.6]],
    [0.66, [150, 130, 200, 0.3]],
    [0.8, [140, 160, 230, 0.22]],
    [1.0, [130, 150, 220, 0.2]],
  ];
  let i = 0;
  while (i < table.length - 2 && x > table[i + 1][0]) i++;
  const [pa, ca] = table[i];
  const [pb, cb] = table[i + 1];
  const span = pb - pa;
  const t = span > 0 ? Math.min(1, Math.max(0, (x - pa) / span)) : 1;
  const r = Math.round(lerp(ca[0], cb[0], t));
  const g = Math.round(lerp(ca[1], cb[1], t));
  const b = Math.round(lerp(ca[2], cb[2], t));
  const a = lerp(ca[3], cb[3], easeInOut(t));
  return { r, g, b, a };
}

export function starAlpha(p: number) {
  if (p < 0.4) return 0;
  if (p > 0.72) return 1;
  return easeInOut((p - 0.4) / 0.32);
}

/** Crickets and fireflies: only once it is properly night. */
export function nightLife(p: number) {
  if (p < 0.56) return 0;
  if (p > 0.72) return 1;
  return easeInOut((p - 0.56) / 0.16);
}

export function rainAmount(p: number) {
  if (p < 0.82) return 0;
  if (p > 0.98) return 1;
  return easeInOut((p - 0.82) / 0.16);
}

export function daytimeMoon(p: number) {
  if (p < 0.38) return 1;
  if (p > 0.5) return 0;
  return 1 - easeInOut((p - 0.38) / 0.12);
}

export function nightMoon(p: number) {
  if (p < 0.6) return 0;
  if (p > 0.72) return 1;
  return easeInOut((p - 0.6) / 0.12);
}

export function windAmount(p: number) {
  if (p < 0.55) return 1;
  if (p > 0.78) return 0;
  return 1 - easeInOut((p - 0.55) / 0.23);
}


/**
 * Sun colour as "r, g, b". It warms from gold to a soft orange as it sets,
 * without turning red or white.
 */
export function sunColor(p: number): string {
  const table: Array<[number, [number, number, number]]> = [
    [0.0, [255, 228, 120]],
    [0.14, [255, 210, 85]],
    [0.26, [255, 180, 65]],
    [0.36, [255, 152, 55]],
    [1.0, [255, 152, 55]],
  ];
  const x = clamp01(p);
  let i = 0;
  while (i < table.length - 2 && x > table[i + 1][0]) i++;
  const [pa, ca] = table[i];
  const [pb, cb] = table[i + 1];
  const t = clamp01((x - pa) / (pb - pa));
  return ca.map((v, j) => Math.round(lerp(v, cb[j], t))).join(', ');
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}
