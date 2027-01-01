import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ChevronUp, Repeat, Shuffle, Music } from 'lucide-react';
import { createPortal } from 'react-dom';
import { setMusicPlaying } from './duck';
import logo from './sakura-logo.webp';
import { getAssetUrl } from './preloadRegistry';
import { AAJ_DIN_CHADHEYA_INDEX, BADE_ACHHE_INDEX, type StoryPhase } from './storyMoment';
import { SONGS } from './songs';

// a spot on the picture, in the picture's own pixels (796 x 1536)
const spot = (x: number, y: number, w: number, h: number): CSSProperties => ({
  position: 'absolute',
  left: `${((x - w / 2) / 796) * 100}%`,
  top: `${((y - h / 2) / 1536) * 100}%`,
  width: `${(w / 796) * 100}%`,
  height: `${(h / 1536) * 100}%`,
});

const CAFE_FADE_MS = 700; // how quickly the story song makes way for the cafe
const CAFE_FADE_IN_MS = 4500; // how slowly the cafe song rises to full volume
const SPLASH_MIN = 1800; // ms the logo stays, even if everything is ready
const SPLASH_MAX = 5000; // never wait longer than this on a slow connection

// logo and song assets are preloaded, decoded, and verified by preloadRegistry

// fetch the pictures and songs while the logo is on screen
let warmed: Promise<unknown> | null = null;
function loadSongs() {
  return (warmed ??= Promise.all(
    SONGS.map((s, i) => {
      const picture = new Image();
      picture.src = getAssetUrl(s.picture);
      const ready = new Promise((done) => {
        if (i || !s.audio) return done(null);
        const song = new Audio();
        song.preload = 'metadata';
        song.src = getAssetUrl(s.audio);
        song.addEventListener('canplay', done, { once: true });
        song.addEventListener('loadedmetadata', done, { once: true });
        song.addEventListener('error', done, { once: true });
      });
      return Promise.all([picture.decode().catch(() => undefined), ready]);
    }),
  ));
}

