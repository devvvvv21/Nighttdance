# Window fog, POV/Behind switching and cafe camera

Line numbers are from `main` at 9efa0be.
"Behind" is labelled "Back view" in the UI.

## Window fog (cafe window)

- `src/WindowFog.tsx`
  - `WindowFog`: the one live fog state for both views: timing, canvas redraw, finale writing
  - `FogGlass`: shows that fog inside one picture layer of `CafeView`, cut out by the layer's mask
  - `wipeTo`, `lift` (inside `WindowFog`): finger wiping
  - `writingBox` (36), `toGlass` (30), `dropAt` (47)
- `src/fogSurface.ts`
  - `createFogSurface` (93): returns `ready`, `wipe`, `settle`, `paint`
  - `paintHaze` (50), `softNoise` (31), `paintWriting`, `paintDrop`
- `src/handwriting.ts`: `createHandwriting` (85), `traceHandwriting` (160)
- `src/CafeView.tsx`: `CafeView` (174) builds `fogPanes` (244-289) and renders a `<FogGlass>` in each picture layer plus one `<WindowFog>`; `solveHomographyMatrix3d` (123) fits each pane to its picture
- `src/cafeContent.ts`: `WINDOW_*` timing and text constants (46-57)
- `src/App.tsx`: `windowFinale` state (50) and its effect (183-200)
- Asset: `src/window-fog.webp`; masks `src/window-mask-{pov,back}{,-phone}.webp`

## POV / Behind switching

### Cafe
- `src/CafeView.tsx`: `viewName` state (203), toggle button (around 493); the fog dissolves with its picture layer; both layers repaint from the same state during the switch

### Tree
- `src/App.tsx`
  - `treePov` state (41), `handleToggleTreePov` (121, locked once the story starts)
  - `triggerPreNotify` (206) and the effects at 219 and 322 force POV
  - effects at 235 and 260: story timers that depend on the view
- `src/PinGate.tsx`: `PinGate` (399) passes `treePov` / `onToggleTreePov` to `TreeSitView`
- `src/TreeSitView.tsx`: `TreeSitView` (293), `pov` / `onTogglePov` props, toggle button (around 1010), petal reset on view change (767)
- `src/storyMoment.ts`: `POV_HOLD_MIN_MS`, `POV_HOLD_MAX_MS`, `POV_SWITCH_DELAY_MS` (47-55)
- `src/DevSkip.tsx`: `atTree` (51) finds the tree scene by the toggle's aria-label

### Bench (labelled "Eye view" / "Back view")
- `src/BenchView.tsx`: `BenchView` (245), `backView` state (262), toggle button (378), `BenchPetals` (112), `makeBenchPetal` (91)

## Cafe camera

- `src/Joystick.tsx`: bottom-right joystick, writes `{x, y}` into a ref
- `src/useSceneCamera.ts`: `useSceneCamera` moves the cafe scene toward the knob and zooms to the window; used by `CafeView`
- Phone tilt is no longer used

## Not window fog

The tree scene has its own dawn mist: `fogCleared` in `src/App.tsx` (43), the fog layer in
`src/TreeSitView.tsx` (945, animated around 538) and `getStoryAtmosphereCurve` in
`src/storyMoment.ts` (151).

## Flicker bug

Table phone screen flickers while the camera joystick is dragged. Lines are from `fog-joystick` at 9ce2a63.
That commit already holds a fix (2 files below); it is not on `main` yet.

Files to change
- `src/CafeView.tsx`, `CafeView`, 357-362 (`layerClass`): the outgoing view must stop being drawn after the fade
- `src/useSceneCamera.ts`, `tick` in `useSceneCamera`, 98-101 (`willChange`): move the scene as one ready-drawn layer
- Only if it still flickers: `src/mirrorScreen.ts`, `paint` in `mirrorScreen`, 71-113: rewrites each copy's `cssText` on every repaint

Read for context only
- `src/Joystick.tsx` (writes the stick position), `src/Phone.tsx` line 317 (starts the mirroring)
- `src/CafeView.tsx` 300 (`useSceneCamera` call), 463 (`data-table-screen`), 527 (`<Joystick>`)

