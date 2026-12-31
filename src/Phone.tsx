import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { ChevronUp, Smartphone, Sparkles, Coffee, Hand } from 'lucide-react';
import { CAFE_GLASS, CAFE_GOLD, CAFE_QUIET, CAFE_TRAY } from './cafeStyles';
import phoneImg from './phone.webp';
import sideButton from './side-button.webp';
import { cancelPowerOn, playPowerOff, playPowerOn, playSideClick } from './phoneSound';
import MusicPlayer from './MusicPlayer';
import CameraApp from './CameraApp';
import GalleryApp from './GalleryApp';
import WallpapersApp from './WallpapersApp';
import EnhanceApp from './EnhanceApp';
import { ThemedAppIcon, type HomeAppId } from './HomeIcons';
import { cancelEnhance, etaText, useEnhanceJob } from './upscaler/job';
import { useWallpaper } from './wallpapers';
import { getAssetUrl } from './preloadRegistry';
import type { StoryPhase } from './storyMoment';

const BOOT = 9500; // ms from pressing the side button to the lock screen
const SHUTDOWN = 1600; // ms for the screen-off animation
const HOLD_MS = 3000; // hold the side button this long to switch on or off
const TAP_MS = 600; // let go sooner than this and it counts as a tap
// the glass, as fractions of the phone picture
const GLASS = { x: 0.164, y: 0.075, w: 0.673, h: 0.812 };

type PhoneStage = 'off' | 'boot' | 'lock' | 'home' | 'shutdown';
type AppId = HomeAppId;

// phone assets are preloaded, decoded, and verified by preloadRegistry

// the real time, updated the moment the minute changes
function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id = 0;
    const tick = () => {
      window.clearTimeout(id);
      setNow(new Date());
      id = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 20);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

const PHONE_W = 941;
const PHONE_H = 1671;
// phone.webp has 106px (6.34%) of empty transparent space above the top bezel.
// Allowing up to 4% to tuck past the top edge keeps the phone full-width on
// slightly shorter/wider phones (and phones with browser bars visible) while
// still leaving breathing room above the phone bezel.
const MAX_TOP_CROP = 0.04;