const clock = (s: number) => {
  const safe = Number.isFinite(s) && s > 0 ? s : 0;
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}`;
};

const unit = (n: number) => `calc(var(--p, 1cqw) * ${n})`;

export default function MusicPlayer({
  open, // the phone is out
  powerOn, // false when the phone is switched off
  active, // Sakura is the open app
  home, // goes up each time the phone's back arrow is pressed
  onShown,
  pauseSignal = 0, // increments when the bench flute pauses Sakura
  onPlayingChange,
  storyPhase = 'idle',
  onStoryAwaitClose,
  onStoryAdvanceNext,
  onStoryEnded,
  onStoryTime,
  onTrackState,
  cafeEntrySignal,
  volumeScale = 1,
}: {
  open: boolean;
  powerOn: boolean;
  active: boolean;
  home: number;
  onShown: (shown: boolean) => void;
  pauseSignal?: number;
  onPlayingChange?: (playing: boolean) => void;
  storyPhase?: StoryPhase;
  onStoryAwaitClose?: () => void;
  onStoryAdvanceNext?: () => void;
  onStoryEnded?: () => void;
  onStoryTime?: (seconds: number) => void;
  onTrackState?: (state: { index: number; playing: boolean; time: number; duration: number }) => void;
  cafeEntrySignal?: { seq: number; targetIndex: number | null; fallbackIndex: number };
  volumeScale?: number;
}) {
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(false); // the logo screen
  const [menu, setMenu] = useState(false); // the list of songs
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false); // opens paused
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [seeking, setSeeking] = useState(false);
  // what happens when a song ends: only one of the two can be on, or neither
  const [mode, setMode] = useState<'autoplay' | 'loop' | 'off'>('autoplay');
  const audio = useRef<HTMLAudioElement>(null);
  const seekBarRef = useRef<HTMLDivElement>(null);
  const draggingSeek = useRef(false);
  const song = SONGS[index];
  const storyLockedControls =
    storyPhase === 'notified' ||
    storyPhase === 'awaiting_close' ||
    storyPhase === 'playing' ||
    storyPhase === 'playing_next';
  const showClosePrompt = storyPhase === 'awaiting_close' && shown && !loading;

  useEffect(() => onShown(shown), [shown, onShown]);

  // walking into the cafe: the player is simply there, with no logo screen
  const skipSplash = useRef(false);
  const lastSplashSeq = useRef(cafeEntrySignal?.seq ?? 0);
  useLayoutEffect(() => {
    if (!cafeEntrySignal || cafeEntrySignal.seq === lastSplashSeq.current) return;
    lastSplashSeq.current = cafeEntrySignal.seq;
    skipSplash.current = true;
    const { targetIndex } = cafeEntrySignal;
    if (targetIndex !== null && targetIndex >= 0 && targetIndex < SONGS.length) {
      setIndex(targetIndex);
      setTime(0);
      setLength(0);
    }
    setShown(true);
    setLoading(false);
    setMenu(false);
    window.setTimeout(() => {
      skipSplash.current = false;
    }, 1000);
  }, [cafeEntrySignal]);

  // the cafe song starts from silence and rises slowly
  const fadeTimer = useRef(0);
  const volumeRef = useRef(volumeScale);
  volumeRef.current = volumeScale;
  const riseVolume = (player: HTMLAudioElement) => {
    window.clearInterval(fadeTimer.current);
    const startedAt = performance.now();
    fadeTimer.current = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - startedAt) / CAFE_FADE_IN_MS);
      player.volume = Math.max(0, Math.min(1, volumeRef.current)) * k * k;
      if (k >= 1) window.clearInterval(fadeTimer.current);
    }, 50);
  };
  useEffect(() => () => window.clearInterval(fadeTimer.current), []);

  // open or close when controlled by the Phone launcher
  useEffect(() => {
    if (!powerOn) {
      setPlaying(false);
      setShown(false);
      setMenu(false);
      setLoading(false);
      setTime(0);
      if (audio.current) {
        audio.current.pause();
        try {
          audio.current.currentTime = 0;
        } catch {
          // ignore if media isn't seekable yet
        }
      }
      return;
    }
    if (active) {
      setLoading(!skipSplash.current);
      setShown(true);
    } else {
      setShown(false);
      setMenu(false);
    }
  }, [active, powerOn]);

  // the back arrow returns to the home screen (a song carries on playing)
  useEffect(() => {
    setShown(false);
    setMenu(false);
  }, [home]);

  useEffect(() => {
    if (!shown) return;
    if (skipSplash.current) {
      setLoading(false);
      return;
    }
    let gone = false;
    setLoading(true);
    const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
    Promise.all([wait(SPLASH_MIN), Promise.race([loadSongs(), wait(SPLASH_MAX)])]).then(() => {
      if (!gone) setLoading(false);
    });
    return () => {
      gone = true;
    };
  }, [shown]);

  // the sky page's own sounds stay quiet while a song plays
  useEffect(() => {
    setMusicPlaying(playing);
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  // bench flute pauses Sakura when flute starts during playback
  const lastPauseSignal = useRef(pauseSignal);
  useEffect(() => {
    if (pauseSignal === lastPauseSignal.current) return;
    lastPauseSignal.current = pauseSignal;
    setPlaying(false);
    audio.current?.pause();
  }, [pauseSignal]);

  const syncDuration = useCallback((el?: HTMLAudioElement | null) => {
    const a = el ?? audio.current;
    if (!a) return;
    if (Number.isFinite(a.duration) && a.duration > 0) {
      setLength(a.duration);
    }
  }, []);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (a.readyState >= 1) syncDuration(a);
    if (playing && powerOn && song.audio) {
      a.play().catch(() => setPlaying(false));
    } else {
      a.pause();
    }
  }, [playing, powerOn, song, syncDuration]);

  // When notified and user opens Sakura, auto-select Aaj Din Chadheya with autoplay locked on & loop off
  useEffect(() => {
    if (!shown || (storyPhase !== 'notified' && storyPhase !== 'awaiting_close')) return;
    setIndex(AAJ_DIN_CHADHEYA_INDEX);
    setMode('autoplay');
    setPlaying(false);
    setTime(0);
    setLength(0);
    setMenu(false);
    if (audio.current) {
      audio.current.pause();
      try {
        audio.current.currentTime = 0;
      } catch {
        // ignore if media isn't seekable yet
      }
    }
  }, [shown, storyPhase]);

  // Once the user closes the phone after tapping Play, begin Aaj Din Chadheya
  const lastStoryPhase = useRef<StoryPhase>(storyPhase);
  useEffect(() => {
    const prev = lastStoryPhase.current;
    lastStoryPhase.current = storyPhase;
    if (prev !== 'playing' && storyPhase === 'playing') {
      setIndex(AAJ_DIN_CHADHEYA_INDEX);
      setMode('autoplay');
      setTime(0);
      setPlaying(true);
      if (audio.current) {
        try {
          audio.current.currentTime = 0;
        } catch {
          // ignore
        }
        audio.current.play().catch(() => undefined);
      }
    }
    if (prev !== 'playing_next' && storyPhase === 'playing_next') {
      setIndex(BADE_ACHHE_INDEX);
      setMode('off');
      setTime(0);
      setLength(0);
      setPlaying(true);
      if (audio.current) {
        try {
          audio.current.currentTime = 0;
        } catch {
          // ignore
        }
        // Delay play slightly if src hasn't updated yet; the [playing, powerOn, song] effect also calls play()
        window.setTimeout(() => {
          audio.current?.play().catch(() => undefined);
        }, 30);
      }
    }
  }, [storyPhase]);

  // Sync audio volume with optional fade multiplier (e.g. during ink reveal)
  useEffect(() => {
    if (!audio.current) return;
    audio.current.volume = Math.max(0, Math.min(1, volumeScale));
    if (volumeScale === 0) audio.current.pause();
  }, [volumeScale]);

  // Keep cafe table phone display in sync with active song, play state, and progress
  useEffect(() => {
    onTrackState?.({ index, playing, time, duration: length });
  }, [index, playing, time, length, onTrackState]);

  // Handle entering the cafe: switch to configured song or keep playing current (falling back if stopped)
  const lastCafeSeq = useRef(cafeEntrySignal?.seq ?? 0);
  useEffect(() => {
    if (!cafeEntrySignal || cafeEntrySignal.seq === lastCafeSeq.current) return;
    lastCafeSeq.current = cafeEntrySignal.seq;
    const { targetIndex, fallbackIndex } = cafeEntrySignal;
    const player = audio.current;
    // the cafe starts with autoplay off; it can be switched on from the phone
    setMode('off');
    // The story song does not follow us into the cafe: if it is still playing,
    // fade it out quickly and put on the cafe song.
    if (index === BADE_ACHHE_INDEX) {
      // the story is over either way, so hand the controls back
      onStoryEnded?.();
    }
    if (targetIndex === null && playing && index === BADE_ACHHE_INDEX && player) {
      const from = player.volume;
      const startedAt = performance.now();
      const fade = window.setInterval(() => {
        const k = Math.min(1, (performance.now() - startedAt) / CAFE_FADE_MS);
        player.volume = from * (1 - k);
        if (k < 1) return;
        window.clearInterval(fade);
        setIndex(fallbackIndex);
        setTime(0);
        setLength(0);
        setPlaying(true);
        window.setTimeout(() => {
          player.volume = Math.max(0, Math.min(1, volumeScale));
          player.play().catch(() => undefined);
        }, 60);
      }, 30);
      return;
    }
    if (targetIndex !== null && targetIndex >= 0 && targetIndex < SONGS.length) {
      setIndex(targetIndex);
      setTime(0);
      setLength(0);
      setPlaying(true);
      if (audio.current) {
        audio.current.volume = 0;
        try {
          audio.current.currentTime = 0;
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          const a = audio.current;
          if (!a) return;
          a.play()
            .then(() => riseVolume(a))
            .catch(() => {
              a.volume = Math.max(0, Math.min(1, volumeRef.current));
            });
        }, 30);
      }
    } else if (!playing || index === BADE_ACHHE_INDEX) {
      const nextIdx = Math.max(0, Math.min(SONGS.length - 1, fallbackIndex));
      setIndex(nextIdx);
      setTime(0);
      setLength(0);
      setPlaying(true);
      if (audio.current) {
        try {
          audio.current.currentTime = 0;
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          audio.current?.play().catch(() => undefined);
        }, 30);
      }
    }
  }, [cafeEntrySignal, playing]);

  // Keep the progress bar moving smoothly even on browsers that throttle timeupdate
  useEffect(() => {
    if (!playing || seeking) return;
    const id = window.setInterval(() => {
      const a = audio.current;
      if (!a) return;
      syncDuration(a);
      setTime(a.currentTime);
      if (storyPhase === 'playing' || storyPhase === 'playing_next') onStoryTime?.(a.currentTime);
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, seeking, syncDuration, storyPhase, onStoryTime]);

  const go = (step: number) => {
    if (storyLockedControls) return;
    setTime(0);
    setLength(0);
    setIndex((i) => (i + step + SONGS.length) % SONGS.length);
  };

  // the note at the top of the screen when a song repeats or the next one starts
  const [notice, setNotice] = useState({ heading: '', title: '', visible: false });
  const noticeTimer = useRef(0);
  const announce = (heading: string, title: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice({ heading, title, visible: true });
    noticeTimer.current = window.setTimeout(() => setNotice((n) => ({ ...n, visible: false })), 5400);
  };
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // when a song finishes: repeat it, go to the next one, or stop
  const ended = () => {
    if (storyPhase === 'playing') {
      // Autoplay is locked On: smoothly queue Bade Achhe Lagte Hain without stopping music or waking birds!
      setTime(0);
      setLength(0);
      setIndex(BADE_ACHHE_INDEX);
      onStoryAdvanceNext?.();
      return;
    }
    if (storyPhase === 'playing_next') {
      setPlaying(false);
      onStoryEnded?.();
      return;
    }
    if (mode === 'loop') {
      const a = audio.current;
      if (!a) return;
      announce('Playing again', song.title);
      a.currentTime = 0;
      a.play().catch(() => setPlaying(false));
    } else if (mode === 'autoplay') {
      if (!storyLockedControls) announce('Next song playing in queue', SONGS[(index + 1) % SONGS.length].title);
      go(1);
    }
    else setPlaying(false);
  };

  const toggles = [
    { name: 'Autoplay', value: 'autoplay' as const, Icon: Shuffle, x: 79 },
    { name: 'Loop', value: 'loop' as const, Icon: Repeat, x: 719 },
  ];

  // one tap starts the song again; a second tap within 3 seconds goes back a song
  const lastPrevious = useRef(0);
  const previous = () => {
    const now = Date.now();
    if (now - lastPrevious.current <= 3000) go(-1);
    else {
      if (audio.current) audio.current.currentTime = 0;
      setTime(0);
    }
    lastPrevious.current = now;
  };

  const seekToClientX = (clientX: number) => {
    const bar = seekBarRef.current;
    const a = audio.current;
    if (!bar || !a) return;
    const total = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : length;
    if (!total) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const next = ratio * total;
    a.currentTime = next;
    setLength(total);
    setTime(next);
  };

  const handleSeekDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingSeek.current = true;
    setSeeking(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    seekToClientX(e.clientX);
  };

  const handleSeekMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingSeek.current) return;
    seekToClientX(e.clientX);
  };

  const handleSeekUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingSeek.current) return;
    seekToClientX(e.clientX);
    draggingSeek.current = false;
    setSeeking(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const done = length > 0 ? Math.min(100, Math.max(0, (time / length) * 100)) : 0;

  return (
    <>
      {/* lives on the page itself, so it shows over every scene, phone open or closed */}
      {createPortal(
        <div
          aria-live="polite"
          className={`pointer-events-none fixed inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] z-[80] flex justify-center px-4 transition-all duration-[1200ms] ease-out ${
            notice.visible && volumeScale === 1 ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
          }`}
        >
          <div className="flex items-center gap-2.5 rounded-full border border-white/35 bg-[#191d3a]/60 px-4 py-2 text-white shadow-[0_10px_32px_rgba(8,10,28,0.45)] backdrop-blur-md">
            <Music size={14} className="shrink-0 text-[#f9b5cb]" aria-hidden="true" />
            <div className="text-[11px] leading-tight sm:text-xs">
              <span className="block font-medium text-white/95">{notice.heading}</span>
              <span className="block text-[10px] text-white/70 sm:text-[11px]">{notice.title}</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
      <audio
        ref={audio}
        src={getAssetUrl(song.audio)}
        preload="metadata"
        onLoadedMetadata={(e) => syncDuration(e.currentTarget)}
        onDurationChange={(e) => syncDuration(e.currentTarget)}
        onCanPlay={(e) => syncDuration(e.currentTarget)}
        onPlay={(e) => syncDuration(e.currentTarget)}
        onTimeUpdate={(e) => {
          syncDuration(e.currentTarget);
          if (!draggingSeek.current) setTime(e.currentTarget.currentTime);
          if (storyPhase === 'playing' || storyPhase === 'playing_next') {
            onStoryTime?.(e.currentTarget.currentTime);
          }
        }}
        onEnded={ended}
      />

      {shown && (
        <div className="absolute inset-0 overflow-hidden">
          {/* a touch wider than the screen, so the picture fills it without cutting the title */}
          <div className="absolute left-[-2.5%] top-0 h-full w-[105%]">
            <img src={getAssetUrl(song.picture)} alt={song.title} className="h-full w-full select-none" draggable={false} />

            <button type="button" aria-label="Song list" onClick={() => setMenu(true)} style={spot(66, 86, 110, 100)} />

            {/* Custom seek bar built with standard divs + var(--p) so it renders and scrubs reliably on all devices */}
            <div
              ref={seekBarRef}
              role="slider"
              tabIndex={0}
              aria-label="Song position"
              aria-valuemin={0}
              aria-valuemax={Math.round(length || 0)}
              aria-valuenow={Math.round(time)}
              onPointerDown={handleSeekDown}
              onPointerMove={handleSeekMove}
              onPointerUp={handleSeekUp}
              onPointerCancel={handleSeekUp}
              onKeyDown={(e) => {
                const a = audio.current;
                if (!a || !length) return;
                if (e.key === 'ArrowRight') {
                  const next = Math.min(length, time + 5);
                  a.currentTime = next;
                  setTime(next);
                } else if (e.key === 'ArrowLeft') {
                  const next = Math.max(0, time - 5);
                  a.currentTime = next;
                  setTime(next);
                }
              }}
              className="flex cursor-pointer touch-none items-center"
              style={spot(398, 1198, 690, 64)}
            >
              <div
                className="relative w-full"
                style={{
                  height: unit(1.05),
                  borderRadius: unit(1.05),
                  backgroundColor: 'rgba(255, 255, 255, 0.4)',
                }}
              >
                <div
                  className="absolute inset-y-0 left-0"
                  style={{
                    width: `${done}%`,
                    borderRadius: unit(1.05),
                    backgroundColor: '#ff5fa2',
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
                  style={{
                    left: `${done}%`,
                    width: unit(3.4),
                    height: unit(3.4),
                    boxShadow: `0 0 ${unit(1.1)} rgba(0, 0, 0, 0.35)`,
                  }}
                />
              </div>
            </div>

            <span
              className="pointer-events-none absolute left-[6.5%] top-[79.2%] text-white/85"
              style={{ fontSize: unit(2.6) }}
            >
              {clock(time)}
            </span>
            <span
              className="pointer-events-none absolute right-[6.5%] top-[79.2%] text-white/85"
              style={{ fontSize: unit(2.6) }}
            >
              {length > 0 ? clock(length) : '--:--'}
            </span>

            {toggles.map(({ name, value, Icon, x }) => {
              const on = storyLockedControls
                ? storyPhase !== 'playing_next' && value === 'autoplay'
                : mode === value;
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={on}
                  disabled={storyLockedControls}
                  onClick={() => {
                    if (storyLockedControls) return;
                    setMode(on ? 'off' : value);
                  }}
                  style={spot(x, song.controls, 100, 90)}
                  className={`flex items-center justify-center ${
                    storyLockedControls
                      ? on
                        ? 'cursor-not-allowed text-[#ff5fa2]/85'
                        : 'cursor-not-allowed text-white/35'
                      : on
                        ? 'text-[#ff5fa2] active:scale-90'
                        : 'text-white active:scale-90'
                  }`}
                >
                  <Icon className="h-auto w-1/2" strokeWidth={2.2} />
                  <span
                    className="absolute top-[88%] text-center font-medium leading-tight"
                    style={{ fontSize: unit(2.3) }}
                  >
                    {name}
                    <br />
                    {on ? 'On' : 'Off'}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              aria-label="Previous song"
              disabled={storyLockedControls}
              onClick={() => {
                if (storyLockedControls) return;
                previous();
              }}
              style={spot(231, song.controls, 110, 110)}
            />
            <button
              type="button"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => {
                if (storyPhase === 'notified') {
                  onStoryAwaitClose?.();
                  return;
                }
                if (storyPhase === 'awaiting_close') return;
                setPlaying((p) => !p);
              }}
              style={spot(398, song.controls, 124, 124)}
              className="flex items-center justify-center rounded-full bg-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="#0b0006">
                <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Next song"
              disabled={storyLockedControls}
              onClick={() => go(1)}
              style={spot(568, song.controls, 110, 110)}
            />
          </div>

          {showClosePrompt && (
            <div className="pointer-events-none absolute inset-x-[6%] top-[6%] z-20 flex justify-center">
              <p
                className="rounded-full border border-white/60 bg-black/70 text-center font-medium text-white shadow-lg backdrop-blur-md"
                style={{
                  fontSize: unit(2.85),
                  padding: `${unit(1.6)} ${unit(3.4)}`,
                }}
              >
                Close the phone to play this song
              </p>
            </div>
          )}

          {menu && (
            <div className="absolute inset-0 overflow-hidden bg-[#2b2350]">
              <img src={getAssetUrl(song.picture)} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-[.45]" draggable={false} />
              <ul className="absolute inset-x-[9%] top-[17%]">
                {SONGS.map((s, i) => (
                  <li
                    key={s.title}
                    aria-current={i === index}
                    className={`border-b border-white/15 font-semibold ${i === index ? 'text-[#ff5fa2]' : 'text-white'}`}
                    style={{ paddingBlock: unit(4.5), fontSize: unit(4.4) }}
                  >
                    {s.title}
                  </li>
                ))}
              </ul>
              {/* the same spot as the arrow on the player, to go back */}
              <div className="absolute left-[-2.5%] top-0 h-full w-[105%]">
                <button
                  type="button"
                  aria-label="Back to player"
                  onClick={() => setMenu(false)}
                  style={spot(66, 86, 110, 100)}
                  className="flex items-center justify-center text-white"
                >
                  <ChevronUp style={{ width: unit(7), height: unit(7) }} />
                </button>
              </div>
            </div>
          )}

          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
              <img
                src={getAssetUrl(logo)}
                alt="Sakura"
                draggable={false}
                className="w-[72%] select-none"
                style={{ animation: 'splash .7s ease-out both' }}
              />
              <style>{`@keyframes splash { from { opacity: 0; transform: scale(.85) } }`}</style>
            </div>
          )}
        </div>
      )}
    </>
  );
}
