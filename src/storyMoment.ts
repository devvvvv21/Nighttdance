// Shared state, timing constants, and audio-synced atmospheric curves for the
// "Aaj Din Chadheya" -> "Bade Achhe Lagte Hain" tree-sitting moment.

export type StoryPhase =
  | 'idle'           // waiting for user to hold POV for 7–10s with phone closed
  | 'pausing'        // ~2.5s before notification arrives (previous song paused)
  | 'notified'       // dot shown on phone icon & Sakura app icon
  | 'awaiting_close' // user tapped Play on Aaj Din Chadheya; waiting for phone close
  | 'playing'        // Aaj Din Chadheya playing (fog -> sunset -> post-sunset); locked
  | 'playing_next'   // Bade Achhe Lagte Hain auto-playing (post-sunset -> dusk -> moonrise); locked
  | 'done';          // Both songs ended; phone unlocked again, moonlit lake stays visible

// Track indices in MusicPlayer's SONGS array
export const AAJ_DIN_CHADHEYA_INDEX = 4;
export const BADE_ACHHE_INDEX = 5;

// Exact time (seconds) in src/song5.mp3 when the instrumental intro dips (27.3s)
// and the first "Aaj Din Chadheya" vocal line enters (27.4s).
export const AAJ_DIN_CHADHEYA_VOCAL_AT = 27.4;

// Length of the heavenly vocal reveal surge and dreamy slow-motion settle afterwards.
export const TRANSITION_RISE_SEC = 4.2;
export const TRANSITION_SETTLE_SEC = 14.8;

// Imperceptibly slow golden-hour -> post-sunset dissolve during Aaj Din Chadheya
// (~145 seconds long, ultra-gentle quintic curve so no swap is ever felt).
export const SUNSET_FADE_START_SEC = 165;
export const SUNSET_FADE_END_SEC = 310;

// Imperceptibly slow post-sunset -> deep twilight during Bade Achhe Lagte Hain.
export const DUSK_FADE_START_SEC = 0;
export const DUSK_FADE_END_SEC = 136;

// song6.mp3: "hum" starts at 2:24.1, "tum" ends near 2:25.0, "kitne" starts at 2:25.47.
const HUM_SEC = 144.1;
const KITNE_SEC = 145.47;
export const MOON_RISE_START_SEC = HUM_SEC - 0.6;
export const MOON_PRE_GLOW_SEC = MOON_RISE_START_SEC - 1.5;
export const MOON_SETTLE_SEC = 211.55;

// Condition A: stay continuously in the tree-sitting POV (phone closed) for 7–8s
export const POV_HOLD_MIN_MS = 7000;
export const POV_HOLD_MAX_MS = 8000;

// Condition B: total time spent in the tree-sitting scene (counting both POV & back view)
export const TREE_TOTAL_MIN_MS = 18000;
export const TREE_TOTAL_MAX_MS = 22000;

// If Condition B finishes while in back view, wait this long after switching to POV
export const POV_SWITCH_DELAY_MS = 2000;

// If the user opened the phone before the notification fired, wait this long
// after closing the phone before sending the notification.
export const POST_CLOSE_DELAY_MS = 2500;

// Pause any currently playing Sakura song this long before the notification shows
export const PRE_NOTIFY_PAUSE_MS = 2500;

// Path on src/tree-pov-dusk.webp (940x1672), aligned to the open treeline notch
// marked by the user's orange circle: tucked behind the canopy at start, resting
// cleanly inside the circled gap at the end with the painted petal in front.
const MOON_START_U = 0.258;
const MOON_END_U = 0.264;
const MOON_END_V = 0.282;
// At x=245 the mask covers half the disc when its center reaches y=540.
const MOON_START_V = 2 * (540 / 1672) - MOON_END_V;

