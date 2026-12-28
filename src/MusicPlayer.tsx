import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronUp, Repeat, Shuffle } from 'lucide-react';
import { setMusicPlaying } from './duck';
import logo from './sakura-logo.webp';
import song1 from './song1.webp';
import song2 from './song2.webp';
import song3 from './song3.webp';
import song4 from './song4.webp';

// Put song1.mp3 ... song4.mp3 next to this file. They are picked up by themselves.
const audioFiles = import.meta.glob('./song*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

// ✏️ Songs play in this order (controls: height of the buttons in that picture)
const SONGS = [
  { title: 'Dariya', picture: song1, controls: 1296, audio: audioFiles['./song1.mp3'] },
  { title: 'Tu Hai Kahan', picture: song2, controls: 1294, audio: audioFiles['./song2.mp3'] },
  { title: 'Finding Her', picture: song3, controls: 1285, audio: audioFiles['./song3.mp3'] },
  { title: 'Apa Fer Milaange', picture: song4, controls: 1285, audio: audioFiles['./song4.mp3'] },
];

// a spot on the picture, in the picture's own pixels (796 x 1536)
const spot = (x: number, y: number, w: number, h: number): CSSProperties => ({
  position: 'absolute',
  left: `${((x - w / 2) / 796) * 100}%`,
  top: `${((y - h / 2) / 1536) * 100}%`,
  width: `${(w / 796) * 100}%`,
  height: `${(h / 1536) * 100}%`,
});

const SPLASH_MIN = 1800; // ms the logo stays, even if everything is ready
const SPLASH_MAX = 5000; // never wait longer than this on a slow connection

new Image().src = logo;

// fetch the pictures and songs while the logo is on screen
let warmed: Promise<unknown> | null = null;
function loadSongs() {
  return (warmed ??= Promise.all(
    SONGS.map((s, i) => {
      const picture = new Image();
      picture.src = s.picture;
      const song = new Audio();
      song.preload = 'auto';
      song.src = s.audio;
      // only the first song is waited for; the rest carry on in the background
      const ready = new Promise((done) => {
        if (i) return done(null);
        song.addEventListener('canplay', done, { once: true });
        song.addEventListener('error', done, { once: true });
      });
      return Promise.all([picture.decode().catch(() => undefined), ready]);
    }),
  ));
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function MusicPlayer({
  open, // the phone is out
  home, // goes up each time the phone's back arrow is pressed
  onShown,
}: {
  open: boolean;
  home: number;
  onShown: (shown: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(false); // the logo screen
  const [menu, setMenu] = useState(false); // the list of songs
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false); // opens paused
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  // what happens when a song ends: only one of the two can be on, or neither
  const [mode, setMode] = useState<'autoplay' | 'loop' | 'off'>('autoplay');
  const audio = useRef<HTMLAudioElement>(null);
  const song = SONGS[index];

  useEffect(() => onShown(shown), [shown, onShown]);

  // the back arrow returns to the home screen (a song carries on playing)
  useEffect(() => {
    setShown(false);
    setMenu(false);
  }, [home]);

  // putting the phone away leaves the app (the music carries on)
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => {
      setShown(false);
      setMenu(false);
    }, 500); // after the phone has slid out of sight
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!shown) return;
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
  useEffect(() => setMusicPlaying(playing), [playing]);

  useEffect(() => {
    const a = audio.current!;
    if (playing && song.audio) a.play().catch(() => setPlaying(false));
    else a.pause();
  }, [playing, song]);

  const go = (step: number) => {
    setTime(0);
    setLength(0);
    setIndex((i) => (i + step + SONGS.length) % SONGS.length);
  };
  // when a song finishes: repeat it, go to the next one, or stop
  const ended = () => {
    if (mode === 'loop') {
      audio.current!.currentTime = 0;
      audio.current!.play().catch(() => setPlaying(false));
    } else if (mode === 'autoplay') go(1);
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
      audio.current!.currentTime = 0;
      setTime(0);
    }
    lastPrevious.current = now;
  };
  const done = length ? (time / length) * 100 : 0;

  return (
    <>
      <audio
        ref={audio}
        src={song.audio}
        preload="metadata"
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onEnded={ended}
      />

      {/* the Sakura icon on the home screen */}
      <button
        type="button"
        aria-label="Open Sakura music"
        onClick={() => {
          setLoading(true);
          setShown(true);
        }}
        className="absolute left-[5%] top-[9.5%] h-[12%] w-[23%]"
      />

      {shown && (
        <div className="absolute inset-0 overflow-hidden">
          <style>{`
            .song-seek { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; touch-action: none }
            .song-seek::-webkit-slider-runnable-track { height: 1cqw; border-radius: 1cqw; background: linear-gradient(to right, #ff5fa2 var(--done), rgba(255,255,255,.4) var(--done)) }
            .song-seek::-webkit-slider-thumb { -webkit-appearance: none; width: 3.4cqw; height: 3.4cqw; margin-top: -1.2cqw; border-radius: 50%; background: #fff; box-shadow: 0 0 1cqw rgba(0,0,0,.35) }
            .song-seek::-moz-range-track { height: 1cqw; border-radius: 1cqw; background: linear-gradient(to right, #ff5fa2 var(--done), rgba(255,255,255,.4) var(--done)) }
            .song-seek::-moz-range-thumb { width: 3.4cqw; height: 3.4cqw; border: 0; border-radius: 50%; background: #fff }
          `}</style>
          {/* a touch wider than the screen, so the picture fills it without cutting the title */}
          <div className="absolute left-[-2.5%] top-0 h-full w-[105%]">
            <img src={song.picture} alt={song.title} className="h-full w-full select-none" draggable={false} />

            <button type="button" aria-label="Song list" onClick={() => setMenu(true)} style={spot(66, 86, 110, 100)} />

            <input
              type="range"
              aria-label="Song position"
              min={0}
              max={length || 1}
              step="any"
              value={time}
              onChange={(e) => {
                if (!length) return;
                audio.current!.currentTime = Number(e.target.value);
                setTime(Number(e.target.value));
              }}
              className="song-seek"
              style={{ ...spot(398, 1198, 690, 64), margin: 0, '--done': `${done}%` } as CSSProperties}
            />
            <span className="absolute left-[6.5%] top-[79.2%] text-[2.6cqw] text-white/85">{clock(time)}</span>
            <span className="absolute right-[6.5%] top-[79.2%] text-[2.6cqw] text-white/85">{length ? clock(length) : '--:--'}</span>

            {toggles.map(({ name, value, Icon, x }) => {
              const on = mode === value;
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={on}
                  onClick={() => setMode(on ? 'off' : value)}
                  style={spot(x, song.controls, 100, 90)}
                  className={`flex items-center justify-center active:scale-90 ${on ? 'text-[#ff5fa2]' : 'text-white'}`}
                >
                  <Icon className="h-auto w-1/2" strokeWidth={2.2} />
                  <span className="absolute top-[88%] text-center text-[2.3cqw] font-medium leading-tight">
                    {name}
                    <br />
                    {on ? 'On' : 'Off'}
                  </span>
                </button>
              );
            })}

            <button type="button" aria-label="Previous song" onClick={previous} style={spot(231, song.controls, 110, 110)} />
            <button
              type="button"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => setPlaying((p) => !p)}
              style={spot(398, song.controls, 124, 124)}
              className="flex items-center justify-center rounded-full bg-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="#0b0006">
                <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
              </svg>
            </button>
            <button type="button" aria-label="Next song" onClick={() => go(1)} style={spot(568, song.controls, 110, 110)} />
          </div>

          {menu && (
            <div className="absolute inset-0 overflow-hidden bg-[#2b2350]">
              <img src={song.picture} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-[.45]" />
              <ul className="absolute inset-x-[9%] top-[17%]">
                {SONGS.map((s, i) => (
                  <li
                    key={s.title}
                    aria-current={i === index}
                    className={`border-b border-white/15 py-[4.5cqw] text-[4.4cqw] font-semibold ${i === index ? 'text-[#ff5fa2]' : 'text-white'}`}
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
                  <ChevronUp className="h-[7cqw] w-[7cqw]" />
                </button>
              </div>
            </div>
          )}

          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
              <img
                src={logo}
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
