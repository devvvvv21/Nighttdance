// Shared state/constants for the "Aaj Din Chadheya" tree-sitting moment.

export type StoryPhase =
  | 'idle'           // waiting for user to hold POV for 22–25s with phone closed
  | 'pausing'        // ~2.5s before notification arrives (previous song paused)
  | 'notified'       // dot shown on phone icon & Sakura app icon
  | 'awaiting_close' // user tapped Play on Aaj Din Chadheya; waiting for phone close
  | 'playing'        // song playing after phone closed; Sakura locked until finished
  | 'done';          // song ended; Sakura unlocked, sunset lake stays visible

// Index of "Aaj Din Chadheya" in MusicPlayer's SONGS array
export const AAJ_DIN_CHADHEYA_INDEX = 4;

// Approximate time (seconds) when the instrumental intro ends and the first
// "Aaj Din Chadheya" vocal line enters. Adjust slightly if needed.
export const AAJ_DIN_CHADHEYA_VOCAL_AT = 24;

// User must hold the tree-sitting POV (close look) without opening the phone
export const POV_HOLD_MIN_MS = 22000;
export const POV_HOLD_MAX_MS = 25000;

// If the user opened the phone before the notification fired, wait this long
// after closing the phone before sending the notification.
export const POST_CLOSE_DELAY_MS = 5000;

// Pause any currently playing Sakura song this long before the notification shows
export const PRE_NOTIFY_PAUSE_MS = 2500;
