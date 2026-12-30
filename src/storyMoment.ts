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

// Moonrise timing in src/song6.mp3 ("Bade Achhe Lagte Hain"), anchored to the
// measured vocal phrase envelopes:
//  - 2:22.8 - 2:24.0: hushed breath -> faint twilight pre-glow kisses the treeline notch
//  - 2:24.0 - 2:25.6: "hum tum" -> regal, unhurried entrance peeking ~12–15% of the moon
//  - 2:25.6 - 2:26.5: "tum" elongates into a -45 dB pause -> slow-mo breath linger (~2 px/s)
//  - 2:26.75 - 2:28.2: "KITNE" (+7 dB vocal swell) -> second smooth velocity + aura bloom (~22–25%)
//  - 2:28.2 - 2:32.5: glides softly through ~40% of the disc
//  - 2:32.5 - 3:27.5: drifts even slower until resting weightlessly in the open sky gap
export const MOON_PRE_GLOW_SEC = 142.8;
export const MOON_RISE_START_SEC = 143.55;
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
const MOON_START_V = 0.362;
const MOON_END_U = 0.264;
const MOON_END_V = 0.282;

// Velocity-synced moonrise curve: define a strictly smooth, non-negative velocity
// profile v(s) matching the song's breathing phrasing, then integrate it once at
// module load into a normalized lookup table. Result: zero snap, zero kink,
// heavy cinematic momentum, and effortless deceleration into rest.
const MOON_CLIMB_DURATION = MOON_SETTLE_SEC - MOON_RISE_START_SEC;
const MOON_LUT_SAMPLES = 340;

const moonVelocityRaw = (s: number): number => {
  if (s <= 0 || s >= MOON_CLIMB_DURATION) return 0;
  // Soft zero-slope onset so movement breathes in rather than launching abruptly
  const onset = 1 - Math.exp(-Math.pow(s / 0.45, 2));
  // Beat 1 ("hum"): gentle, dignified entry peaking around 2:24.55 (~7 px/s on phone)
  const humWave = 0.088 * Math.exp(-Math.pow((s - 0.95) / 0.65, 2));
  // Beat 2 ("KITNE" +7 dB vocal swell): second smooth velocity bloom peaking around 2:27.15
  const kitneWave = 0.064 * Math.exp(-Math.pow((s - 3.55) / 0.92, 2));
  // Long, serene exponential drift taking over smoothly past ~40% with no flat bump
  const glideIn = 1 - Math.exp(-Math.pow(s / 4.2, 2));
  const tailTaper = Math.pow(Math.max(0, 1 - s / MOON_CLIMB_DURATION), 1.45);
  const drift = 0.036 * glideIn * Math.exp(-s / 33.0) * tailTaper;
  return onset * (humWave + kitneWave + drift);
};

const MOON_CLIMB_LUT: number[] = (() => {
  const ds = MOON_CLIMB_DURATION / MOON_LUT_SAMPLES;
  const raw: number[] = [0];
  let prevV = moonVelocityRaw(0);
  for (let i = 1; i <= MOON_LUT_SAMPLES; i++) {
    const curV = moonVelocityRaw(i * ds);
    raw.push(raw[i - 1] + 0.5 * (prevV + curV) * ds);
    prevV = curV;
  }
  const total = raw[raw.length - 1] || 1;
  return raw.map((v) => v / total);
})();

function getMoonClimb(songTime: number): number {
  const s = songTime - MOON_RISE_START_SEC;
  if (s <= 0) return 0;
  if (s >= MOON_CLIMB_DURATION) return 1;
  const pos = (s / MOON_CLIMB_DURATION) * MOON_LUT_SAMPLES;
  const i = Math.min(MOON_LUT_SAMPLES - 1, Math.floor(pos));
  const frac = pos - i;
  return clamp01(MOON_CLIMB_LUT[i] + (MOON_CLIMB_LUT[i + 1] - MOON_CLIMB_LUT[i]) * frac);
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
  moonAura: number;      // 0..~1.12 atmospheric moonlight glow (begins softly before the disc peeks)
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
    // Share of the face that is clearly above the canopy along the reveal curve
    const moonExposure = smootherstep((climb - 0.06) / 0.86);

    // Anticipation aura: soft pale haze wakes behind the treeline notch ~0.8s before "hum",
    // swells delicately on "KITNE" (+7 dB vocal bloom at 2:27.15), then rests at natural lofi glow.
    const preGlow = smootherstep((songTime - MOON_PRE_GLOW_SEC) / 2.2) * 0.24;
    const riseGlow = smootherstep((climb - 0.02) / 0.52) * 0.76;
    const kitneBloom = 0.20 * Math.exp(-Math.pow((songTime - 147.2) / 1.45, 2));
    const moonAura = Math.min(1.12, preGlow + riseGlow + kitneBloom);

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
      moonU,
      moonV,
      starsOpacity,
      nightMix,
      surge: peekHush * 0.14 + kitneBloom * 0.22,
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
    moonExposure: 0,
    moonAura: 0,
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
