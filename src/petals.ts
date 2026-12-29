// Shared heart-shaped, multi-shade, textured blossom petals used across the app.

export type PetalTexture = 'silk' | 'veined' | 'tipped' | 'dewy';

export interface PetalStyle {
  base: [number, number, number]; // warm daylight/sunset RGB
  edge: [number, number, number]; // deeper rim / tip RGB
  moonBase: [number, number, number]; // cool moonlit RGB
  moonEdge: [number, number, number]; // moonlit rim RGB
  texture: PetalTexture;
}

// Rich, harmonious shade palette: pearl ivory, blush porcelain, rosewater,
// coral-pink, dusty mauve-rose, petal peach, soft cherry, and deep berry-blush.
export const PETAL_STYLES: PetalStyle[] = [
  {
    base: [255, 240, 244],
    edge: [246, 190, 206],
    moonBase: [232, 228, 248],
    moonEdge: [192, 184, 226],
    texture: 'silk',
  },
  {
    base: [252, 214, 224],
    edge: [233, 146, 174],
    moonBase: [218, 206, 238],
    moonEdge: [172, 158, 210],
    texture: 'veined',
  },
  {
    base: [255, 228, 220],
    edge: [240, 166, 164],
    moonBase: [224, 212, 236],
    moonEdge: [178, 168, 214],
    texture: 'tipped',
  },
  {
    base: [248, 196, 212],
    edge: [218, 126, 158],
    moonBase: [212, 198, 234],
    moonEdge: [162, 148, 204],
    texture: 'dewy',
  },
  {
    base: [253, 232, 240],
    edge: [228, 158, 184],
    moonBase: [228, 220, 246],
    moonEdge: [182, 174, 222],
    texture: 'silk',
  },
  {
    base: [246, 182, 200],
    edge: [204, 112, 144],
    moonBase: [204, 190, 228],
    moonEdge: [152, 138, 196],
    texture: 'veined',
  },
  {
    base: [255, 222, 232],
    edge: [238, 148, 178],
    moonBase: [226, 214, 242],
    moonEdge: [176, 164, 216],
    texture: 'tipped',
  },
  {
    base: [244, 198, 218],
    edge: [210, 132, 168],
    moonBase: [210, 202, 238],
    moonEdge: [160, 154, 210],
    texture: 'dewy',
  },
];

const TEXTURES: PetalTexture[] = ['silk', 'veined', 'tipped', 'dewy'];

export function pickPetalVariant(): { styleIdx: number; texture: PetalTexture; shadeShift: number } {
  const styleIdx = Math.floor(Math.random() * PETAL_STYLES.length);
  const texture = TEXTURES[Math.floor(Math.random() * TEXTURES.length)];
  // Per-petal micro lightness variation (-18..+14) so no two petals look identical
  const shadeShift = Math.round((Math.random() - 0.54) * 30);
  return { styleIdx, texture, shadeShift };
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
  shift = 0,
): [number, number, number] {
  return [
    clamp255(a[0] + (b[0] - a[0]) * t + shift),
    clamp255(a[1] + (b[1] - a[1]) * t + shift * 0.92),
    clamp255(a[2] + (b[2] - a[2]) * t + shift * 0.85),
  ];
}

const rgb = (c: [number, number, number], a = 1) =>
  a >= 0.999 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

// Defines a delicate heart-shaped blossom petal path centered around (0, 0).
// Twin softly rounded upper lobes dip gently into a sweet heart notch at the top,
// curving gracefully downward into a soft rounded tip.
export function traceHeartPetalPath(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, s * 1.08);
  // Left curve sweeping up to the outer left heart lobe
  ctx.bezierCurveTo(-s * 0.56, s * 0.66, -s * 1.06, s * 0.04, -s * 0.88, -s * 0.54);
  // Upper left lobe crest rounding down into the center heart notch
  ctx.bezierCurveTo(-s * 0.72, -s * 1.02, -s * 0.14, -s * 1.02, 0, -s * 0.54);
  // Center heart notch rising into the upper right lobe crest
  ctx.bezierCurveTo(s * 0.14, -s * 1.02, s * 0.72, -s * 1.02, s * 0.88, -s * 0.54);
  // Right curve sweeping gracefully back to the rounded bottom tip
  ctx.bezierCurveTo(s * 1.06, s * 0.04, s * 0.56, s * 0.66, 0, s * 1.08);
  ctx.closePath();
}

