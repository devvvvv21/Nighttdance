# Project memory

## Product intent & audience

- Single-page immersive, scroll-driven "sky journey" web experience (Vite + React): scroll progress acts as a timeline through day → moon arc/sunset → night → rain, now extended with storm, constellations, and ambient audio.
- Audience: general/web showcase; experience meant to feel magical, poetic, cinematic, calming — "scrolling through the passage of time."

## Brand personality & voice

- Ethereal, dreamlike, narrative tone. Story structured as chapters (e.g., "Chapter I · Daybreak") with title + short description text.

## Visual design & UX direction

- One full-viewport canvas scene driven by a single smoothed (lerped) scroll value — no scroll-jacked sections, no abrupt transitions.
- Scenes/keyframes:
  - Day: soft sky-blue gradient; pale yellow moon partially off the left edge; fluffy parallax clouds drifting (also shift with scroll at multiple depths).
  - Sunset: moon arcs along a curved left→right trajectory while sky blends blue → golden → amber → twilight; parallax clouds persist through twilight.
  - Night: deep/midnight blues, twinkling stars, luminous crater-detailed moon with breathing glow, frequent shooting stars (several may streak at once), and faint glowing constellations that fade in with scroll depth.
  - Rain → storm: depth-layered raindrops intensifying, ground mist, then jagged lightning bolts with bright sky flashes (occasional double flicker) once rain is heavy.
- Important sequencing rule: the night moon must not appear mid-screen — it waits until the daytime moon has fully exited, then slides in from beyond the left edge and rises along a soft arc to rest in the upper sky.
- Atmosphere via gradients, subtle glows, layered particles rather than flat colors.
- Fully responsive; smooth requestAnimationFrame rendering.
- Audio: small mute button in bottom corner; soundscape follows the chapter (day wind, night crickets fading into rain, rolling thunder with lightning). All sounds are synthesized in-browser (no audio files); playback starts on first scroll/tap per browser autoplay rules.
- All story text centralized in a plain content file so copy stays editable without touching animation code.

## Decisions, constraints & rationale

- Canvas-based renderer chosen for fluid gradient keyframing, radial moon trajectories, and particle systems under one scroll-driven timeline.
- Global smoothing of scroll value prevents jerky movement and sudden appearances.
- Ambient audio is procedurally generated (Web Audio) rather than asset files — keeps the project dependency-free and chapter-synced to scroll position.
- Sticks to template defaults (Tailwind, lucide-react, JSX, `@/` alias); no extra UI/icon packages — animation and audio are custom code.
- Moon handoff logic: daytime moon exits right before night moon enters from left, avoiding two moons on screen.

## Open questions & assumptions

- Exact story copy per chapter is placeholder — awaiting user-provided wording.
- Assumed single continuous scroll page (no nav/other routes); no other pages requested yet.
- Tuning by feel, may need user feedback after preview: rain/lightning intensity curve, star density, constellation placement, audio mix balance, and cloud parallax depth.