// Shared state, timing constants, and vocal-synced transition curve for the
// "Aaj Din Chadheya" tree-sitting moment.

export type StoryPhase =
  | 'idle'           // waiting for user to hold POV for 22–25s with phone closed
  | 'pausing'        // ~2.5s before notification arrives (previous song paused)
  | 'notified'       // dot shown on phone icon & Sakura app icon
  | 'awaiting_close' // user tapped Play on Aaj Din Chadheya; waiting for phone close
  | 'playing'        // song playing after phone closed; phone & Sakura locked until ended
  | 'done';          // song ended; phone unlocked again, sunset lake stays visible

// Index of "Aaj Din Chadheya" in MusicPlayer's SONGS array
export const AAJ_DIN_CHADHEYA_INDEX = 4;

// Exact time (seconds) in src/song5.mp3 when the instrumental intro dips (27.3s)
// and the first "Aaj Din Chadheya" vocal line enters (27.4s).
export const AAJ_DIN_CHADHEYA_VOCAL_AT = 27.4;

// Length of the vocal rise (surge) and the dreamy slow-motion settle afterwards.
export const TRANSITION_RISE_SEC = 2.8;
export const TRANSITION_SETTLE_SEC = 11.5;

// User must hold the tree-sitting POV (close look) without opening the phone
export const POV_HOLD_MIN_MS = 22000;
export const POV_HOLD_MAX_MS = 25000;

// If the user opened the phone before the notification fired, wait this long
// after closing the phone before sending the notification.
export const POST_CLOSE_DELAY_MS = 5000;

// Pause any currently playing Sakura song this long before the notification shows
export const PRE_NOTIFY_PAUSE_MS = 2500;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export interface VocalCurve {
  fogOpacity: number;    // 1 = full fog, 0 = crystal-clear sunset lake
  surge: number;         // 0..1 burst intensity synced to the vocal swell
  speedScale: number;    // petal drift/fall speed: rises suddenly, then slows to heavenly float
  targetPetals: number;  // how many free-floating petals should fill the air
  bloom: number;         // 0..1 subtle golden warmth during the reveal
}

// Single shared curve driving fog removal, golden bloom, petal count, and
// petal speed so every visual breathes together with "Aaj Din Chadheya".
export function getVocalTransitionCurve(songTime: number, alreadyCleared: boolean): VocalCurve {
  if (alreadyCleared) {
    return { fogOpacity: 0, surge: 0, speedScale: 0.78, targetPetals: 52, bloom: 0 };
  }

  const dt = songTime - AAJ_DIN_CHADHEYA_VOCAL_AT;
  if (dt <= 0) {
    return { fogOpacity: 1, surge: 0, speedScale: 0.92, targetPetals: 34, bloom: 0 };
  }

  const total = TRANSITION_RISE_SEC + TRANSITION_SETTLE_SEC;

  // Fog clears along the exact same vocal curve: gentle anticipation,
  // graceful sweep across the rising line, then a long dreamy dissolve.
  let clearProgress: number;
  if (dt < TRANSITION_RISE_SEC) {
    const u = clamp01(dt / TRANSITION_RISE_SEC);
    const smooth = u * u * (3 - 2 * u);
    clearProgress = smooth * 0.56;
  } else if (dt < total) {
    const v = clamp01((dt - TRANSITION_RISE_SEC) / TRANSITION_SETTLE_SEC);
    const easedOut = 1 - Math.pow(1 - v, 2.6);
    clearProgress = 0.56 + easedOut * 0.44;
  } else {
    clearProgress = 1;
  }

  // Bell-shaped vocal swell peaking right on the 29.3s beat climax (+1.9s after 27.4s)
  const risePeak = Math.exp(-Math.pow((dt - 1.9) / 1.8, 2));
  // Golden bloom peaks right on the soaring vocal sustain at 29.8s (+2.4s)
  const bloom = Math.exp(-Math.pow((dt - 2.4) / 3.0, 2));

  // Sudden burst of petals during the swell, then slowly settling into a lush drift
  const burstPetals = Math.round(risePeak * 72);
  const lingerPetals = dt < total ? Math.round(clamp01(dt / 2.2) * 30 * (1 - 0.35 * clamp01((dt - 6) / 6))) : 18;
  const targetPetals = 34 + burstPetals + lingerPetals;

  // Speed curve: rises quickly to peak right on the 29.3s beat (1.97x), then decelerates into
  // a suspended, heavenly slow-motion float (~0.48x) before easing back gently.
  let speedScale: number;
  if (dt < 1.9) {
    const u = clamp01(dt / 1.9);
    speedScale = 0.92 + Math.sin(u * Math.PI * 0.5) * 1.05;
  } else if (dt < 8.5) {
    const v = clamp01((dt - 1.9) / 6.6);
    const slowDown = v * v * (3 - 2 * v);
    speedScale = 1.97 - slowDown * 1.49; // smoothly glides down to ~0.48x
  } else if (dt < total + 6) {
    const w = clamp01((dt - 8.5) / (total + 6 - 8.5));
    speedScale = 0.48 + w * 0.3; // gently resumes calm breeze (~0.78x)
  } else {
    speedScale = 0.78;
  }

  return {
    fogOpacity: 1 - clearProgress,
    surge: risePeak,
    speedScale,
    targetPetals,
    bloom,
  };
}
