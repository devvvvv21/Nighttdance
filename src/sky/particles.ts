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
}

export function makeClouds(count: number): Cloud[] {
  const clouds: Cloud[] = [];
  for (let i = 0; i < count; i++) {
    const depth = Math.random();
    clouds.push({
      x: Math.random(),
      y: 0.06 + Math.random() * 0.44,
      scale: 0.6 + depth * 1.3,
      speed: 0.008 + depth * 0.02,
      alpha: 0.14 + depth * 0.3,
      depth,
      // foreground clouds shift more with scroll for a parallax feel
      parallax: 0.08 + depth * 0.3,
    });
  }
  return clouds;
}