// The biggest the phone picture can be and still fit inside what is really
// visible. Measures the actual fixed overlay box (with visualViewport/window
// fallback), because "100vh" and "window.innerHeight" in many phone browsers
// include space hidden behind their top and bottom bars.
function useFit(containerRef: RefObject<HTMLDivElement>) {
  const measure = () => {
    const el = containerRef.current;
    const vw = el?.clientWidth || window.visualViewport?.width || window.innerWidth;
    const vh = el?.clientHeight || window.visualViewport?.height || window.innerHeight;
    const width = Math.min(vw, ((vh / (1 - MAX_TOP_CROP)) * PHONE_W) / PHONE_H);
    const height = (width * PHONE_H) / PHONE_W;
    return { width, height, extendArm: width < vw - 1 };
  };
  const [fit, setFit] = useState(measure);
  useEffect(() => {
    const update = () => setFit(measure());
    update();
    const el = containerRef.current;
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (el && ro) ro.observe(el);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, [containerRef]);
  return fit;
}

const HOME_APPS: Array<{ id: AppId; label: string; ariaLabel: string }> = [
  { id: 'music', label: 'Sakura', ariaLabel: 'Open Sakura music' },
  { id: 'camera', label: 'Camera', ariaLabel: 'Open camera' },
  { id: 'gallery', label: 'Gallery', ariaLabel: 'Open gallery' },
  { id: 'wallpapers', label: 'Wallpaper', ariaLabel: 'Open wallpapers' },
  { id: 'enhance', label: 'Enhance', ariaLabel: 'Open AI image enhancer' },
];

export default function Phone({
  taken, // picked up from the bench
  open,
  onOpen,
  onClose,
  sakuraPauseSignal = 0,
  onSakuraPlayingChange,
  storyPhase = 'idle',
  onStoryAwaitClose,
  onStoryAdvanceNext,
  onStoryEnded,
  onStoryTime,
  inCafe = false,
  phoneOnTable = false,
  onKeepInHand,
  onPlaceOnTable,
  onTrackState,
  cafeEntrySignal,
  volumeScale = 1,
  tableSpot,
}: {
  taken: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  sakuraPauseSignal?: number;
  onSakuraPlayingChange?: (playing: boolean) => void;
  storyPhase?: StoryPhase;
  onStoryAwaitClose?: () => void;
  onStoryAdvanceNext?: () => void;
  onStoryEnded?: () => void;
  onStoryTime?: (seconds: number) => void;
  inCafe?: boolean;
  phoneOnTable?: boolean;
  onKeepInHand?: () => void;
  onPlaceOnTable?: () => void;
  onTrackState?: (state: { index: number; playing: boolean; time: number; duration: number }) => void;
  cafeEntrySignal?: { seq: number; targetIndex: number | null; fallbackIndex: number };
  volumeScale?: number;
  /** where the phone's glass lies on the cafe table: a matrix for a 210x405 box */
  tableSpot?: { matrix: string; view: string } | null;
}) {
  const [stage, setStage] = useState<PhoneStage>('off');
  const [activeApp, setActiveApp] = useState<AppId | null>(null);
  const [sakuraLockedToast, setSakuraLockedToast] = useState(false);
  const sakuraHasNotif = storyPhase === 'notified' || storyPhase === 'awaiting_close';
  const sakuraLocked = storyPhase === 'playing' || storyPhase === 'playing_next';
  const [pull, setPull] = useState(0); // how far the lock screen is dragged up, in px
  const [lockDragging, setLockDragging] = useState(false);
  const from = useRef<number | null>(null);
  const lockSample = useRef<{ y: number; t: number; v: number }>({ y: 0, t: 0, v: 0 });
  const lockHeightRef = useRef(360);
  const onHint = useRef(false); // the finger went down on "Swipe up"
  const [pressed, setPressed] = useState(false); // the side button, pushed in
  const pressTimer = useRef<number | null>(null);
  const holding = useRef(false);
  const held = useRef(false);
  const downAt = useRef(0);

  // bottom home-bar drag state (click or drag to put the phone down)
  const [barDrag, setBarDrag] = useState(0);
  const [barActive, setBarActive] = useState(false);
  const barStart = useRef<{ x: number; y: number } | null>(null);

  const [music, setMusic] = useState(false); // the music app is on screen
  const [camera, setCamera] = useState(false); // and the camera
  const [gallery, setGallery] = useState(false);
  const [wallpapers, setWallpapers] = useState(false);
  const [enhance, setEnhance] = useState(false);
  const [enhanceSrc, setEnhanceSrc] = useState('');
  const [light, setLight] = useState(false); // the app on screen is white
  const [home, setHome] = useState(0); // presses of the back arrow
  const now = useClock();
  const wallpaper = useWallpaper();
  const job = useEnhanceJob();
  const jobRunning = job.status === 'running';
  const jobReady = job.status === 'done' && !job.seen;
  const jobNote = jobRunning
    ? `${job.percent}% · ${etaText(job.etaSec)}`
    : jobReady
      ? 'Photo ready'
      : '';
  const overlayRef = useRef<HTMLDivElement>(null);
  const fit = useFit(overlayRef);
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const dateLabel = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  const powerOn = stage !== 'off' && stage !== 'shutdown';
  const locked = stage === 'lock';
  const anyApp = music || camera || gallery || wallpapers || enhance;
  const homeLight = stage === 'home' && !anyApp && wallpaper.home.light;

  // the screen can sleep while the phone stays on
  const [asleep, setAsleep] = useState(false);
  const [holdHint, setHoldHint] = useState(false);
  const hintTimer = useRef(0);

  const togglePower = () => {
    setHoldHint(false);
    if (stage === 'off') {
      // chime 2.2s into the boot, as "Welcome" glows in
      playPowerOn(2.2);
      setAsleep(false);
      setStage('boot');
      return;
    }
    // switching off only when fully on (lock or home). A dark screen stays
    // dark underneath, so nothing flashes before "Shutting Down".
    if (jobRunning) cancelEnhance();
    cancelPowerOn();
    playPowerOff();
    setPull(0);
    setStage('shutdown');
  };

  // a short press: the screen goes dark, or wakes to the lock screen.
  // It never wakes a phone that is switched off.
  const tapSide = () => {
    if (stage === 'off') {
      setHoldHint(true);
      window.clearTimeout(hintTimer.current);
      hintTimer.current = window.setTimeout(() => setHoldHint(false), 1800);
      return;
    }
    from.current = null;
    setLockDragging(false);
    setPull(0);
    if (asleep) {
      // lock it while still dark, then light up: whatever was open stays underneath
      setStage('lock');
      setVisit((v) => v + 1);
      setAsleep(false);
      return;
    }
    // nothing on the screen moves; it simply goes dark
    setAsleep(true);
  };

  const sideDown = () => {
    if (holding.current || stage === 'boot' || stage === 'shutdown') return;
    setPressed(true);
    playSideClick();
    held.current = false;
    holding.current = true;
    downAt.current = performance.now();
    pressTimer.current = window.setTimeout(() => {
      held.current = true;
      togglePower();
    }, HOLD_MS);
  };
  const sideUp = (cancelled = false) => {
    if (!holding.current) return;
    holding.current = false;
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    setPressed(false);
    const quick = performance.now() - downAt.current < TAP_MS;
    if (!held.current && !cancelled && quick) tapSide();
  };

  useEffect(() => {
    return () => {
      if (pressTimer.current) window.clearTimeout(pressTimer.current);
      window.clearTimeout(hintTimer.current);
    };
  }, []);

  // once it is fully off, forget the screen it had
  useEffect(() => {
    if (stage !== 'off') return;
    setAsleep(false);
    setActiveApp(null);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'boot') return;
    const id = window.setTimeout(() => setStage('lock'), BOOT);
    return () => window.clearTimeout(id);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'shutdown') return;
    const id = window.setTimeout(() => setStage('off'), SHUTDOWN);
    return () => window.clearTimeout(id);
  }, [stage]);

  // `visit` rebuilds the lock screen so it is already in place, with no slide
  const [visit, setVisit] = useState(0);
  // the phone keeps whatever was on its screen while it is put away
  useLayoutEffect(() => {
    if (!open) return;
    from.current = null;
    setLockDragging(false);
    barStart.current = null;
    setBarDrag(0);
    setBarActive(false);
    setPull(0);
  }, [open]);

  // walking into the cafe, the phone is awake on the music
  useLayoutEffect(() => {
    if (!inCafe) return;
    setStage('home');
    setAsleep(false);
    setActiveApp('music');
  }, [inCafe]);

  // the story's notification waits on a locked phone
  useEffect(() => {
    if (storyPhase !== 'notified') return;
    setActiveApp(null);
    setHome((n) => n + 1);
    setStage((s) => (s === 'home' ? 'lock' : s));
    setVisit((v) => v + 1);
  }, [storyPhase]);

  // lying on the table: the very same screen, laid into the picture
  const [landed, setLanded] = useState(false);
  const onTable = inCafe && phoneOnTable && !open;
  useEffect(() => {
    if (!onTable) {
      setLanded(false);
      return;
    }
    const id = window.setTimeout(() => setLanded(true), 500); // once it has slid away
    return () => window.clearTimeout(id);
  }, [onTable]);
  const resting = landed && onTable && !!tableSpot;

  // lifting it off the table: first park it below the screen, then let it rise
  const [lifting, setLifting] = useState(false);
  useLayoutEffect(() => {
    if (resting) setLifting(true);
  }, [resting]);
  useEffect(() => {
    if (resting || !lifting) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setLifting(false));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [resting, lifting]);
  const parked = lifting && !resting;

  // switching views: a still copy fades out where the phone was, in step with
  // the old picture, while the real screen fades in where it is now
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastSpot = useRef<{ view: string; transform: string } | null>(null);
  useLayoutEffect(() => {
    const node = dialogRef.current;
    if (!resting || !tableSpot || !node) {
      lastSpot.current = null;
      return;
    }
    const before = lastSpot.current;
    lastSpot.current = { view: tableSpot.view, transform: node.style.transform };
    if (!before || before.view === tableSpot.view) return;
    const ghost = node.cloneNode(true) as HTMLDivElement;
    ghost.querySelectorAll('audio, video').forEach((el) => el.remove());
    ghost.removeAttribute('role');
    ghost.removeAttribute('aria-label');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.transform = before.transform;
    ghost.style.animation = 'none';
    node.parentElement?.insertBefore(ghost, node);
    const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 500,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: 'forwards',
    });
    fade.onfinish = () => ghost.remove();
    return () => ghost.remove();
  }, [resting, tableSpot]);

  const unlock = () => {
    setLockDragging(false);
    setStage('home');
    setPull(0);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current === null) return;
    const now = performance.now();
    const dt = Math.max(8, now - lockSample.current.t);
    const instantV = (lockSample.current.y - e.clientY) / dt; // positive when swiping up (px/ms)
    lockSample.current = {
      y: e.clientY,
      t: now,
      v: lockSample.current.v * 0.45 + instantV * 0.55,
    };
    setPull(Math.max(0, from.current - e.clientY));
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current === null) return;
    const upwardV = lockSample.current.v;
    const dy = Math.max(0, from.current - e.clientY);
    from.current = null;
    setLockDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const h = e.currentTarget.clientHeight || lockHeightRef.current || 360;
    const flicked = dy > 18 && upwardV > 0.38;
    // a long swipe or crisp flick unlocks, and so does a plain tap on "Swipe up"
    if (dy > h * 0.14 || flicked || (onHint.current && dy < 6)) unlock();
    else setPull(0);
  };

  // Bottom bar-like button: click OR drag (up or down) to put the phone down
  const onBarDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    barStart.current = { x: e.clientX, y: e.clientY };
    setBarActive(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onBarMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!barStart.current) return;
    const dy = e.clientY - barStart.current.y;
    setBarDrag(dy);
  };
  const onBarUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (!barStart.current) return;
    const dx = e.clientX - barStart.current.x;
    const dy = e.clientY - barStart.current.y;
    const moved = Math.hypot(dx, dy);
    barStart.current = null;
    setBarActive(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (moved < 10 || Math.abs(dy) >= 26) {
      setBarDrag(0);
      onClose();
    } else {
      setBarDrag(0);
    }
  };
  const onBarCancel = () => {
    barStart.current = null;
    setBarActive(false);
    setBarDrag(0);
  };

  const phoneTransform = open
    ? `translate(-50%, ${Math.max(0, barDrag)}px)`
    : 'translate(-50%, 100%)';

  const barTone =
    (stage === 'home' && gallery && light) || homeLight
      ? 'bg-neutral-800'
      : stage === 'off' || stage === 'boot' || stage === 'shutdown'
        ? 'bg-white/60'
        : 'bg-[#f2f2f5] shadow-[0_0_2px_rgba(0,0,0,0.5)]';

  // Continuous 0..1 progress from locked (0) to unlocked home screen (1)
  const lockPullY = pull > 0 ? Math.pow(pull, 0.96) * 1.1 : 0;
  const lockReveal =
    stage === 'home' ? 1 : Math.min(1, lockPullY / Math.max(180, lockHeightRef.current * 0.56));
  const homeTransition = lockDragging
    ? 'none'
    : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1), opacity 540ms cubic-bezier(0.22, 1, 0.36, 1), filter 560ms ease-out';

  return (
    <>
      <style>{`
        @keyframes helloWhite {
          0% {
            opacity: 0;
            transform: scale(0.95);
            text-shadow: 0 0 8px rgba(255, 255, 255, 0.35), 0 0 20px rgba(255, 255, 255, 0.12);
          }
          24% {
            opacity: 1;
            transform: scale(0.99);
            text-shadow: 0 0 12px rgba(255, 255, 255, 0.72), 0 0 30px rgba(255, 255, 255, 0.35);
          }
          55% {
            opacity: 1;
            transform: scale(1.015);
            text-shadow: 0 0 18px rgba(255, 255, 255, 0.92), 0 0 44px rgba(255, 255, 255, 0.52), 0 0 78px rgba(255, 255, 255, 0.24);
          }
          78% {
            opacity: 1;
            transform: scale(1.03);
            text-shadow: 0 0 22px rgba(255, 255, 255, 1), 0 0 54px rgba(255, 255, 255, 0.62), 0 0 96px rgba(255, 255, 255, 0.3);
          }
          100% {
            opacity: 0;
            transform: scale(1.05);
            text-shadow: 0 0 26px rgba(255, 255, 255, 0.8), 0 0 64px rgba(255, 255, 255, 0.35);
          }
        }
        @keyframes welcomeAura {
          0% {
            opacity: 0;
            transform: scale(0.55);
          }
          28% {
            opacity: 0.42;
            transform: scale(0.88);
          }
          62% {
            opacity: 0.72;
            transform: scale(1.22);
          }
          82% {
            opacity: 0.85;
            transform: scale(1.42);
          }
          100% {
            opacity: 0;
            transform: scale(1.62);
          }
        }
        @keyframes goodbyeFade {
          0% {
            opacity: 0;
            transform: translateY(6px) scale(0.97);
            filter: blur(2px);
          }
          24%, 64% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0);
          }
          100% {
            opacity: 0;
            transform: translateY(-4px) scale(0.96);
            filter: blur(3px);
          }
        }
        @keyframes goodbyeRing {
          0% {
            opacity: 0;
            transform: scale(0.82);
          }
          30%, 60% {
            opacity: 0.55;
            transform: scale(1);
          }
          100% {
            opacity: 0;
            transform: scale(1.18);
          }
        }
        @keyframes screenOffLine {
          0% { opacity: 0; transform: translate(-50%, -50%) scaleX(1) scaleY(1); }
          25% { opacity: 0.92; transform: translate(-50%, -50%) scaleX(0.9) scaleY(1); }
          70% { opacity: 0.85; transform: translate(-50%, -50%) scaleX(0.14) scaleY(0.85); }
          100% { opacity: 0; transform: translate(-50%, -50%) scaleX(0) scaleY(0.35); }
        }
        @keyframes screenOffCollapse {
          0% { opacity: 0; }
          8% { opacity: 1; }
          100% { opacity: 1; }
        }
        @keyframes restPov { from { opacity: 0 } }
        @keyframes restBack { from { opacity: 0 } }
        @keyframes swipe { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-35%) } }
      `}</style>
      <div
        ref={overlayRef}
        className={`fixed inset-0 overflow-hidden touch-none ${
          resting
            ? 'pointer-events-none visible z-[53] opacity-100 [&_*]:!pointer-events-none'
            : `z-[60] bg-black/55 transition-[background-color,opacity,visibility] duration-500 ${open ? 'visible opacity-100' : 'invisible opacity-0'}`
        }`}
        onClick={onClose}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-label="Phone"
          onClick={(e) => e.stopPropagation()}
          style={{
            width: fit.width,
            height: fit.height,
            ['--p' as string]: `${fit.width / 100}px`,
            ...(resting && tableSpot
              ? {
                  left: 0,
                  top: 0,
                  transformOrigin: '0 0',
                  // glass to the origin, to 210x405, then onto the table
                  transform: `${tableSpot.matrix} scale(${210 / (fit.width * GLASS.w)}, ${405 / (fit.height * GLASS.h)}) translate(${-fit.width * GLASS.x}px, ${-fit.height * GLASS.y}px)`,
                  clipPath: 'inset(7.5% 16.3% 11.3% 16.4% round 7.4% / 4.2%)',
                  filter: 'blur(0.4px) brightness(0.8) contrast(0.93) saturate(0.86)',
                  animation: `${tableSpot.view === 'pov' ? 'restPov' : 'restBack'} 0.5s cubic-bezier(0.4, 0, 0.2, 1)`,
                }
              : {
                  transform: parked ? 'translate(-50%, 100%)' : phoneTransform,
                }),
          }}
          className={`absolute ease-out [container-type:inline-size] ${
            resting ? '' : `bottom-0 left-1/2 ${barActive || parked ? '' : 'transition-transform duration-500'}`
          }`}
        >
          {/* On wider/shorter phones, seamlessly extend the wrist off the left
              edge in the image's own 941x1671 coordinates so there is never a
              floating cut edge or faded thumb. */}
          {fit.extendArm && (
            <svg
              viewBox="0 0 941 1671"
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              aria-hidden="true"
            >
              <polygon points="-562,1681 3,852 3,1681" fill="#f7bda7" />
              <polygon points="-559,1681 3,856 3,910 -522,1681" fill="#feceb5" />
              <line x1="-562" y1="1681" x2="3" y2="852" stroke="#672a1a" strokeWidth="6.5" />
            </svg>
          )}
          <img
            src={getAssetUrl(phoneImg)}
            alt=""
            className="relative h-full w-full select-none"
            draggable={false}
          />

          {/* the screen area */}
          <div className="absolute isolate left-[16.4%] top-[7.5%] h-[81.2%] w-[67.3%] overflow-hidden rounded-[11%/5.1%] text-white">
            {/* Active Home Screen wallpaper — subtly settles forward as lock screen lifts */}
            {(stage === 'lock' || stage === 'home') && (
              <>
                <img
                  src={getAssetUrl(wallpaper.home.src)}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
                  style={{
                    objectPosition: wallpaper.home.position,
                    transform: `scale(${1.065 - lockReveal * 0.065})`,
                    filter: `brightness(${0.86 + lockReveal * 0.14})`,
                    transition: homeTransition,
                    willChange: 'transform, filter',
                  }}
                />
                {wallpaper.home.scrim && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ background: wallpaper.home.scrim }}
                  />
                )}
              </>
            )}

            {/* Uniform home screen app grid — visible underneath during swipe so icons bloom in smoothly */}
            {(stage === 'lock' || stage === 'home') && !anyApp && (
              <div
                className={`absolute inset-x-[6.5%] top-[10.6%] grid grid-cols-4 ${
                  stage === 'home' ? '' : 'pointer-events-none'
                }`}
                style={{ columnGap: 'calc(var(--p, 1cqw) * 3.8)', rowGap: 'calc(var(--p, 1cqw) * 4.2)' }}
              >
                {HOME_APPS.map((app, i) => {
                  const delayMs = lockDragging || stage !== 'home' ? 0 : i * 32;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      tabIndex={stage === 'home' ? 0 : -1}
                      aria-label={app.ariaLabel}
                      onClick={() => {
                        if (app.id === 'music' && sakuraLocked) {
                          setSakuraLockedToast(true);
                          window.setTimeout(() => setSakuraLockedToast(false), 2200);
                          return;
                        }
                        setActiveApp(app.id);
                      }}
                      className={`relative flex flex-col items-center text-center active:scale-95 ${
                        app.id === 'music' && sakuraLocked ? 'opacity-65' : ''
                      }`}
                      style={{
                        opacity:
                          app.id === 'music' && sakuraLocked
                            ? lockReveal * 0.65
                            : lockReveal,
                        transform: `translate3d(0, ${(1 - lockReveal) * 14}px, 0) scale(${0.88 + lockReveal * 0.12})`,
                        transition: lockDragging
                          ? 'none'
                          : `transform 580ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity 460ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
                        willChange: 'transform, opacity',
                      }}
                    >
                      <span className="relative block w-full">
                        <ThemedAppIcon appId={app.id} themeId={wallpaper.id} />
                        {app.id === 'music' && sakuraHasNotif && (
                          <span
                            aria-hidden="true"
                            className="absolute -right-[4%] -top-[4%] rounded-full border border-white bg-[#ff4d8d] shadow-[0_0_8px_rgba(255,77,141,0.9)] animate-pulse"
                            style={{ width: 'calc(var(--p, 1cqw) * 3.1)', height: 'calc(var(--p, 1cqw) * 3.1)' }}
                          />
                        )}
                      </span>
                      <span
                        className={`block w-full truncate font-medium leading-tight ${
                          homeLight
                            ? 'text-neutral-900 [text-shadow:0_0_6px_rgba(255,255,255,0.92),0_1px_2px_rgba(255,255,255,0.9)]'
                            : 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.65)]'
                        }`}
                        style={{
                          fontFamily: "'Inter', 'Jost', sans-serif",
                          marginTop: 'calc(var(--p, 1cqw) * 1.15)',
                          fontSize: 'calc(var(--p, 1cqw) * 2.45)',
                        }}
                      >
                        {app.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {sakuraLockedToast && !anyApp && (
              <div className="pointer-events-none absolute inset-x-[8%] bottom-[13%] z-20 flex justify-center">
                <p
                  className="rounded-full border border-white/50 bg-black/75 text-center font-medium text-white shadow-lg backdrop-blur"
                  style={{
                    fontSize: 'calc(var(--p, 1cqw) * 2.6)',
                    padding: 'calc(var(--p, 1cqw) * 1.2) calc(var(--p, 1cqw) * 3)',
                  }}
                >
                  {storyPhase === 'playing_next'
                    ? 'Bade Achhe Lagte Hain is playing…'
                    : 'Aaj Din Chadheya is playing…'}
                </p>
              </div>
            )}

            <MusicPlayer
              open={open}
              powerOn={powerOn}
              active={activeApp === 'music'}
              home={home}
              onShown={setMusic}
              pauseSignal={sakuraPauseSignal}
              onPlayingChange={onSakuraPlayingChange}
              storyPhase={storyPhase}
              onStoryAwaitClose={onStoryAwaitClose}
              onStoryAdvanceNext={onStoryAdvanceNext}
              onStoryEnded={onStoryEnded}
              onStoryTime={onStoryTime}
              onTrackState={onTrackState}
              cafeEntrySignal={cafeEntrySignal}
              volumeScale={volumeScale}
            />
            <CameraApp
              open={open}
              powerOn={powerOn}
              active={activeApp === 'camera'}
              home={home}
              onShown={setCamera}
            />
            <GalleryApp
              open={open}
              powerOn={powerOn}
              active={activeApp === 'gallery'}
              home={home}
              onShown={setGallery}
              onLight={setLight}
              onEnhance={(src) => {
                setEnhanceSrc(src);
                setActiveApp('enhance');
              }}
            />
            <WallpapersApp
              open={open}
              powerOn={powerOn}
              active={activeApp === 'wallpapers'}
              home={home}
              time={time}
              dateLabel={dateLabel}
              onShown={setWallpapers}
            />
            <EnhanceApp
              open={open}
              powerOn={powerOn}
              active={activeApp === 'enhance'}
              home={home}
              incomingSrc={enhanceSrc}
              onClearIncoming={() => setEnhanceSrc('')}
              onOpenCamera={() => setActiveApp('camera')}
              onShown={setEnhance}
            />

            <div
              key={visit}
              onPointerDown={(e) => {
                const now = performance.now();
                from.current = e.clientY;
                lockSample.current = { y: e.clientY, t: now, v: 0 };
                lockHeightRef.current = e.currentTarget.clientHeight || 360;
                onHint.current = !!(e.target as Element).closest('button');
                setLockDragging(true);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={drag}
              onPointerUp={release}
              onPointerCancel={release}
              className={`absolute inset-0 bg-black pt-[13%] text-center ${
                locked ? 'z-30' : 'pointer-events-none'
              }`}
              style={{
                transform:
                  stage === 'home'
                    ? 'translate3d(0, -108%, 0)'
                    : `translate3d(0, ${-lockPullY}px, 0)`,
                opacity:
                  stage === 'lock'
                    ? Math.max(0.2, 1 - lockReveal * 0.42)
                    : stage === 'home'
                      ? 0
                      : 0,
                transition:
                  !lockDragging && (stage === 'lock' || stage === 'home')
                    ? stage === 'home'
                      ? 'transform 760ms cubic-bezier(0.22, 1, 0.36, 1), opacity 580ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease-out'
                    : 'none',
                willChange: 'transform, opacity',
              }}
            >
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <img
                  src={getAssetUrl(wallpaper.lock.src)}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 h-full w-full select-none object-cover"
                  style={{
                    objectPosition: wallpaper.lock.position,
                    transform: `scale(${1 + lockReveal * 0.045})`,
                    transition: lockDragging
                      ? 'none'
                      : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
                    willChange: 'transform',
                  }}
                />
                {wallpaper.lock.scrim && (
                  <div
                    className="absolute inset-0"
                    style={{ background: wallpaper.lock.scrim }}
                  />
                )}
              </div>
              {/* Feathered bottom veil so the lock screen never cuts like a rigid box while lifting */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-full h-14"
                style={{
                  opacity: lockReveal > 0.01 ? 1 : 0,
                  background:
                    'linear-gradient(to bottom, rgba(0, 0, 0, 0.65) 0%, rgba(0, 0, 0, 0.22) 55%, rgba(0, 0, 0, 0) 100%)',
                  transition: lockDragging ? 'none' : 'opacity 360ms ease-out',
                }}
              />
              {/* Decoupled clock & date typography — dissolves weightlessly instead of sliding like a stamped box */}
              <div
                className="relative z-10 text-white"
                style={{
                  transform: `translate3d(0, ${-lockReveal * 22}px, 0) scale(${1 - lockReveal * 0.08})`,
                  opacity: Math.max(0, 1 - lockReveal * 1.45),
                  filter: lockReveal > 0.02 ? `blur(${(lockReveal * 8).toFixed(1)}px)` : 'none',
                  transition: lockDragging
                    ? 'none'
                    : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease-out, filter 460ms ease-out',
                  willChange: 'transform, opacity, filter',
                }}
              >
                <p
                  className="font-medium tracking-[0.02em] text-white/92 [text-shadow:0_1px_10px_rgba(0,0,0,0.45)]"
                  style={{
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: 'calc(var(--p) * 3.15)',
                    marginBottom: 'calc(var(--p) * 0.9)',
                    letterSpacing: `${0.02 + lockReveal * 0.04}em`,
                  }}
                >
                  {dateLabel}
                </p>
                <p
                  className="font-semibold leading-[0.95] tabular-nums tracking-[-0.045em] text-white/95 [text-shadow:0_4px_24px_rgba(0,0,0,0.38)]"
                  style={{
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: 'calc(var(--p) * 15.8)',
                  }}
                >
                  {time}
                </p>
              </div>
              {stage === 'lock' && (
                <button
                  type="button"
                  onClick={unlock}
                  className="absolute bottom-[7.5%] left-0 right-0 z-10 flex w-full flex-col items-center justify-center text-center text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.55)]"
                  style={{
                    fontSize: 'calc(var(--p) * 3)',
                    opacity: Math.max(0, 1 - lockReveal * 2.2),
                    transform: `translate3d(0, ${-lockReveal * 18}px, 0)`,
                    transition: lockDragging
                      ? 'none'
                      : 'opacity 320ms ease-out, transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <ChevronUp
                    style={{
                      width: 'calc(var(--p) * 7)',
                      height: 'calc(var(--p) * 7)',
                      animation: 'swipe 1.4s ease-in-out infinite',
                    }}
                  />
                  Swipe up
                </button>
              )}
            </div>

            {/* live progress of a background enhancement; tap on the home screen to open it */}
            {jobNote && !enhance && (stage === 'home' || stage === 'lock') && (
              <button
                type="button"
                disabled={stage !== 'home'}
                onClick={() => setActiveApp('enhance')}
                className="absolute left-1/2 top-[5.4%] z-[31] flex -translate-x-1/2 items-center whitespace-nowrap rounded-full border border-[#ff8fb6]/50 bg-black/80 font-medium text-white"
                style={{
                  fontSize: 'calc(var(--p) * 2.2)',
                  padding: 'calc(var(--p) * 0.8) calc(var(--p) * 2.2)',
                  gap: 'calc(var(--p) * 1)',
                }}
              >
                <Sparkles
                  className="text-[#ff8fb6]"
                  style={{ width: 'calc(var(--p) * 2.6)', height: 'calc(var(--p) * 2.6)' }}
                />
                {jobNote}
              </button>
            )}

            {/* Power off / boot / shutdown overlay */}
            <div
              className={`absolute inset-0 z-40 flex items-center justify-center overflow-hidden bg-[#040406] transition-opacity ${
                stage === 'shutdown'
                  ? '!z-[42] duration-150 opacity-100'
                  : stage === 'off' || stage === 'boot'
                    ? 'duration-700 opacity-100'
                    : 'pointer-events-none duration-700 opacity-0'
              }`}
              style={stage === 'shutdown' ? { animation: 'screenOffCollapse 1.6s ease-out both' } : undefined}
            >
              {stage === 'boot' && (
                <>
                  {/* Expanding luminous white aura spreading slowly behind Welcome */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[115%] -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.14) 30%, rgba(255,255,255,0.04) 54%, rgba(255,255,255,0) 74%)',
                      filter: 'blur(18px)',
                      animation: 'welcomeAura 8s ease-out 1.2s both',
                    }}
                  />
                  <p
                    className="relative font-serif font-light tracking-[0.06em] text-white"
                    style={{
                      fontSize: 'calc(var(--p) * 9.2)',
                      animation: 'helloWhite 8s ease-in-out 1.2s both',
                    }}
                  >
                    Welcome
                  </p>
                </>
              )}
              {stage === 'shutdown' && (
                <>
                  {/* Soft cool-white obsidian ambient vignette */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 38%, rgba(0,0,0,0) 70%)',
                    }}
                  />
                  <div className="relative flex flex-col items-center">
                    <span
                      aria-hidden="true"
                      className="mb-3 flex items-center justify-center rounded-full border border-white/35"
                      style={{
                        width: 'calc(var(--p) * 6.8)',
                        height: 'calc(var(--p) * 6.8)',
                        boxShadow: '0 0 18px rgba(255, 255, 255, 0.18)',
                        animation: 'goodbyeRing 1.3s ease-in-out both',
                      }}
                    >
                      <span
                        className="rounded-full bg-white/85"
                        style={{
                          width: 'calc(var(--p) * 1.4)',
                          height: 'calc(var(--p) * 1.4)',
                          boxShadow: '0 0 10px rgba(255, 255, 255, 0.8)',
                        }}
                      />
                    </span>
                    <p
                      className="whitespace-nowrap font-light tracking-[0.14em] text-white/95"
                      style={{
                        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                        fontSize: 'calc(var(--p) * 3.7)',
                        textShadow: '0 0 16px rgba(255, 255, 255, 0.32)',
                        animation: 'goodbyeFade 1.3s ease-in-out both',
                      }}
                    >
                      Shutting Down
                    </p>
                  </div>
                  <span
                    className="pointer-events-none absolute left-1/2 top-1/2 w-[90%] rounded-full bg-gradient-to-r from-transparent via-white to-transparent"
                    style={{
                      height: 'calc(var(--p) * 0.42)',
                      boxShadow: '0 0 14px rgba(255, 255, 255, 0.78)',
                      animation: 'screenOffLine 0.7s ease-in 0.88s both',
                    }}
                  />
                </>
              )}
            </div>
            {/* screen asleep: just dark glass */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 z-[41] bg-[#040406] transition-opacity duration-150 ${
                asleep ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            />
          </div>

          {/* the cafe light falling on the glass */}
          {resting && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute z-30"
              style={{
                left: `${GLASS.x * 100}%`,
                top: `${GLASS.y * 100}%`,
                width: `${GLASS.w * 100}%`,
                height: `${GLASS.h * 100}%`,
                background:
                  'linear-gradient(128deg, rgba(255,214,162,0.2) 0%, rgba(255,198,138,0.08) 38%, transparent 60%, rgba(18,12,8,0.22) 100%)',
                boxShadow: 'inset 0 0 18px rgba(0, 0, 0, 0.5)',
              }}
            />
          )}

          {/* in an app, draw the same back arrow the home screen picture has */}
          {stage === 'home' && anyApp && !asleep && (
            <div className={`pointer-events-none absolute inset-0 ${light ? 'text-neutral-800' : 'text-[#f2f2f5] drop-shadow-[0_0_2px_rgba(0,0,0,0.5)]'}`}>
              <button
                type="button"
                aria-label="Back to home screen"
                onClick={() => {
                  setActiveApp(null);
                  setHome((n) => n + 1);
                }}
                className="pointer-events-auto absolute left-[77%] top-[85.8%] flex aspect-square w-[9%] -translate-x-1/2 -translate-y-1/2 items-center justify-center active:scale-90"
              >
                <svg viewBox="0 0 19 31" className="w-[22.4%]" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16.5 2.5 3.5 15.5l13 13" />
                </svg>
              </button>
            </div>
          )}

          {/* Functional home indicator bar: click or drag (up/down) to put the phone down */}
          <button
            type="button"
            aria-label="Put phone down"
            onPointerDown={onBarDown}
            onPointerMove={onBarMove}
            onPointerUp={onBarUp}
            onPointerCancel={onBarCancel}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClose();
              }
            }}
            className="absolute left-[50.21%] top-[86.54%] z-20 flex h-[5%] w-[36%] -translate-x-1/2 -translate-y-1/2 cursor-pointer touch-none items-center justify-center focus:outline-none"
          >
            <span
              className={`block rounded-full transition-all duration-150 ${barTone} ${barActive ? 'scale-x-110 opacity-100' : ''} ${asleep || stage === 'off' || stage === 'shutdown' ? 'opacity-0' : ''}`}
              style={{
                width: '60%',
                height: 'calc(var(--p) * 0.78)',
                transform: barActive ? `translateY(${Math.max(-6, Math.min(8, barDrag * 0.2))}px) scaleX(1.1)` : undefined,
              }}
            />
          </button>

          {/* front camera, and on the home screen the live time and status icons beside it */}
          <span className="pointer-events-none absolute left-[49.4%] top-[9.9%] aspect-square w-[4.2%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#10131f] ring-1 ring-white/20" />
          <span
            aria-hidden={stage !== 'home' || anyApp}
            className={`pointer-events-none absolute left-[21%] top-[10.4%] -translate-y-1/2 font-medium ${
              homeLight ? 'text-neutral-900' : 'text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]'
            } ${
              stage === 'home' && !anyApp && !asleep ? 'opacity-100 transition-opacity delay-150 duration-200' : 'opacity-0'
            }`}
            style={{ fontSize: 'calc(var(--p) * 3.2)' }}
          >
            {time}
          </span>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-[21.6%] top-[10.38%] flex -translate-y-1/2 items-center ${
              homeLight ? 'text-neutral-900' : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
            } ${
              stage === 'home' && !anyApp && !asleep ? 'opacity-100 transition-opacity delay-150 duration-200' : 'opacity-0'
            }`}
            style={{ gap: 'calc(var(--p) * 1.1)' }}
          >
            {/* cellular signal */}
            <svg viewBox="0 0 18 12" style={{ width: 'calc(var(--p) * 3.4)', height: 'calc(var(--p) * 2.2)' }} fill="currentColor">
              <rect x="0" y="8" width="2.8" height="4" rx="0.8" />
              <rect x="4.8" y="5.5" width="2.8" height="6.5" rx="0.8" />
              <rect x="9.6" y="3" width="2.8" height="9" rx="0.8" />
              <rect x="14.4" y="0.5" width="2.8" height="11.5" rx="0.8" />
            </svg>
            {/* wifi */}
            <svg viewBox="0 0 16 12" style={{ width: 'calc(var(--p) * 3.1)', height: 'calc(var(--p) * 2.3)' }} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M1.5 4.2a9.6 9.6 0 0 1 13 0" />
              <path d="M4.2 7a5.8 5.8 0 0 1 7.6 0" />
              <circle cx="8" cy="10" r="1.1" fill="currentColor" stroke="none" />
            </svg>
            {/* battery */}
            <svg viewBox="0 0 24 12" style={{ width: 'calc(var(--p) * 4.4)', height: 'calc(var(--p) * 2.3)' }} fill="none">
              <rect x="0.8" y="1" width="19.5" height="10" rx="2.4" stroke="currentColor" strokeWidth="1.5" opacity="0.85" />
              <rect x="2.8" y="3" width="15.5" height="6" rx="1.2" fill="currentColor" />
              <path d="M21.8 4.2v3.6a1.4 1.4 0 0 0 0-3.6Z" fill="currentColor" opacity="0.7" />
            </svg>
          </span>

          {/* side button: sinks in when pressed, switches the phone on or off */}
          <span className="pointer-events-none absolute left-[85.76%] top-[28.61%] h-[7.54%] w-[1.275%] overflow-hidden">
            <img
              src={getAssetUrl(sideButton)}
              alt=""
              draggable={false}
              className={`h-full w-full transition-transform duration-100 ${pressed ? '-translate-x-[55%] brightness-75' : ''}`}
            />
          </span>
          {holdHint && (
            <span
              className="pointer-events-none absolute right-[18%] top-[29.5%] z-30 whitespace-nowrap rounded-full bg-black/75 px-3 py-1.5 text-[11px] text-white"
            >
              Hold to power on
            </span>
          )}
          <button
            type="button"
            aria-label={
              stage === 'off'
                ? 'Switch on'
                : stage === 'boot'
                  ? 'Starting up'
                  : stage === 'shutdown'
                    ? 'Switching off'
                    : asleep
                      ? 'Wake screen'
                      : 'Sleep screen'
            }
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              sideDown();
            }}
            onPointerUp={() => sideUp()}
            onPointerCancel={() => sideUp(true)}
            onLostPointerCapture={() => sideUp(true)}
            onClick={(e) => {
              if (e.detail === 0) tapSide(); // keyboard
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="absolute left-[81.6%] top-[28%] z-30 h-[9%] w-[9%] select-none touch-none [-webkit-touch-callout:none]"
          />
        </div>
      </div>
      {inCafe && open && (
        <div
          className={`${CAFE_TRAY} fixed bottom-[max(1.1rem,env(safe-area-inset-bottom))] left-1/2 z-[62] flex -translate-x-1/2 items-center gap-1 whitespace-nowrap`}
          onClick={(e) => e.stopPropagation()}
        >
          {[
            { label: 'Place on table', Icon: Coffee, chosen: phoneOnTable, pick: onPlaceOnTable },
            { label: 'Keep with me', Icon: Hand, chosen: !phoneOnTable, pick: onKeepInHand },
          ].map(({ label, Icon, chosen, pick }) => (
            <button
              key={label}
              type="button"
              aria-pressed={chosen}
              onClick={() => {
                pick?.();
                onClose();
              }}
              className={`${chosen ? CAFE_GOLD : CAFE_QUIET} h-9 px-4 text-xs`}
            >
              <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
      {taken && !open && !(inCafe && phoneOnTable) && (
        <>
          {sakuraLockedToast && (
            <div className="pointer-events-none fixed bottom-[calc(max(1.5rem,env(safe-area-inset-bottom))+3.5rem)] left-4 z-[60] max-w-[16rem]">
              <p className="rounded-2xl border border-white/70 bg-white/55 px-4 py-2.5 text-xs font-medium leading-relaxed text-[#7a3350] shadow-[0_10px_28px_rgba(120,60,90,0.24)] backdrop-blur-md">
                Pleasee, may I live in the moment?
              </p>
            </div>
          )}
          <button
            type="button"
            aria-label="Open phone"
            onClick={() => {
              if (sakuraLocked) {
                setSakuraLockedToast(true);
                window.setTimeout(() => setSakuraLockedToast(false), 2600);
                return;
              }
              onOpen();
            }}
            className={`fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-4 z-[55] h-11 w-11 ${
              inCafe
                ? CAFE_GLASS
                : 'flex items-center justify-center rounded-full border border-white/60 bg-white/30 text-[#8a3f5c] shadow-lg backdrop-blur-xl transition active:scale-90'
            } ${sakuraLocked ? 'opacity-70' : ''}`}
          >
            <Smartphone size={19} strokeWidth={1.6} />
            {sakuraHasNotif && (
              <span
                aria-label="New notification in Sakura"
                className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border border-white bg-[#ff4d8d] shadow-[0_0_10px_rgba(255,77,141,0.95)] animate-pulse"
              />
            )}
            {(jobRunning || jobReady) && (
              <span
                aria-label={jobRunning ? `Photo enhancing ${job.percent}%` : 'Enhanced photo ready'}
                className="absolute -left-2 -top-1 rounded-full bg-[#e8799f] px-1.5 text-[10px] font-semibold leading-4 text-white shadow-sm"
              >
                {jobRunning ? `${job.percent}%` : '✓'}
              </span>
            )}
          </button>
        </>
      )}
    </>
  );
}
