/**
 * Editable copy and timing for the Ending Letter, Cafe Scene, and Ink Reveal.
 *
 * Edit the text below whenever you want to change what the user reads —
 * no other files need to be touched.
 */

// ── 1. When the letter appears (during Song 6: "Bade Achhe Lagte Hain") ──────
// Starts fading in smoothly right at 4:49 (289.0s) of Story Mode Song 6.
export const LETTER_FADE_IN_SEC = 289.0;
export const LETTER_FADE_DURATION_MS = 3800;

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
export const CAFE_SONG_INDEX: number | null = 1; // "Tu Hai Kahan"
export const CAFE_FALLBACK_SONG_INDEX = 1; // "Tu Hai Kahan"

// ── 4. Finish-Journey Confirmation Dialog ────────────────────────────────────
export const END_DIALOG_TITLE = 'The story ends.';
export const END_DIALOG_BODY = 'Do you want to finish this journey?';
export const END_DIALOG_KEEP_LABEL = 'leave it more';
export const END_DIALOG_CONFIRM_LABEL = 'OK';

// ── 5. Steam on the Cafe Window ──────────────────────────────────────────────
export const WINDOW_STEAM_DELAY_MS = 10000; // time in the cafe before the glass begins to mist
export const WINDOW_STEAM_RISE_MS = 16000;  // how slowly it mists over
export const WINDOW_REFOG_MS = 18000;       // how long a finger's writing takes to fade away

// Written on the mist when the journey is ended, just before the ink falls.
// Any short phrase works: it is laid out and written stroke by stroke by itself.
export const WINDOW_TEXT = 'Time Goes On...';
export const WINDOW_WRITE_START_MS = 1700; // the view leans in to the window first
export const WINDOW_WRITE_MS = 4600;       // writing the whole phrase
export const WINDOW_DROP_MS = 2600;        // the drop of water sliding down
// The first ink falls while the drop is still sliding.
export const WINDOW_INK_AT_MS = WINDOW_WRITE_START_MS + WINDOW_WRITE_MS + WINDOW_DROP_MS * 0.85;

// ── 6. Fluid Black Ink Repellent Reveal ──────────────────────────────────────
// Appears as transparent, ink-repellent lettering carved out of the café scene
// as fluid black ink creeps organically inward from every corner and edge.
export const INK_REVEAL_TEXT = 'THANK YOU';
export const INK_REVEAL_DURATION_MS = 18000; // the ink fill; the ink meets a hazy shape at about 11s, the word is clear at about 16.5s
export const INK_HOLD_AFTER_FILL_MS = 0;       // the brown fill starts once the ink has settled
export const INK_BROWN_FILL_DURATION_MS = 2400; // gradient-brown fluid fill inside letters
export const INK_GLOW_FADE_MS = 1500;        // soft brown glow + subtle light rays fade-in
// Vertical center (0 = top, 1 = bottom) — 0.5 keeps text truly centered on every phone.
// The mystery: from this second the ink finds something it cannot enter, a hazy
// shape that slowly sharpens into the word over INK_FOCUS_SEC seconds.
export const INK_FOCUS_START_SEC = 11;
export const INK_FOCUS_SEC = 6.8;
export const INK_REVEAL_CENTER_Y = 0.5;
// Subtle warm ivory brightening inside the letter mask once surrounded by ink
// (0 = 100% pure unmodified photo, 0.35 = gentle luminous cream highlight).
export const INK_REVEAL_CREAM_LIFT = 0.28;
