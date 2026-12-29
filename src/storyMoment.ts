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

// Length of the vocal rise (surge) and the dreamy slow-motion settle afterwards.
export const TRANSITION_RISE_SEC = 2.8;
export const TRANSITION_SETTLE_SEC = 11.5;

// Imperceptibly slow golden-hour -> post-sunset dissolve during Aaj Din Chadheya
// (~133 seconds long, <0.8% opacity change/sec so no picture swap is ever perceived).
export const SUNSET_FADE_START_SEC = 175;
export const SUNSET_FADE_END_SEC = 308;

// Imperceptibly slow post-sunset -> deep twilight (horizon glow) during Bade Achhe Lagte Hain.
export const DUSK_FADE_START_SEC = 0;
export const DUSK_FADE_END_SEC = 128;

// Exact moonrise window in src/song6.mp3 ("Hum tum kitne paas hain... kitne door hain chaand sitaare"):
// 2:24 (144s) -> 2:34 (154s), swelling right across the 2:27 (147s) vocal peak.
export const MOON_RISE_START_SEC = 144;
export const MOON_RISE_END_SEC = 154;

// User must hold the tree-sitting POV (close look) without opening the phone
export const POV_HOLD_MIN_MS = 7000;
export const POV_HOLD_MAX_MS = 10000;

// If the user opened the phone before the notification fired, wait this long
// after closing the phone before sending the notification.
export const POST_CLOSE_DELAY_MS = 2500;

// Pause any currently playing Sakura song this long before the notification shows
export const PRE_NOTIFY_PAUSE_MS = 2500;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (u: number) => {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
};

