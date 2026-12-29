# Archived Sky Journey

Everything that previously loaded after entering the correct PIN has been safely moved here so it no longer runs, loads, or affects the active app — while staying preserved in the repository for future reuse in this project or another project.

## Contents
- `SkyJourneyEntry.tsx` — Standalone wrapper that mounts the full scroll-driven sky scene (`SkyCanvas`, `SkyOverlay`, `ScrollHint`, `VolumeControl`, and `useAmbientAudio`).
- `dev21.ts` — The 5 Hindi chapters / text content (`SECTIONS`).
- `sky/`
  - `SkyCanvas.tsx` — Full-viewport animated sky canvas (day → golden hour → twilight → night → storm/rain/lightning, parallax clouds, sun/moon arcs, stars, constellations, shooting stars, fireflies, wind leaves).
  - `SkyOverlay.tsx` — Chapter text overlay.
  - `skyPalette.ts` — Color keyframes and atmospheric interpolation curves.
  - `moonPath.ts` — Sun and moon arc trajectories.
  - `particles.ts` — Stars, rain, clouds, fireflies, and leaves generators.
  - `constellations.ts` — Constellation coordinates and edges.
  - `useAmbientAudio.ts` — Procedural Web Audio crickets, rain, and thunder engine.
  - `useScrollProgress.ts` — Smoothed scroll progress hook.

## External dependency
- `sky/useAmbientAudio.ts` imports `duckable` from `../duck` (`src/duck.ts`).

## How to bring it back or reuse it
1. Move `sky/` back to `src/sky/` and `dev21.ts` back to `src/dev21.ts`.
2. Mount `SkyJourneyEntry` (adjusting its imports to `@/sky/...` and `@/dev21`) inside any route or component.
3. No extra packages are required beyond `react` and `lucide-react`.