Likely cause (seen in the code before 9ce2a63, not reproduced on a device)
- After a view switch, the old layer stayed at full opacity under the new one, with its own tilted screen copy.
- Moving the scene then redrew these stacked 3D-transformed screens on every step, including back in POV.

Confirmed by measuring frames during a joystick drag (desktop Chrome, software drawing)
- The costly part is the Behind screen copy: its rounded corners were clipped on the filtered, tilted box, which
  forced a mask pass on every step. 9ce2a63 stopped it running under POV, but Behind itself was still slow.
- The rounding now sits on the two sheets inside that box (`data-table-screen` and the glare). `mirrorScreen.ts` was
  not the cause: its rewrites change nothing during a drag.

## Story mode: song 5 sunrise reveal (to improve)

Goal: make the "Aaj Din Chadheya" moment look better: at 27.4 s the fog lifts and the sun and glow appear.
Open only the files below. Do not scan the repo; cafe, bench and lookout code are not used here.

Read and change
- `src/storyMoment.ts`: `AAJ_DIN_CHADHEYA_VOCAL_AT`, `TRANSITION_*`, `getStoryAtmosphereCurve` (phase 1, after `// Phase 1`)
- `src/TreeSitView.tsx`: `SUN_U/V` (21), golden motes and mist (273-292), render loop (440-883), layers and canvas (900-990)
- Images in `src/` (about 940x1672, replace if needed, keep the same alignment): `tree-pov-fog.webp`, `tree-pov-clear.webp`

Read for context only
- `src/App.tsx` 108-135: story handlers, `fogCleared`, `storyTimeRef`
- `src/MusicPlayer.tsx` 375-420: sends song time to the story
- `src/preloadRegistry.ts`: only if adding or renaming an image

## Story mode: song 6 moonrise, "Hum tum kitne" (to perfect)

Task: the moon must be synced to these three words in `src/song6.mp3`. This is the key moment. No PR.
Change only this scene. Open only the files below; do not scan the repo.

Read and change
- `src/storyMoment.ts`: `HUM_SEC`, `MOON_RISE_START_SEC`, `MOON_PRE_GLOW_SEC`, `MOON_KEYS`, `getMoonClimb`, the `playing_next` branch of `getStoryAtmosphereCurve`
- `src/TreeSitView.tsx`: moon glow, canopy light and reflection helpers (24-95), moon loading and render loop (440-720)
- `src/moon.webp`, `src/tree-pov-moon-mask.webp`: only if the look needs it; keep the mask aligned with the dusk image

Read for context only
- `src/tree-pov-dusk.webp`: the sky and trees the moon rises in
- `src/MusicPlayer.tsx` 375-420: sends song time to the story
- `src/DevSkip.tsx` 145: jumps to 15 s before the moonrise

