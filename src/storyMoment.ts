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

// Moonrise timing in src/song6.mp3 ("Hum tum kitne paas hain... kitne door hain chaand sitaare"):
// Begins very subtly at 2:24 (144s), peeks ~35–45% from behind the upper-left forest
// over ~14 seconds, then glides almost imperceptibly just a little further to settle
// softly nestled above the treeline by ~3:12 (192s).
export const MOON_RISE_START_SEC = 144;
export const MOON_PEEK_SEC = 160;
export const MOON_SETTLE_SEC = 192;

// User must hold the tree-sitting POV (close look) without opening the phone
export const POV_HOLD_MIN_MS = 7000;
export const POV_HOLD_MAX_MS = 10000;

// If the user opened the phone before the notification fired, wait this long
// after closing the phone before sending the notification.
export const POST_CLOSE_DELAY_MS = 2500;

// Pause any currently playing Sakura song this long before the notification shows
export const PRE_NOTIFY_PAUSE_MS = 2500;

// Normalized (0..1) image-space path locked to src/tree-pov-dusk.webp (940x1672).
// Starts hidden behind the dark upper-left forest, creeps out slowly to show itself,
// and settles gracefully without rushing toward center.
const MOON_START_U = 0.082;
const MOON_START_V = 0.348;
const MOON_PEEK_U = 0.168;
const MOON_PEEK_V = 0.296;
const MOON_END_U = 0.214;
const MOON_END_V = 0.268;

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
  moonVisible: number;   // 0..1 fade-in presence of the moon behind the forest
  moonExposure: number;  // 0..1 how much of the moon's face has emerged past the trees
  moonU: number;         // normalized X position on the 940x1672 scene
  moonV: number;         // normalized Y position on the 940x1672 scene
  moonGlow: number;      // 0..1 luminous atmospheric corona around the moon
  riverMoon: number;     // 0..1 silver moonlight reflection shimmer on the lake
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
      moonVisible: 1,
      moonExposure: 1,
      moonU: MOON_END_U,
      moonV: MOON_END_V,
      moonGlow: 0.72,
      riverMoon: 0.88,
      starsOpacity: 0.96,
      nightMix: 1,
      surge: 0,
      speedScale: 0.58,
      targetPetals: 44,
      bloom: 0,
      sunRays: 0,
      goldenMotes: 0,
      exposure: 0.86,
      contrast: 1.08,
      saturation: 0.92,
    };
  }

  // Phase 2: "Bade Achhe Lagte Hain" (post-sunset -> velvety dusk -> slow upper-left moonrise at 2:24)
  if (phase === 'playing_next') {
    const duskProgress = smootherstep(
      (songTime - DUSK_FADE_START_SEC) / (DUSK_FADE_END_SEC - DUSK_FADE_START_SEC),
    );

    // Pre-moon gentle hush starts softly ~3s before 2:24
    const preMoon = smootherstep((songTime - (MOON_RISE_START_SEC - 3)) / 10);

    // Stage 1: Very slow peek from behind the dark upper-left forest (144s -> 160s)
    // Shows ~35–45% of its luminous face softly above the treeline
    const peekU = smootherstep(
      (songTime - MOON_RISE_START_SEC) / (MOON_PEEK_SEC - MOON_RISE_START_SEC),
    );
    // Stage 2: Almost imperceptible gentle crawl just a tiny bit further (160s -> 192s)
    const settleU = smootherstep(
      (songTime - MOON_PEEK_SEC) / (MOON_SETTLE_SEC - MOON_PEEK_SEC),
    );

    // Organic curved path (never linear, feels like a real drifting moon)
    const moonU =
      MOON_START_U +
      (MOON_PEEK_U - MOON_START_U) * peekU +
      (MOON_END_U - MOON_PEEK_U) * settleU;
    const moonV =
      MOON_START_V +
      (MOON_PEEK_V - MOON_START_V) * Math.pow(peekU, 0.92) +
      (MOON_END_V - MOON_PEEK_V) * Math.pow(settleU, 1.08);

    // Opacity fades softly in while still tucked behind trees, never popping onto the sky
    const moonVisible = smootherstep((songTime - (MOON_RISE_START_SEC - 2)) / 8.5);
    // Continuous exposure fraction representing how much of the moon face is revealed
    const moonExposure = clamp01(peekU * 0.62 + settleU * 0.38);

    // Atmospheric corona builds softly right as the limb peeks past the forest edge
    const moonGlow = clamp01(preMoon * 0.14 + moonExposure * 0.58);
    // Water shimmer responds seamlessly to actual moon exposure (never fills awkwardly)
    const riverMoon = clamp01(preMoon * 0.08 + Math.pow(moonExposure, 1.15) * 0.8);

    // Stars awaken gradually through late dusk and sparkle gently once the moon arrives
    const starsOpacity = clamp01(duskProgress * 0.44 + preMoon * 0.14 + moonExposure * 0.4);
    const nightMix = clamp01(0.28 + duskProgress * 0.4 + moonExposure * 0.32);

    // Dynamic environment exposure & contrast adjust smoothly as moon reveals itself
    // Dusk deepens shadows softly; emerging moonlight lifts highlights with higher clarity
    const baseDuskExp = 1.0 - duskProgress * 0.22;
    const exposure = clamp01(baseDuskExp + moonExposure * 0.08);
    const contrast = 1.0 + duskProgress * 0.03 + moonExposure * 0.05;
    const saturation = 1.0 - duskProgress * 0.06 - moonExposure * 0.02;

    // Gentle hushed slow-motion float right as the moon peeks ("Hum tum kitne paas hain...")
    const peekHush = Math.sin(peekU * Math.PI);
    const speedScale = 0.72 - duskProgress * 0.08 - peekHush * 0.18 - moonExposure * 0.06;
    const targetPetals = Math.round(46 - moonExposure * 2 + peekHush * 10);

    return {
      fogOpacity: 0,
      fogDrift: 1,
      fogScale: 1.08,
      sunsetOpacity: 1,
      duskOpacity: duskProgress,
      moonVisible,
      moonExposure,
      moonU,
      moonV,
      moonGlow,
      riverMoon,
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
      moonVisible: 0,
      moonExposure: 0,
      moonU: MOON_START_U,
      moonV: MOON_START_V,
      moonGlow: 0,
      riverMoon: 0,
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
      moonVisible: 0,
      moonExposure: 0,
      moonU: MOON_START_U,
      moonV: MOON_START_V,
      moonGlow: 0,
      riverMoon: 0,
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

  // Fog clears along a silky, multi-stage heavenly curve synced to the vocal phrase
  let clearProgress: number;
  if (fogAlreadyGone || dt >= total) {
    clearProgress = 1;
  } else if (dt < TRANSITION_RISE_SEC) {
    clearProgress = smootherstep(dt / TRANSITION_RISE_SEC) * 0.54;
  } else {
    const v = clamp01((dt - TRANSITION_RISE_SEC) / TRANSITION_SETTLE_SEC);
    clearProgress = 0.54 + (1 - Math.pow(1 - v, 2.8)) * 0.46;
  }

  // Bell-shaped vocal swell peaking softly on the soaring lyric sustain
  const risePeak = fogAlreadyGone ? 0 : Math.exp(-Math.pow((dt - 2.1) / 2.2, 2));
  // Golden heaven-like bloom sweeps open warmly and lingers gracefully
  const bloom = fogAlreadyGone ? 0 : Math.exp(-Math.pow((dt - 2.8) / 4.1, 2));
  // Volumetric crepuscular sunbeams fan outward through the parting mist
  const sunRays = fogAlreadyGone
    ? 0
    : clamp01(smootherstep(dt / 2.4) * (1 - smootherstep((dt - 6.8) / 11.5)));
  // Floating golden dust motes & sunlit bokeh orbs shimmer softly through the air
  const goldenMotes = fogAlreadyGone
    ? 0
    : clamp01(smootherstep(dt / 3.2) * (1 - smootherstep((dt - 9.0) / 14.0)));

  const fogDrift = fogAlreadyGone ? 1 : smootherstep(dt / total);
  const fogScale = 1 + fogDrift * 0.08;

  const burstPetals = Math.round(risePeak * 64);
  const lingerPetals =
    !fogAlreadyGone && dt < total
      ? Math.round(clamp01(dt / 2.8) * 28 * (1 - 0.35 * clamp01((dt - 7) / 8)))
      : 16;
  const targetPetals = 34 + burstPetals + lingerPetals;

  let speedScale: number;
  if (fogAlreadyGone) {
    speedScale = 0.78 - sunsetProgress * 0.06;
  } else if (dt < 2.1) {
    const u = smootherstep(dt / 2.1);
    speedScale = 0.88 + u * 0.92;
  } else if (dt < 10.5) {
    const v = smootherstep((dt - 2.1) / 8.4);
    speedScale = 1.8 - v * 1.32;
  } else if (dt < total + 6) {
    const w = smootherstep((dt - 10.5) / (total + 6 - 10.5));
    speedScale = 0.48 + w * 0.3;
  } else {
    speedScale = 0.78 - sunsetProgress * 0.06;
  }

  // Dynamic camera exposure breath: misty soft -> radiant golden clarity -> serene post-sunset
  const revealBreath = fogAlreadyGone ? 0 : Math.exp(-Math.pow((dt - 3.0) / 4.8, 2));
  const exposure = 1.0 + revealBreath * 0.075 - sunsetProgress * 0.03;
  const contrast = 0.96 + clearProgress * 0.06 + revealBreath * 0.03;
  const saturation = 0.95 + clearProgress * 0.08 + revealBreath * 0.06;

  return {
    fogOpacity: 1 - clearProgress,
    fogDrift,
    fogScale,
    sunsetOpacity: sunsetProgress,
    duskOpacity: 0,
    moonVisible: 0,
    moonExposure: 0,
    moonU: MOON_START_U,
    moonV: MOON_START_V,
    moonGlow: 0,
    riverMoon: 0,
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