// Extra-gentle quintic smootherstep for imperceptible sky transitions
const smootherstep = (u: number) => {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

export interface VocalCurve {
  fogOpacity: number;    // 1 = full fog, 0 = crystal-clear sunset lake
  sunsetOpacity: number; // 0 = sun visible, 1 = sun just dipped below ridge
  duskOpacity: number;   // 0 = rose afterglow, 1 = deep blue-hour twilight w/ faint horizon glow
  moonOpacity: number;   // 0 = pre-moon twilight, 1 = full moonlit starry night
  moonGlow: number;      // 0..1 ascending silver-blue halo bloom during moonrise
  moonGlowY: number;     // 0..1 viewport Y fraction of ascending moonlight halo
  starsOpacity: number;  // 0..1 delicate twinkling stars overhead
  nightMix: number;      // 0..1 color blend for petals (0 = warm pink, 1 = cool moonlit silver-pink)
  surge: number;         // 0..1 burst intensity synced to the vocal swell
  speedScale: number;    // petal drift/fall speed
  targetPetals: number;  // how many free-floating petals should fill the air
  bloom: number;         // 0..1 subtle golden warmth during the fog reveal
}

// Single shared curve driving every layer (fog, sunset, dusk, moon, moonlight halo,
// twinkling stars, petal tint, petal count, and petal speed) at 60fps.
export function getStoryAtmosphereCurve(
  phase: StoryPhase,
  songTime: number,
  alreadyCleared: boolean,
): VocalCurve {
  if (phase === 'done') {
    return {
      fogOpacity: 0,
      sunsetOpacity: 1,
      duskOpacity: 1,
      moonOpacity: 1,
      moonGlow: 0.14,
      moonGlowY: 0.34,
      starsOpacity: 0.9,
      nightMix: 1,
      surge: 0,
      speedScale: 0.62,
      targetPetals: 42,
      bloom: 0,
    };
  }

  // Phase 2: "Bade Achhe Lagte Hain" (post-sunset -> deep dusk -> moonrise at 2:24–2:34)
  if (phase === 'playing_next') {
    const duskProgress = smootherstep(
      (songTime - DUSK_FADE_START_SEC) / (DUSK_FADE_END_SEC - DUSK_FADE_START_SEC),
    );
    const moonU = clamp01(
      (songTime - MOON_RISE_START_SEC) / (MOON_RISE_END_SEC - MOON_RISE_START_SEC),
    );
    const moonProgress = smootherstep(moonU);

    // Ascending silvery moonlight halo sweeps gently upward from horizon (0.50) to moon (0.34)
    const riseHalo = Math.sin(moonU * Math.PI);
    const moonGlow = riseHalo * 0.62 + moonProgress * 0.14;
    const moonGlowY = 0.5 - moonProgress * 0.16;

    // Stars gradually awaken through late twilight and shine clearly under moonlight
    const starsOpacity = clamp01(duskProgress * 0.42 + moonProgress * 0.58);
    const nightMix = clamp01(0.28 + duskProgress * 0.4 + moonProgress * 0.32);

    // Gentle hushed slow-motion float right as the moon rises ("Hum tum kitne paas hain...")
    const speedScale = 0.72 - duskProgress * 0.08 - riseHalo * 0.22 - moonProgress * 0.04;
    const targetPetals = Math.round(46 - moonProgress * 4 + riseHalo * 12);

    return {
      fogOpacity: 0,
      sunsetOpacity: 1,
      duskOpacity: duskProgress,
      moonOpacity: moonProgress,
      moonGlow,
      moonGlowY,
      starsOpacity,
      nightMix,
      surge: riseHalo * 0.16,
      speedScale,
      targetPetals,
      bloom: 0,
    };
  }

  // Pre-story or fog already cleared without active playback
  if (alreadyCleared && phase !== 'playing') {
    return {
      fogOpacity: 0,
      sunsetOpacity: 0,
      duskOpacity: 0,
      moonOpacity: 0,
      moonGlow: 0,
      moonGlowY: 0.5,
      starsOpacity: 0,
      nightMix: 0,
      surge: 0,
      speedScale: 0.78,
      targetPetals: 52,
      bloom: 0,
    };
  }

  // Phase 1: "Aaj Din Chadheya" (fog -> golden sunset -> imperceptible post-sunset)
  const dt = songTime - AAJ_DIN_CHADHEYA_VOCAL_AT;
  const fogAlreadyGone = alreadyCleared;
  const sunsetProgress =
    phase === 'playing'
      ? smootherstep((songTime - SUNSET_FADE_START_SEC) / (SUNSET_FADE_END_SEC - SUNSET_FADE_START_SEC))
      : 0;

  if (!fogAlreadyGone && dt <= 0) {
    return {
      fogOpacity: 1,
      sunsetOpacity: 0,
      duskOpacity: 0,
      moonOpacity: 0,
      moonGlow: 0,
      moonGlowY: 0.5,
      starsOpacity: 0,
      nightMix: 0,
      surge: 0,
      speedScale: 0.92,
      targetPetals: 34,
      bloom: 0,
    };
  }

  const total = TRANSITION_RISE_SEC + TRANSITION_SETTLE_SEC;

  // Fog clears along the exact vocal curve
  let clearProgress: number;
  if (fogAlreadyGone || dt >= total) {
    clearProgress = 1;
  } else if (dt < TRANSITION_RISE_SEC) {
    clearProgress = smoothstep(dt / TRANSITION_RISE_SEC) * 0.56;
  } else {
    const v = clamp01((dt - TRANSITION_RISE_SEC) / TRANSITION_SETTLE_SEC);
    clearProgress = 0.56 + (1 - Math.pow(1 - v, 2.6)) * 0.44;
  }

  // Bell-shaped vocal swell peaking right on the 29.3s beat climax (+1.9s after 27.4s)
  const risePeak = fogAlreadyGone ? 0 : Math.exp(-Math.pow((dt - 1.9) / 1.8, 2));
  // Golden bloom peaks right on the soaring vocal sustain at 29.8s (+2.4s)
  const bloom = fogAlreadyGone ? 0 : Math.exp(-Math.pow((dt - 2.4) / 3.0, 2));

  const burstPetals = Math.round(risePeak * 72);
  const lingerPetals =
    !fogAlreadyGone && dt < total
      ? Math.round(clamp01(dt / 2.2) * 30 * (1 - 0.35 * clamp01((dt - 6) / 6)))
      : 18;
  const targetPetals = 34 + burstPetals + lingerPetals;

  let speedScale: number;
  if (fogAlreadyGone) {
    speedScale = 0.78 - sunsetProgress * 0.06;
  } else if (dt < 1.9) {
    const u = clamp01(dt / 1.9);
    speedScale = 0.92 + Math.sin(u * Math.PI * 0.5) * 1.05;
  } else if (dt < 8.5) {
    const v = clamp01((dt - 1.9) / 6.6);
    speedScale = 1.97 - smoothstep(v) * 1.49;
  } else if (dt < total + 6) {
    const w = clamp01((dt - 8.5) / (total + 6 - 8.5));
    speedScale = 0.48 + w * 0.3;
  } else {
    speedScale = 0.78 - sunsetProgress * 0.06;
  }

  return {
    fogOpacity: 1 - clearProgress,
    sunsetOpacity: sunsetProgress,
    duskOpacity: 0,
    moonOpacity: 0,
    moonGlow: 0,
    moonGlowY: 0.5,
    starsOpacity: 0,
    nightMix: sunsetProgress * 0.28,
    surge: risePeak,
    speedScale,
    targetPetals,
    bloom,
  };
}
