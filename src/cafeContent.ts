/**
 * Editable copy and timing for the Ending Letter, Cafe Scene, and Ink Reveal.
 *
 * Edit the text below whenever you want to change what the user reads —
 * no other files need to be touched.
 */

// ── 1. When the letter appears (during Song 6: "Bade Achhe Lagte Hain") ──────
// Measured in src/song6.mp3: quiet pause at 4:49.4–4:49.9 (-34 dB), then a
// +14.1 dB breath-to-hum swell at 4:50.0 (290.0s).
export const LETTER_FADE_IN_SEC = 289.95;
export const LETTER_FADE_DURATION_MS = 2800;

// ── 2. The Beige / Cream Letter Copy ─────────────────────────────────────────
// Note text appears in the center of the paper; the heading sits right below
// it at the bottom, above the button.
export const LETTER_BODY: string[] = [
  'Some evenings pass quietly, and somehow still stay with us long after the moon has climbed.',
  'Thank you for sitting here for a little while, listening, and letting the moment breathe.',
  'Before this ends, stay for one last cup.',
];
export const LETTER_HEADING = 'The End';
export const LETTER_BUTTON_LABEL = 'Wanna drink?';

// ── 3. Cafe Scene Music ──────────────────────────────────────────────────────
// Track indices in MusicPlayer:
//   0 = Dariya
//   1 = Tu Hai Kahan
//   2 = Finding Her
//   3 = Apa Fer Milaange
//   4 = Aaj Din Chadheya
//   5 = Bade Achhe Lagte Hain
//
// Set CAFE_SONG_INDEX to a number (0–5) to always start that specific song
// when entering the cafe. Leave as `null` to keep whatever song is currently
// playing (falling back to CAFE_FALLBACK_SONG_INDEX if playback has stopped).
export const CAFE_SONG_INDEX: number | null = null;
export const CAFE_FALLBACK_SONG_INDEX = 1; // "Tu Hai Kahan"

// ── 4. Finish-Journey Confirmation Dialog ────────────────────────────────────
export const END_DIALOG_TITLE = 'The story ends.';
export const END_DIALOG_BODY = 'Do you want to finish this journey?';
export const END_DIALOG_KEEP_LABEL = 'leave it more';
export const END_DIALOG_CONFIRM_LABEL = 'OK';

// ── 5. Fluid Black Ink Repellent Reveal ──────────────────────────────────────
// Appears as transparent, ink-repellent lettering carved out of the café scene
// as fluid black ink creeps inward from every corner and edge.
export const INK_REVEAL_TEXT = 'THANK YOU';
export const INK_REVEAL_DURATION_MS = 11500;
// Vertical center (0 = top, 1 = bottom) of the resist lettering.
// 0.37 sits over the warmest cream/sunlit band of the café pictures.
export const INK_REVEAL_CENTER_Y = 0.37;
// Subtle warm ivory brightening inside the letter mask once surrounded by ink
// (0 = 100% pure unmodified photo, 0.35 = gentle luminous cream highlight).
export const INK_REVEAL_CREAM_LIFT = 0.28;
