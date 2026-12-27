export interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  depth: number;
}

export function makeStars(count: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random(),
      y: Math.random() * 0.75,
      r: 0.4 + Math.random() * 1.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.3 + Math.random() * 1.2,
      depth: 0.3 + Math.random() * 0.7,
    });
  }
  return stars;
}

export interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  depth: number;
}

export function makeRain(count: number): Drop[] {
  const drops: Drop[] = [];
  for (let i = 0; i < count; i++) {
    const depth = Math.random();
    drops.push({
      x: Math.random(),
      y: Math.random(),
      len: 8 + depth * 26 + Math.random() * 8,
      speed: (0.35 + depth * 0.9) * (0.8 + Math.random() * 0.4),
      depth,
    });
  }
  return drops;
}

export interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
  alpha: number;
  depth: number;
  parallax: number;
  puffs: Array<{ dx: number; dy: number; rx: number; ry: number }>;
}

function puffsFor(seedScale: number): Cloud['puffs'] {
  // a hand-tuned cluster of lobes: broad base, rising crest
  return [
    { dx: 0, dy: 0, rx: 1.6, ry: 0.55 },
    { dx: -1.0, dy: 0.12, rx: 0.85, ry: 0.4 },
    { dx: 0.9, dy: 0.15, rx: 0.95, ry: 0.42 },
    { dx: 0.2, dy: -0.28, rx: 0.8, ry: 0.48 },
    { dx: -0.45, dy: -0.1, rx: 0.6, ry: 0.34 },
    { dx: 0.55, dy: -0.05, rx: 0.65, ry: 0.36 },
  ].map((p) => ({
    dx: p.dx * seedScale,
    dy: p.dy * seedScale,
    rx: p.rx * seedScale,
    ry: p.ry * seedScale,
  }));
}

export function makeClouds(count: number): Cloud[] {
  const clouds: Cloud[] = [];
  for (let i = 0; i < count; i++) {
    const depth = Math.random();
    const scale = 0.6 + depth * 1.3;
    clouds.push({
      x: Math.random(),
      y: 0.06 + Math.random() * 0.44,
      scale,
      speed: 0.008 + depth * 0.02,
      alpha: 0.14 + depth * 0.3,
      depth,
      // foreground clouds shift more with scroll for a parallax feel
      parallax: 0.08 + depth * 0.3,
      puffs: puffsFor(scale * 0.09),
    });
  }
  return clouds;
}

export interface Leaf {
  x: number;
  y: number;
  phase: number;
  speed: number;
  rot: number;
  rotSpeed: number;
  size: number;
  color: string;
  dust: boolean;
  depth: number;
}

const LEAF_COLORS = ['#c98a3d', '#b5722f', '#8a9a4b', '#a58544', '#c9a13d'];

export function makeLeaves(count: number): Leaf[] {
  const arr: Leaf[] = [];
  for (let i = 0; i < count; i++) {
    const dust = Math.random() < 0.45;
    const depth = Math.random();
    arr.push({
      x: Math.random(),
      y: 0.08 + Math.random() * 0.84,
      phase: Math.random() * Math.PI * 2,
      speed: (dust ? 1.6 : 0.9) + depth * 1.4 + Math.random() * 0.6,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 3,
      size: dust ? 0.8 + Math.random() * 1.2 : 2.2 + depth * 3.4,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      dust,
      depth,
    });
  }
  return arr;
}

export interface Firefly {
  x: number;
  y: number;
  phase: number;
  blinkSpeed: number;
  driftX: number;
  driftY: number;
  size: number;
  depth: number;
}

export function makeFireflies(count: number): Firefly[] {
  const flies: Firefly[] = [];
  for (let i = 0; i < count; i++) {
    const depth = Math.random();
    flies.push({
      x: Math.random(),
      y: 0.3 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
      blinkSpeed: 0.6 + Math.random() * 1.4,
      driftX: (Math.random() - 0.5) * 14,
      driftY: (Math.random() - 0.5) * 8,
      size: 1 + depth * 1.8,
      depth,
    });
  }
  return flies;
}
