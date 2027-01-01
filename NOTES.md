# Window fog, POV/Behind switching and device tilt

Line numbers are from `main` at 9efa0be.
"Behind" is labelled "Back view" in the UI.

## Window fog (cafe window)

- `src/WindowFog.tsx`
  - `WindowFog` (55): fog timing, canvas redraw, finale writing
  - `wipeTo`, `lift` (inside `WindowFog`): finger wiping
  - `writingBox` (36), `toGlass` (30), `dropAt` (47)
- `src/fogSurface.ts`
  - `createFogSurface` (93): returns `ready`, `wipe`, `settle`, `paint`
  - `paintHaze` (50), `softNoise` (31), `paintWriting`, `paintDrop`
- `src/handwriting.ts`: `createHandwriting` (85), `traceHandwriting` (160)
- `src/CafeView.tsx`: `CafeView` (174) builds `fogPanes` (244-289) and renders `<WindowFog>` (440); `solveHomographyMatrix3d` (123) fits each pane to its picture
- `src/cafeContent.ts`: `WINDOW_*` timing and text constants (46-57)
- `src/App.tsx`: `windowFinale` state (50) and its effect (183-200)
- Asset: `src/window-fog.webp`; masks `src/window-mask-{pov,back}{,-phone}.webp`

## POV / Behind switching

### Cafe
- `src/CafeView.tsx`: `viewName` state (203), toggle button (around 493); `activeName={viewName}` switches the fog pane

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

## Device tilt

- `src/tilt.ts`
  - `requestTilt` (4): sensor permission
  - `watchTilt` (21): turns orientation or motion events into `roll` / `pitch`
- `src/useSceneCamera.ts`: `useSceneCamera` (27): cafe scene follows tilt and zooms to the window; used by `CafeView` (292)
- `src/App.tsx`: `handleEnter` (102) and `handleWannaDrink` (163) call `requestTilt`; the effect at 106-120 tilts the journey layer outside the cafe

## Not window fog

The tree scene has its own dawn mist: `fogCleared` in `src/App.tsx` (43), the fog layer in
`src/TreeSitView.tsx` (945, animated around 538) and `getStoryAtmosphereCurve` in
`src/storyMoment.ts` (151).
