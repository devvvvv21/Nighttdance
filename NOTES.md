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

## Story mode: song 6 moonrise (to improve)

Goal: in `song6.mp3`, "Hum tum kitne paas hain": the moon must visibly arrive exactly on "kitne" (code says about 146.75 s; verify).
Smooth rise from the treeline, a sharper and more real moon, natural glow, soft light on the lake and surroundings. Keep trees hiding it.
Open only the files below. Do not scan the repo; cafe, bench and lookout code are not used here.

Read and change
- `src/storyMoment.ts`: `MOON_*` timing and path, `moonVelocityRaw`, `getMoonClimb`, the `playing_next` branch
- `src/TreeSitView.tsx`: `MOON_RADIUS_FRAC` (24), render loop moon, glow, mask and reflection (520-690)
- `src/moon.webp` (replace with a higher quality texture), `src/tree-pov-moon-mask.webp` (keep aligned with the dusk image)

Read for context only
- `src/tree-pov-dusk.webp`: the sky and trees the moon rises in
- `src/DevSkip.tsx` 145: jumps to 15 s before the moonrise for testing
- `src/MusicPlayer.tsx` 375-420: sends song time to the story

Timing (done): the moon's first edge shows on "hum" (2:24.1), half the disc by the end of "tum" (2:25.0).
Adjust only `HUM_SEC` and `MOON_KEYS` in `src/storyMoment.ts`.