// [song second, share of the path climbed]. The first edge clears the trees on "hum",
// half the disc is out as "tum" ends, then it drifts ever more slowly to rest.
const MOON_KEYS: Array<[number, number]> = [
  [MOON_RISE_START_SEC, 0],
  [HUM_SEC, 0.1],
  [145.0, 0.5],
  [KITNE_SEC, 0.63],
  [146.8, 0.79],
  [150, 0.88],
  [170, 0.95],
  [MOON_SETTLE_SEC, 1],
];

// Slopes chosen so the curve through the keys never jumps, overshoots or runs backwards.
const MOON_SLOPES = MOON_KEYS.map(([time, value], i) => {
  if (i === 0 || i === MOON_KEYS.length - 1) return 0;
  const before = (value - MOON_KEYS[i - 1][1]) / (time - MOON_KEYS[i - 1][0]);
  const after = (MOON_KEYS[i + 1][1] - value) / (MOON_KEYS[i + 1][0] - time);
  return (2 * before * after) / (before + after);
});

function getMoonClimb(songTime: number): number {
  if (songTime <= MOON_RISE_START_SEC) return 0;
  const next = MOON_KEYS.findIndex(([time]) => time > songTime);
  if (next < 0) return 1;
  const [t0, v0] = MOON_KEYS[next - 1];
  const [t1, v1] = MOON_KEYS[next];
  const span = t1 - t0;
  const u = (songTime - t0) / span;
  return (
    (2 * u ** 3 - 3 * u ** 2 + 1) * v0 +
    (u ** 3 - 2 * u ** 2 + u) * span * MOON_SLOPES[next - 1] +
    (3 * u ** 2 - 2 * u ** 3) * v1 +
    (u ** 3 - u ** 2) * span * MOON_SLOPES[next]
  );
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Extra-gentle quintic smootherstep for imperceptible cinematic transitions
const smootherstep = (u: number) => {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

export interface VocalCurve {
  fogOpacity: number;    // 1 = full fog, 0 = crystal-clear sunset lake
  fogDrift: number;      // 0..1 gentle lateral/upward drift as mist parts
  fogScale: number;      // subtle scale-out of fog veil during reveal
  sunsetOpacity: number; // 0 = sun visible, 1 = sun just dipped below ridge
  duskOpacity: number;   // 0 = rose afterglow, 1 = deep velvety twilight
  moonExposure: number;  // 0..1 how much of the moon's face has emerged past the trees
  moonAura: number;      // 0..1 atmospheric moonlight glow (begins softly before the disc peeks)
  moonSwell: number;     // 0..1 soft widening of the glow on "kitne", back to 0 afterwards
  moonU: number;         // normalized X position on the 940x1672 scene
  moonV: number;         // normalized Y position on the 940x1672 scene
  starsOpacity: number;  // 0..1 delicate twinkling stars overhead
  nightMix: number;      // 0..1 color blend for petals (0 = warm blush, 1 = moonlit silver-lavender)
  surge: number;         // 0..1 burst intensity synced to the vocal swell
  speedScale: number;    // petal drift/fall speed
  targetPetals: number;  // how many free-floating petals should fill the air
  bloom: number;         // 0..1 subtle golden warmth during the fog reveal
  sunRays: number;       // 0..1 volumetric heavenly crepuscular light shafts
  goldenMotes: number;   // 0..1 shimmering floating gold dust/bokeh orbs
  exposure: number;      // CSS brightness multiplier synced dynamically to lighting
  contrast: number;      // CSS contrast multiplier synced dynamically to lighting
  saturation: number;    // CSS saturate multiplier synced dynamically to lighting
}

// Single shared curve driving every layer (fog, mist parting, god rays, golden motes,
// sunset, dusk, slow forest-occluded moonrise, dynamic exposure/contrast, river shimmer,
// twinkling stars, and color-shifting heart petals) at 60fps.
export function getStoryAtmosphereCurve(
  phase: StoryPhase,
  songTime: number,
  alreadyCleared: boolean,
): VocalCurve {
  if (phase === 'done') {
    return {
      fogOpacity: 0,
      fogDrift: 1,
      fogScale: 1.08,
      sunsetOpacity: 1,
      duskOpacity: 1,
      moonExposure: 1,
      moonAura: 1,
      moonSwell: 0,
      moonU: MOON_END_U,
      moonV: MOON_END_V,
      starsOpacity: 0.92,
      nightMix: 1,
      surge: 0,
      speedScale: 0.58,
      targetPetals: 44,
      bloom: 0,
      sunRays: 0,
      goldenMotes: 0,
      exposure: 0.95,
      contrast: 0.96,
      saturation: 0.92,
    };
  }

  // Phase 2: "Bade Achhe Lagte Hain" (post-sunset -> velvety dusk -> velocity-synced moonrise)
  if (phase === 'playing_next') {
    const duskProgress = smootherstep(
      (songTime - DUSK_FADE_START_SEC) / (DUSK_FADE_END_SEC - DUSK_FADE_START_SEC),
    );

    const climb = getMoonClimb(songTime);
    const moonU = MOON_START_U + (MOON_END_U - MOON_START_U) * climb;
    const moonV = MOON_START_V + (MOON_END_V - MOON_START_V) * climb;
    const moonExposure = climb * climb * (3 - 2 * climb);
    const preGlow = smootherstep((songTime - MOON_PRE_GLOW_SEC) / (HUM_SEC - MOON_PRE_GLOW_SEC));
    const moonAura = 0.36 * preGlow + 0.64 * moonExposure;
    const moonSwell =
      smootherstep((songTime - KITNE_SEC) / 1.2) *
      (1 - smootherstep((songTime - KITNE_SEC - 1.2) / 8));

    const starsOpacity = clamp01(duskProgress * 0.48 + moonExposure * 0.42);
    const nightMix = clamp01(0.28 + duskProgress * 0.38 + moonExposure * 0.34);

    // Natural lofi moonlight adaptation: dusk softens slightly cooler and dimmer,
    // then as the moon reveals itself exposure lifts gently so shadows stay open
    // and readable without any high-contrast crunch.
    const exposure = 1.0 - duskProgress * 0.11 + moonExposure * 0.06;
    const contrast = 1.0 - duskProgress * 0.06 + moonExposure * 0.02;
    const saturation = 1.0 - duskProgress * 0.07 - moonExposure * 0.01;

    // Gentle hushed slow-motion float right as the moon arrives ("Hum tum kitne paas hain...")
    const peekHush = Math.sin(clamp01((songTime - MOON_PRE_GLOW_SEC) / 16.0) * Math.PI);
    const speedScale = 0.72 - duskProgress * 0.08 - peekHush * 0.18 - moonExposure * 0.06;
    const targetPetals = Math.round(46 - moonExposure * 2 + peekHush * 10);

    return {
      fogOpacity: 0,
      fogDrift: 1,
      fogScale: 1.08,
      sunsetOpacity: 1,
      duskOpacity: duskProgress,
      moonExposure,
      moonAura,
      moonSwell,
      moonU,
      moonV,
      starsOpacity,
      nightMix,
      surge: peekHush * 0.14,
      speedScale,
      targetPetals,
      bloom: 0,
      sunRays: 0,
      goldenMotes: 0,
      exposure,
      contrast,
      saturation,
    };
  }

  // Pre-story or fog already cleared without active playback
  if (alreadyCleared && phase !== 'playing') {
    return {
      fogOpacity: 0,
      fogDrift: 1,
      fogScale: 1.08,
      sunsetOpacity: 0,
      duskOpacity: 0,
      moonExposure: 0,
      moonAura: 0,
      moonSwell: 0,
      moonU: MOON_START_U,
      moonV: MOON_START_V,
      starsOpacity: 0,
      nightMix: 0,
      surge: 0,
      speedScale: 0.78,
      targetPetals: 50,
      bloom: 0,
      sunRays: 0,
      goldenMotes: 0,
      exposure: 1,
      contrast: 1.02,
      saturation: 1.03,
    };
  }

  // Phase 1: "Aaj Din Chadheya" (misty dawn-fog -> heavenly golden reveal -> slow post-sunset)
  const dt = songTime - AAJ_DIN_CHADHEYA_VOCAL_AT;
  const fogAlreadyGone = alreadyCleared;
  const sunsetProgress =
    phase === 'playing'
      ? smootherstep((songTime - SUNSET_FADE_START_SEC) / (SUNSET_FADE_END_SEC - SUNSET_FADE_START_SEC))
      : 0;

  if (!fogAlreadyGone && dt <= 0) {
    return {
      fogOpacity: 1,
      fogDrift: 0,
      fogScale: 1,
      sunsetOpacity: 0,
      duskOpacity: 0,
      moonExposure: 0,
      moonAura: 0,
      moonSwell: 0,
      moonU: MOON_START_U,
      moonV: MOON_START_V,
      starsOpacity: 0,
      nightMix: 0,
      surge: 0,
      speedScale: 0.88,
      targetPetals: 34,
      bloom: 0,
      sunRays: 0,
      goldenMotes: 0,
      exposure: 1.02,
      contrast: 0.96,
      saturation: 0.95,
    };
  }

  const total = TRANSITION_RISE_SEC + TRANSITION_SETTLE_SEC;

  // Open the horizon on the first syllable, then let the banks clear more slowly.
  const elapsed = fogAlreadyGone ? total : dt;
  const onset = smootherstep(elapsed / 0.95);
  const rise = smootherstep(elapsed / TRANSITION_RISE_SEC);
  const settle = smootherstep(elapsed / total);
  const clearProgress = 0.42 * rise + 0.58 * settle;
  const fogDrift = 0.66 * rise + 0.34 * settle;
  const fogScale = 1 + fogDrift * 0.08;

  // Every transient starts at zero and rests before App latches fogCleared.
  const risePeak = onset * (1 - smootherstep((elapsed - 1.5) / 5.5));
  const bloom = onset * (1 - smootherstep((elapsed - 1.2) / 8));
  const sunRays = smootherstep(elapsed / 2.4) * (1 - smootherstep((elapsed - 4) / 10));
  const goldenMotes = clamp01(
    smootherstep((elapsed - 0.8) / 3.6) * (1 - smootherstep((elapsed - 7) / (total - 7))),
  );
  const targetPetals = Math.round(34 + rise * 16 + risePeak * 42 + goldenMotes * 10);

  let speedScale: number;
  if (fogAlreadyGone) {
    speedScale = 0.78 - sunsetProgress * 0.06;
  } else if (dt < 2.1) {
    const u = smootherstep(dt / 2.1);
    speedScale = 0.88 + u * 0.92;
  } else if (dt < 10.5) {
    const v = smootherstep((dt - 2.1) / 8.4);
    speedScale = 1.8 - v * 1.32;
  } else if (dt < total) {
    const w = smootherstep((dt - 10.5) / (total - 10.5));
    speedScale = 0.48 + w * 0.3;
  } else {
    speedScale = 0.78 - sunsetProgress * 0.06;
  }

  // Dynamic camera exposure breath: misty soft -> radiant golden clarity -> serene post-sunset
  const exposure = 1.02 - clearProgress * 0.02 + sunRays * 0.025 - sunsetProgress * 0.03;
  const contrast = 0.96 + clearProgress * 0.06 + sunRays * 0.02;
  const saturation = 0.95 + clearProgress * 0.08 + bloom * 0.05;

  return {
    fogOpacity: 1 - clearProgress,
    fogDrift,
    fogScale,
    sunsetOpacity: sunsetProgress,
    duskOpacity: 0,
    moonExposure: 0,
    moonAura: 0,
    moonSwell: 0,
    moonU: MOON_START_U,
    moonV: MOON_START_V,
    starsOpacity: 0,
    nightMix: sunsetProgress * 0.28,
    surge: risePeak,
    speedScale,
    targetPetals,
    bloom,
    sunRays,
    goldenMotes,
    exposure,
    contrast,
    saturation,
  };
}
