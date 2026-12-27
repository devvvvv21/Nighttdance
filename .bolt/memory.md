# Project memory

## Product intent & audience

- Single-page immersive, scroll-driven "sky journey" web experience (Vite + React): scroll progress acts as a timeline through day → sunset/moon arc → twilight → night → rain → storm, with constellations, fireflies, and ambient audio.
- Audience: general/web showcase; experience meant to feel magical, poetic, cinematic, calming — "scrolling through the passage of time."

## Brand personality & voice

- Ethereal, dreamlike, narrative tone. Story structured as chapters (e.g., "Chapter I · Daybreak") with title + short description text.

## Visual design & UX direction

- One full-viewport canvas scene driven by a single smoothed (lerped) scroll value — no scroll-jacked sections, no abrupt transitions.
- Scenes/keyframes:
  - Day: soft sky-blue gradient; large pale sun/moon partially off the left edge; parallax clouds drifting (multiple depths, shifting with scroll).
  - Sunset: moon/sun arcs along a curved left→right trajectory while sky blends blue → golden → amber → twilight.
  - Twilight → night: deep/midnight blues, twinkling stars, large luminous crater-detailed moon with breathing glow rising along a soft arc, frequent shooting stars, faint glowing constellations fading in with scroll depth.
  - Fireflies: warm, gently blinking glow points drifting across the lower sky from twilight onward, fading out as the storm takes over.
  - Rain → storm: depth-layered raindrops intensifying, ground mist, jagged lightning with bright sky flashes (occasional double flicker) once rain is heavy.
- Clouds: soft, fluffy neutral-white forms — broad base with rounded upper puffs; hue stays neutral, only the underside shadow depth slowly deepens from day → twilight → night (shade change, not color change). Double-scaling distortion of puff clusters fixed.
- Important sequencing rule: the night moon must not appear mid-screen — it waits until the daytime sun/moon has fully exited, then slides in from beyond the left edge and rises along a soft arc to rest in the upper sky.
- Sun and moon are intentionally larger than default so they read as centerpieces.
- Atmosphere via gradients, subtle glows, layered particles rather than flat colors.
- Canvas must use exact viewport sizing (no overscan + `inset-0` conflicts) — a sizing mismatch caused a persistent dark bottom notch and jitter during smooth scrolling; fixed and worth preserving.
- Fully responsive; smooth requestAnimationFrame rendering.
- Audio controls: mute button replaced by a persistent glassy (glassmorphism) volume slider on the right side of the screen, always visible; drag/interaction increases/decreases volume smoothly and doubles as the autoplay-unlock gesture if the browser blocks playback. Soundscape follows the chapter (day wind, night crickets fading into rain, rolling thunder with lightning). All sounds synthesized in-browser (no audio files).
- All written copy centralized in a dedicated content file named `dev21` (user-specified name); edit text there without touching animation code.

## Decisions, constraints & rationale

- Canvas-based renderer chosen for fluid gradient keyframing, radial moon trajectories, and particle systems (rain, stars, fireflies) under one scroll-driven timeline.
- Global smoothing of scroll value prevents jerky movement and sudden appearances; visual artifacts (like the bottom notch) directly degrade that smoothness, so viewport sizing conflicts are treated as high-priority bugs.
- Ambient audio is procedurally generated (Web Audio) rather than asset files — dependency-free and chapter-synced to scroll position.
- Sticks to template defaults (Tailwind, lucide-react, JSX, `@/` alias); no extra UI/icon packages — animation, audio, and the volume control are custom code.
- User prefers a live volume slider over a mute toggle: continuous control, right-side placement, glassy styling.
- Moon handoff logic: daytime sun/moon exits right before night moon enters from left, avoiding two moons on screen.
- Fireflies tied to twilight/night range and suppressed during storm so they don't clash with rain/lightning.
- Cloud shading deliberately shade-only (shadow depth), not hue-shifting — user explicitly requested shade changes over color changes.

## Open questions & assumptions

- Exact story copy per chapter is placeholder — awaiting user-provided wording in `dev21`.
- Assumed single continuous scroll page (no nav/other routes); no other pages requested yet.
- Tuning by feel, may need user feedback after preview: cloud fluffiness match to reference image, shadow-darkening curve, firefly count/drift behavior, rain/lightning intensity curve, star density, constellation placement, audio mix balance, cloud parallax depth, sun/moon sizing, and the glass volume slider's default level/styling.