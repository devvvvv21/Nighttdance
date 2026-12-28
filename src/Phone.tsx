import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { Camera, ChevronUp, Image as ImageIcon, Smartphone, Sparkles, Wallpaper } from 'lucide-react';
import phoneImg from './phone.webp';
import sideButton from './side-button.webp';
import sakuraLogo from './sakura-logo.webp';
import { cancelPowerOn, playPowerOff, playPowerOn, playSideClick } from './phoneSound';
import MusicPlayer from './MusicPlayer';
import CameraApp from './CameraApp';
import GalleryApp from './GalleryApp';
import WallpapersApp from './WallpapersApp';
import EnhanceApp from './EnhanceApp';
import { cancelEnhance, etaText, useEnhanceJob } from './upscaler/job';
import { useWallpaper } from './wallpapers';

const BOOT = 9500; // ms from pressing the side button to the lock screen
const SHUTDOWN = 1600; // ms for the screen-off animation

type PhoneStage = 'off' | 'boot' | 'lock' | 'home' | 'shutdown';
type AppId = 'music' | 'camera' | 'gallery' | 'wallpapers' | 'enhance';

// fetch and unpack the pictures before anyone asks for the phone
const preload = new Image();
preload.src = phoneImg;
preload.decode().catch(() => undefined);
new Image().src = sideButton;
new Image().src = sakuraLogo;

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
}: {
  taken: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  sakuraPauseSignal?: number;
  onSakuraPlayingChange?: (playing: boolean) => void;
}) {
  const [stage, setStage] = useState<PhoneStage>('off');
  const [activeApp, setActiveApp] = useState<AppId | null>(null);
  const [pull, setPull] = useState(0); // how far the lock screen is dragged up, in px
  const from = useRef<number | null>(null);
  const onHint = useRef(false); // the finger went down on "Swipe up"
  const [pressed, setPressed] = useState(false); // the side button, pushed in
  const pressTimer = useRef<number | null>(null);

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
  const anyApp = music || camera || gallery || wallpapers || enhance;
  const homeLight = stage === 'home' && !anyApp && wallpaper.home.light;

  const pressSide = () => {
    if (stage === 'shutdown') return;
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    setPressed(true);
    playSideClick();

    if (stage === 'off') {
      // chime 2.2s into the boot (after the 0.22s press), as "Welcome" glows in
      playPowerOn(0.22 + 2.2);
      pressTimer.current = window.setTimeout(() => {
        setPressed(false);
        setStage('boot');
      }, 220);
      return;
    }

    // switching off from boot, lock, or home
    if (jobRunning) cancelEnhance();
    cancelPowerOn();
    playPowerOff();
    pressTimer.current = window.setTimeout(() => {
      setPressed(false);
      setActiveApp(null);
      setPull(0);
      setStage('shutdown');
    }, 220);
  };

  useEffect(() => {
    return () => {
      if (pressTimer.current) window.clearTimeout(pressTimer.current);
    };
  }, []);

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

  // every time the phone is brought out again it starts locked; `visit`
  // rebuilds the lock screen so it is already in place, with no slide
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => {
    if (!open) return;
    from.current = null;
    barStart.current = null;
    setBarDrag(0);
    setBarActive(false);
    setPull(0);
    setActiveApp(null);
    setStage((s) => (s === 'home' ? 'lock' : s));
    setVisit((v) => v + 1);
  }, [open]);

  // clear activeApp after putting phone away
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => setActiveApp(null), 500);
    return () => window.clearTimeout(id);
  }, [open]);

  const unlock = () => {
    setStage('home');
    setPull(0);
  };
  const drag = (e: PointerEvent) => {
    if (from.current !== null) setPull(Math.max(0, from.current - e.clientY));
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current === null) return;
    from.current = null;
    // a long swipe unlocks, and so does a plain tap on "Swipe up"
    if (pull > e.currentTarget.clientHeight * 0.15 || (onHint.current && pull < 6)) unlock();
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

  return (
    <>
      <style>{`
        @keyframes hello { 0% { opacity: 0; transform: scale(.94) } 30%, 78% { opacity: 1; transform: none } 100% { opacity: 0 } }
        @keyframes goodbye { 0% { opacity: 0; transform: scale(.98) } 25%, 65% { opacity: 1; transform: none } 100% { opacity: 0; transform: scale(.92) } }
        @keyframes screenOffLine {
          0% { opacity: 0; transform: scaleX(1) scaleY(1); }
          25% { opacity: 0.9; transform: scaleX(0.92) scaleY(1); }
          70% { opacity: 0.85; transform: scaleX(0.18) scaleY(0.8); }
          100% { opacity: 0; transform: scaleX(0) scaleY(0.4); }
        }
        @keyframes screenOffCollapse {
          0% { opacity: 0; }
          22% { opacity: 1; }
          100% { opacity: 1; }
        }
        @keyframes swipe { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-35%) } }
      `}</style>
      <div
        ref={overlayRef}
        className={`fixed inset-0 z-[60] overflow-hidden touch-none bg-black/55 transition-all duration-500 ${
          open ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-label="Phone"
          onClick={(e) => e.stopPropagation()}
          style={{
            width: fit.width,
            height: fit.height,
            transform: phoneTransform,
            ['--p' as string]: `${fit.width / 100}px`,
          }}
          className={`absolute bottom-0 left-1/2 ease-out [container-type:inline-size] ${
            barActive ? '' : 'transition-transform duration-500'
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
            src={phoneImg}
            alt=""
            className="relative h-full w-full select-none"
            draggable={false}
          />

          {/* the screen area */}
          <div className="absolute left-[16.4%] top-[7.5%] h-[81.2%] w-[67.3%] overflow-hidden rounded-[11%/5.1%] text-white">
            {/* Active Home Screen wallpaper — sits underneath apps and the lock screen so swiping up reveals it */}
            {(stage === 'lock' || stage === 'home') && (
              <>
                <img
                  src={wallpaper.home.src}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
                  style={{ objectPosition: wallpaper.home.position }}
                />
                {wallpaper.home.scrim && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ background: wallpaper.home.scrim }}
                  />
                )}
              </>
            )}

            {/* Uniform home screen app grid — identical icon size, shape, gap, font, and alignment */}
            {stage === 'home' && !anyApp && (
              <div
                className="absolute inset-x-[6.5%] top-[10.6%] grid grid-cols-4"
                style={{ columnGap: 'calc(var(--p, 1cqw) * 3.8)', rowGap: 'calc(var(--p, 1cqw) * 4.2)' }}
              >
                {HOME_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    aria-label={app.ariaLabel}
                    onClick={() => setActiveApp(app.id)}
                    className="flex flex-col items-center text-center transition-transform duration-150 active:scale-95"
                  >
                    <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[26%] bg-black shadow-lg">
                      {app.id === 'music' ? (
                        <img
                          src={sakuraLogo}
                          alt=""
                          draggable={false}
                          className="h-full w-full select-none object-cover"
                        />
                      ) : app.id === 'camera' ? (
                        <Camera className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                      ) : app.id === 'gallery' ? (
                        <ImageIcon className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                      ) : app.id === 'wallpapers' ? (
                        <Wallpaper className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                      ) : (
                        <Sparkles className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                      )}
                    </span>
                    <span
                      className={`block w-full truncate font-medium leading-tight ${
                        homeLight
                          ? 'text-neutral-900 [text-shadow:0_0_6px_rgba(255,255,255,0.92),0_1px_2px_rgba(255,255,255,0.9)]'
                          : 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]'
                      }`}
                      style={{
                        fontFamily: "'Jost', sans-serif",
                        marginTop: 'calc(var(--p, 1cqw) * 1.1)',
                        fontSize: 'calc(var(--p, 1cqw) * 2.55)',
                      }}
                    >
                      {app.label}
                    </span>
                  </button>
                ))}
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
                from.current = e.clientY;
                onHint.current = !!(e.target as Element).closest('button');
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={drag}
              onPointerUp={release}
              onPointerCancel={release}
              className={`absolute inset-0 overflow-hidden bg-black pt-[13%] text-center ${
                from.current === null && (stage === 'lock' || stage === 'home')
                  ? 'transition-transform duration-700 ease-out'
                  : ''
              } ${stage === 'lock' ? '' : 'pointer-events-none'}`}
              style={{
                transform: stage === 'home' ? 'translateY(-102%)' : `translateY(${-pull}px)`,
                opacity: stage === 'lock' || stage === 'home' ? 1 : 0,
              }}
            >
              <img
                src={wallpaper.lock.src}
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
                style={{ objectPosition: wallpaper.lock.position }}
              />
              {wallpaper.lock.scrim && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: wallpaper.lock.scrim }}
                />
              )}
              <div className="relative z-10 text-white">
                <p
                  className="font-serif font-light leading-none [text-shadow:0_2px_18px_rgba(0,0,0,0.42)]"
                  style={{ fontSize: 'calc(var(--p) * 16)' }}
                >
                  {time}
                </p>
                <p
                  className="[text-shadow:0_1px_8px_rgba(0,0,0,0.48)]"
                  style={{ marginTop: 'calc(var(--p) * 1.8)', fontSize: 'calc(var(--p) * 3.4)' }}
                >
                  {dateLabel}
                </p>
              </div>
              {stage === 'lock' && (
                <button
                  type="button"
                  onClick={unlock}
                  className="absolute bottom-[7.5%] left-0 right-0 z-10 flex w-full flex-col items-center justify-center text-center text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.55)]"
                  style={{ fontSize: 'calc(var(--p) * 3)' }}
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
                className="absolute left-1/2 top-[5.4%] z-[15] flex -translate-x-1/2 items-center whitespace-nowrap rounded-full border border-[#ff8fb6]/50 bg-black/80 font-medium text-white"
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
              className={`absolute inset-0 flex items-center justify-center bg-[#050506] transition-opacity ${
                stage === 'shutdown'
                  ? 'duration-500 opacity-100'
                  : stage === 'off' || stage === 'boot'
                    ? 'duration-700 opacity-100'
                    : 'pointer-events-none duration-700 opacity-0'
              }`}
              style={stage === 'shutdown' ? { animation: 'screenOffCollapse 1.6s ease-out both' } : undefined}
            >
              {stage === 'boot' && (
                <p
                  className="font-serif font-light tracking-wide [text-shadow:0_0_12px_#fff3d6,0_0_32px_#f0bd55]"
                  style={{ fontSize: 'calc(var(--p) * 9)', animation: 'hello 8s ease-in-out 1.2s both' }}
                >
                  Welcome
                </p>
              )}
              {stage === 'shutdown' && (
                <>
                  <p
                    className="font-serif font-light tracking-wide [text-shadow:0_0_12px_#fff3d6,0_0_28px_#f0bd55]"
                    style={{ fontSize: 'calc(var(--p) * 8.2)', animation: 'goodbye 1.35s ease-in-out both' }}
                  >
                    Goodbye
                  </p>
                  <span
                    className="pointer-events-none absolute left-1/2 top-1/2 w-[92%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-[#fff6e0] to-transparent"
                    style={{
                      height: 'calc(var(--p) * 0.55)',
                      boxShadow: '0 0 14px rgba(255, 240, 200, 0.85)',
                      animation: 'screenOffLine 0.7s ease-in 0.88s both',
                    }}
                  />
                </>
              )}
            </div>
          </div>

          {/* in an app, draw the same back arrow the home screen picture has */}
          {stage === 'home' && anyApp && (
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
              className={`block rounded-full transition-all duration-150 ${barTone} ${barActive ? 'scale-x-110 opacity-100' : ''}`}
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
              stage === 'home' && !anyApp ? 'opacity-100 transition-opacity delay-150 duration-200' : 'opacity-0'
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
              stage === 'home' && !anyApp ? 'opacity-100 transition-opacity delay-150 duration-200' : 'opacity-0'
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
              src={sideButton}
              alt=""
              draggable={false}
              className={`h-full w-full transition-transform duration-100 ${pressed ? '-translate-x-[55%] brightness-75' : ''}`}
            />
          </span>
          <button
            type="button"
            aria-label={stage === 'off' ? 'Switch on' : 'Switch off'}
            onClick={pressSide}
            className="absolute left-[81.6%] top-[28%] h-[9%] w-[9%]"
          />
        </div>
      </div>
      {taken && !open && (
        <button
          type="button"
          aria-label="Open phone"
          onClick={onOpen}
          className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-4 z-[55] flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-white/30 text-[#8a3f5c] shadow-lg backdrop-blur-xl active:scale-90"
        >
          <Smartphone size={19} strokeWidth={1.6} />
          {(jobRunning || jobReady) && (
            <span className="absolute -right-2 -top-1 rounded-full bg-[#e8799f] px-1.5 text-[10px] font-semibold leading-4 text-white">
              {jobRunning ? `${job.percent}%` : '✓'}
            </span>
          )}
        </button>
      )}
    </>
  );
}
