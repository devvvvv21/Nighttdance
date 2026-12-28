import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { ArrowLeft, ChevronUp, Smartphone } from 'lucide-react';
import phoneImg from './phone.webp';
import sideButton from './side-button.webp';
import { playPowerOn } from './phoneSound';
import MusicPlayer from './MusicPlayer';
import CameraApp from './CameraApp';
import GalleryApp from './GalleryApp';

const BOOT = 9500; // ms from pressing the side button to the lock screen

// fetch and unpack the picture before anyone asks for the phone
const preload = new Image();
preload.src = phoneImg;
preload.decode().catch(() => undefined);
new Image().src = sideButton;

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

export default function Phone({
  taken, // picked up from the bench
  open,
  onOpen,
  onClose,
}: {
  taken: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<'off' | 'boot' | 'lock' | 'home'>('off');
  const [pull, setPull] = useState(0); // how far the lock screen is dragged up, in px
  const from = useRef<number | null>(null);
  const onHint = useRef(false); // the finger went down on "Swipe up"
  const [pressed, setPressed] = useState(false); // the side button, pushed in
  const pressSide = () => {
    setPressed(true);
    // chime 2.2s into the boot (after the 0.22s press), as "Welcome" glows in
    if (stage === 'off') playPowerOn(0.22 + 2.2);
    window.setTimeout(() => {
      setPressed(false);
      setStage((s) => (s === 'off' ? 'boot' : s));
    }, 220);
  };
  const [music, setMusic] = useState(false); // the music app is on screen
  const [camera, setCamera] = useState(false); // and the camera
  const [gallery, setGallery] = useState(false);
  const [light, setLight] = useState(false); // the app on screen is white
  const [home, setHome] = useState(0); // presses of the back arrow
  const now = useClock();
  const overlayRef = useRef<HTMLDivElement>(null);
  const fit = useFit(overlayRef);
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  useEffect(() => {
    if (stage !== 'boot') return;
    const id = window.setTimeout(() => setStage('lock'), BOOT);
    return () => window.clearTimeout(id);
  }, [stage]);

  // every time the phone is brought out again it starts locked; `visit`
  // rebuilds the lock screen so it is already in place, with no slide
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => {
    if (!open) return;
    from.current = null;
    setPull(0);
    setStage((s) => (s === 'home' ? 'lock' : s));
    setVisit((v) => v + 1);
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

  return (
    <>
      <style>{`
        @keyframes hello { 0% { opacity: 0; transform: scale(.94) } 30%, 78% { opacity: 1; transform: none } 100% { opacity: 0 } }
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
            ['--p' as string]: `${fit.width / 100}px`,
          }}
          className={`absolute bottom-0 left-1/2 -translate-x-1/2 transition-transform duration-500 ease-out [container-type:inline-size] ${
            open ? 'translate-y-0' : 'translate-y-full'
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

          {/* the screen area; the home screen is part of the picture underneath */}
          <div className="absolute left-[16.4%] top-[7.5%] h-[81.2%] w-[67.3%] overflow-hidden rounded-[11%/5.1%] text-white">
            <MusicPlayer open={open} home={home} onShown={setMusic} />
            <CameraApp open={open} home={home} hidden={music || gallery} onShown={setCamera} />
            <GalleryApp open={open} home={home} hidden={music || camera} onShown={setGallery} onLight={setLight} />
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
              className={`absolute inset-0 bg-gradient-to-b from-[#6f7fc4] via-[#c98bb0] to-[#e9b99a] pt-[30%] text-center ${
                from.current === null ? 'transition-transform duration-700 ease-out' : ''
              } ${stage === 'lock' ? '' : 'pointer-events-none'}`}
              style={{ transform: stage === 'home' ? 'translateY(-102%)' : `translateY(${-pull}px)` }}
            >
              <p className="font-serif font-light leading-none" style={{ fontSize: 'calc(var(--p) * 16)' }}>{time}</p>
              <p style={{ marginTop: 'calc(var(--p) * 2)', fontSize: 'calc(var(--p) * 3.4)' }}>
                {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              {stage === 'lock' && (
                <button
                  type="button"
                  onClick={unlock}
                  className="absolute bottom-[5%] left-0 right-0 flex w-full flex-col items-center justify-center text-center"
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
            <div
              className={`absolute inset-0 flex items-center justify-center bg-[#050506] transition-opacity duration-700 ${
                stage === 'off' || stage === 'boot' ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              {stage === 'boot' && (
                <p
                  className="font-serif font-light tracking-wide [text-shadow:0_0_12px_#fff3d6,0_0_32px_#f0bd55]"
                  style={{ fontSize: 'calc(var(--p) * 9)', animation: 'hello 8s ease-in-out 1.2s both' }}
                >
                  Welcome
                </p>
              )}
            </div>
          </div>

          {/* in an app, draw the same back arrow and long dash the home screen picture has */}
          {stage === 'home' && (music || camera || gallery) && (
            <div className={`pointer-events-none absolute inset-0 ${light ? 'text-neutral-800' : 'text-[#f2f2f5] drop-shadow-[0_0_2px_rgba(0,0,0,0.5)]'}`}>
              {/* the dash does nothing yet */}
              <span
                className="pointer-events-none absolute left-[50.27%] top-[86.5%] w-[21.6%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
                style={{ height: 'calc(var(--p) * 0.75)' }}
              />
              <button
                type="button"
                aria-label="Back to home screen"
                onClick={() => setHome((n) => n + 1)}
                className="pointer-events-auto absolute left-[77%] top-[85.8%] flex aspect-square w-[9%] -translate-x-1/2 -translate-y-1/2 items-center justify-center active:scale-90"
              >
                <svg viewBox="0 0 19 31" className="w-[22.4%]" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16.5 2.5 3.5 15.5l13 13" />
                </svg>
              </button>
            </div>
          )}

          {/* front camera, and on the home screen the live time beside it */}
          <span className="pointer-events-none absolute left-[49.4%] top-[9.9%] aspect-square w-[4.2%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#10131f] ring-1 ring-white/20" />
          <span
            aria-hidden={stage !== 'home' || music || camera || gallery}
            className={`pointer-events-none absolute left-[21%] top-[10.4%] -translate-y-1/2 font-medium text-white ${
              stage === 'home' && !music && !camera && !gallery ? 'opacity-100 transition-opacity delay-500 duration-300' : 'opacity-0'
            }`}
            style={{ fontSize: 'calc(var(--p) * 3.2)' }}
          >
            {time}
          </span>

          {/* side button: it sinks in when pressed, and switches the phone on */}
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
            aria-label="Switch on"
            onClick={pressSide}
            className="absolute left-[81.6%] top-[28%] h-[9%] w-[9%]"
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center gap-2 rounded-full border border-white/60 bg-white/25 py-2 pl-3 pr-4 text-sm text-white shadow-lg active:scale-95"
        >
          <ArrowLeft size={18} strokeWidth={1.8} />
          Back
        </button>
      </div>
      {taken && !open && (
        <button
          type="button"
          aria-label="Open phone"
          onClick={onOpen}
          className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-4 z-[55] flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-white/30 text-[#8a3f5c] shadow-lg backdrop-blur-xl active:scale-90"
        >
          <Smartphone size={19} strokeWidth={1.6} />
        </button>
      )}
    </>
  );
}