Cue sheet (song seconds; "visible" = share of the moon's face clear of the trees)
- before 142.0: no moon, no moon glow
- 142.0-143.5: faint glow behind the treeline, moon hidden
- 144.1 "hum": first edge appears
- 144.5 "tum": rising clearly
- 145.0: about 50% visible
- 145.47 "kitne": about 68% visible, glow swells softly
- 146.8: about 90% visible, already slowing
- 146.8-211.55: very slow drift to rest

Rules
- Keep the one timeline driven by song time in `requestAnimationFrame`: no `setTimeout`, CSS timers or second engine.
- Must stay right after buffering or seeking. No jumps, stops or speed snaps.
- Moon size fixed, trees keep hiding it, glow grows with the visible moon without a flash.
- Verify by listening, then show frames at 144.1, 145.0, 145.47 and 146.8.

## Cafe table: envelope and letter (to build)

**File rule (strict):** read only this section and open only the files listed below. Do not search or scan the repo.
If you think any other file is needed, STOP, name it, say why, and wait for the owner's yes before opening it. No PR.

### What to build
1. A sealed envelope lies on the cafe table in both views (POV and Back view). It must look real: same light, angle and soft shadow as the table.
   It must not cover the phone, the note pad, the joystick or the buttons. It stays fixed to the table when the camera moves.
2. Tap it: the flap opens first, then the letter slides out of the envelope and comes forward to the centre of the screen.
3. The letter: real paper look, long text scrolls inside it, clear close button. On close it goes back into the envelope.
4. Text in a handwritten font, comfortable size on a phone (about 20-24 px, easy line spacing). `Oooh Baby` is already installed.
5. The owner writes the text. Put all letters in a new file `src/envelopeContent.ts`, keyed by a letter id (`a`, `b`, `c`), with placeholder text.
6. `CafeView` gets one value, `letterId`: an id shows the envelope with that letter, `null` shows no envelope at all.
   Set it from a single constant in `src/App.tsx` for now.

**Out of scope:** how a letter id gets chosen for a visitor. The owner will handle that later. Do not open or change `src/PinGate.tsx`.

### Files to read and change
- `src/CafeView.tsx`: `VIEWS` (table corner positions), the perspective `build` helper, the note card layers, the table tap buttons
- `src/App.tsx`: only the `<CafeView>` and `<LetterOverlay>` area, to pass `letterId`
- `src/preloadRegistry.ts`: only to preload a new envelope image
- `src/index.css`: `.letter-scroll` and the `[data-table-screen]` rules
- New: `src/envelopeContent.ts`, `src/Envelope.tsx`, and an envelope image if drawing it in code does not look real

### Read for context only
- `src/LetterOverlay.tsx`: existing paper style and scrolling (this is the ending letter; do not change it)
- `src/cafeStyles.ts`: button styles
- `src/InkReveal.tsx` line 13: how `Oooh Baby` is imported
- `src/cafe-pov-phone.webp`, `src/cafe-back-phone.webp`: where the envelope can sit

### Check before finishing
- Both views, phone on the table and picked up, on a phone-sized screen.
- Joystick, note flip and window fog still work; tapping the letter does not draw on the fog.
- Show screenshots: closed envelope, opening, open letter.

## Passwords and private letters (built; on only when `VITE_UNLOCK_URL` is set in Vercel)

This repo is public: never write a real password or letter into code, notes or commits.
- `src/PasswordScreen.tsx`: password 1, before the curtain. `src/PinGate.tsx`: password 2 (4 digits; password 1 has 6).
- `src/unlock.ts`: talks to the server and holds the letter. `null` letter = no envelope.
- `supabase/functions/unlock/index.ts`: the server check (Verify JWT off).
- `supabase/letters_setup.sql`: the four pairs (`a`-`d`), edited only inside Supabase.
- `supabase/unlock_setup.sql`: checking and wrong-try limits, run once.
- Without `VITE_UNLOCK_URL`: old PIN, sample letter, testing skip buttons.

## Cafe table: make the envelope look like it really lies there (to do)

Problem: the envelope on the table looks unreal. Fix ONLY its placement and how it sits, in both POV and Back view.
**File rule (strict):** open only the files listed below. Ask the owner before opening any other. No PR.

Check and fix
- Corners follow the table's perspective and wood grain; size is natural next to the cup, phone and note pad.
- It does not float, hang over an edge or overlap the phone, note pad, joystick or buttons.
- Soft, tight contact shadow in the same direction as other objects on the table.
- Brightness, warmth and sharpness match the photo, so it does not look pasted on.

Read only these line ranges (do not open whole large files)
| File | Lines | What is there | Use |
|---|---|---|---|
| `src/CafeView.tsx` | 54-110 | `VIEWS`: envelope corners (POV 72, Back 97), photo size, other objects' corners | change |
| `src/CafeView.tsx` | 263-302 | how corners are placed on screen | read |
| `src/CafeView.tsx` | 468-478 | envelope layer on the table (add shadow here) | change |
| `src/CafeView.tsx` | 529-538 | tap area (keep on the envelope) | change if needed |
| `src/index.css` | 117-199 | envelope resting look, filter, parts | change |
| `src/Envelope.tsx` | 1-25 | size 320x200 and parts | read |

Pictures to view: `src/cafe-pov-phone.webp` (1080x1920) and `src/cafe-back-phone.webp` (1080x1918). Corners are in
these pixels, order: top-left, top-right, bottom-right, bottom-left. Open `cafe-pov.webp` / `cafe-back.webp` only for the final check.

Do not change the opening animation, the letter, the passwords or any other scene.
Show before and after screenshots of both views, phone on the table and picked up.