export function drawHeartPetal(
  ctx: CanvasRenderingContext2D,
  s: number,
  styleIdx: number,
  texture: PetalTexture,
  nightMix: number,
  shadeShift = 0,
  withRim = true,
) {
  const st = PETAL_STYLES[styleIdx % PETAL_STYLES.length];
  const baseCol = mixRgb(st.base, st.moonBase, nightMix, shadeShift);
  const edgeCol = mixRgb(st.edge, st.moonEdge, nightMix, shadeShift * 0.75);
  const coreCol: [number, number, number] = [
    clamp255(baseCol[0] + 18),
    clamp255(baseCol[1] + 16),
    clamp255(baseCol[2] + 18),
  ];

  traceHeartPetalPath(ctx, s);

  // Fill with per-texture painterly gradient
  if (texture === 'tipped') {
    const grad = ctx.createLinearGradient(0, s * 1.05, 0, -s * 0.95);
    grad.addColorStop(0, rgb(coreCol));
    grad.addColorStop(0.45, rgb(baseCol));
    grad.addColorStop(1, rgb(edgeCol));
    ctx.fillStyle = grad;
  } else if (texture === 'silk') {
    const grad = ctx.createRadialGradient(-s * 0.18, s * 0.25, s * 0.08, 0, -s * 0.1, s * 1.25);
    grad.addColorStop(0, rgb(coreCol));
    grad.addColorStop(0.6, rgb(baseCol));
    grad.addColorStop(1, rgb(edgeCol));
    ctx.fillStyle = grad;
  } else if (texture === 'dewy') {
    const grad = ctx.createLinearGradient(-s * 0.75, -s * 0.65, s * 0.7, s * 0.85);
    grad.addColorStop(0, rgb(edgeCol));
    grad.addColorStop(0.48, rgb(baseCol));
    grad.addColorStop(1, rgb(coreCol));
    ctx.fillStyle = grad;
  } else {
    // veined
    const grad = ctx.createRadialGradient(0, s * 0.55, s * 0.05, 0, -s * 0.1, s * 1.25);
    grad.addColorStop(0, rgb(coreCol));
    grad.addColorStop(0.55, rgb(baseCol));
    grad.addColorStop(1, rgb(edgeCol));
    ctx.fillStyle = grad;
  }
  ctx.fill();

  // Subtle internal surface texture clipped to the heart silhouette
  if (s >= 3.2) {
    ctx.save();
    ctx.clip();

    if (texture === 'veined') {
      ctx.strokeStyle = rgb(edgeCol, 0.36);
      ctx.lineWidth = Math.max(0.4, s * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      // Center rib
      ctx.moveTo(0, s * 0.92);
      ctx.quadraticCurveTo(0, s * 0.1, 0, -s * 0.45);
      // Left delicate fan vein
      ctx.moveTo(0, s * 0.62);
      ctx.quadraticCurveTo(-s * 0.34, s * 0.12, -s * 0.52, -s * 0.48);
      // Right delicate fan vein
      ctx.moveTo(0, s * 0.62);
      ctx.quadraticCurveTo(s * 0.34, s * 0.12, s * 0.52, -s * 0.48);
      ctx.stroke();
    } else if (texture === 'dewy') {
      // Soft luminous pearl sheen on upper-left lobe + tiny dew highlight
      ctx.fillStyle = rgb([255, 252, 255], 0.38 - nightMix * 0.12);
      ctx.beginPath();
      ctx.ellipse(-s * 0.34, -s * 0.28, s * 0.26, s * 0.14, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgb([255, 255, 255], 0.55 - nightMix * 0.15);
      ctx.beginPath();
      ctx.arc(-s * 0.22, -s * 0.44, Math.max(0.45, s * 0.09), 0, Math.PI * 2);
      ctx.fill();
    } else if (texture === 'tipped') {
      // Soft velvet crease dipping from the center heart notch
      const crease = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.45);
      crease.addColorStop(0, rgb(edgeCol, 0.42));
      crease.addColorStop(1, rgb(edgeCol, 0));
      ctx.strokeStyle = crease;
      ctx.lineWidth = Math.max(0.6, s * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.54);
      ctx.lineTo(0, s * 0.42);
      ctx.stroke();
    } else {
      // silk: whisper-soft highlight curve near right lobe
      ctx.fillStyle = rgb([255, 252, 254], 0.28 - nightMix * 0.08);
      ctx.beginPath();
      ctx.ellipse(s * 0.28, -s * 0.15, s * 0.22, s * 0.36, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  if (withRim) {
    traceHeartPetalPath(ctx, s);
    ctx.strokeStyle = rgb(edgeCol, 0.36);
    ctx.lineWidth = Math.max(0.45, s * 0.08);
    ctx.stroke();
  }
}
