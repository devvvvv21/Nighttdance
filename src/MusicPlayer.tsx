import { useEffect, useRef, useState, type CSSProperties } from 'react';
import song1 from './song1.webp';
import song2 from './song2.webp';
import song3 from './song3.webp';
import song4 from './song4.webp';

// Put song1.mp3 ... song4.mp3 next to this file. They are picked up by themselves.
const audioFiles = import.meta.glob('./song*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

// ✏️ Songs play in this order
const SONGS = [
  { title: 'Dariya', picture: song1, audio: audioFiles['./song1.mp3'] },
  { title: 'Tu Hai Kahan', picture: song2, audio: audioFiles['./song2.mp3'] },
  { title: 'Finding Her', picture: song3, audio: audioFiles['./song3.mp3'] },
  { title: 'Apa Fer Milaange', picture: song4, audio: audioFiles['./song4.mp3'] },
];

// a spot on the picture, in the picture's own pixels (796 x 1536)
const spot = (x: number, y: number, w: number, h: number): CSSProperties => ({
  position: 'absolute',
  left: `${((x - w / 2) / 796) * 100}%`,
  top: `${((y - h / 2) / 1536) * 100}%`,
  width: `${(w / 796) * 100}%`,
  height: `${(h / 1536) * 100}%`,
});

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function MusicPlayer() {
  const [shown, setShown] = useState(false);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false); // opens paused
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  const song = SONGS[index];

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
  const done = length ? (time / length) * 100 : 0;

  return (
    <>
      <audio
        ref={audio}
        src={song.audio}
        preload="metadata"
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onEnded={() => go(1)}
      />

      {/* the Sakura icon on the home screen */}
      <button
        type="button"
        aria-label="Open Sakura music"
        onClick={() => setShown(true)}
        className="absolute left-[5%] top-[9.5%] h-[12%] w-[23%]"
      />

      {shown && (
        <div className="absolute inset-0 bg-[#090005] pt-[13%]">
          <div className="relative aspect-[796/1536] w-full">
            <img src={song.picture} alt={song.title} className="h-full w-full select-none" draggable={false} />

            <button type="button" aria-label="Close music" onClick={() => setShown(false)} style={spot(60, 88, 110, 100)} />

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
              className="appearance-none rounded-full [&::-webkit-slider-thumb]:h-[3cqw] [&::-webkit-slider-thumb]:w-[3cqw] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
              style={{
                ...spot(398, 1160, 690, 8),
                margin: 0,
                background: `linear-gradient(to right, #ff5fa2 ${done}%, rgba(255,255,255,.25) ${done}%)`,
              }}
            />
            <span className="absolute left-[6.5%] top-[76.7%] text-[2.6cqw] text-white/60">{clock(time)}</span>
            <span className="absolute right-[6.5%] top-[76.7%] text-[2.6cqw] text-white/60">{length ? clock(length) : '--:--'}</span>

            <button type="button" aria-label="Previous song" onClick={() => go(-1)} style={spot(231, 1281, 110, 110)} />
            <button
              type="button"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => setPlaying((p) => !p)}
              style={spot(398, 1281, 124, 124)}
              className="flex items-center justify-center rounded-full bg-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="#0b0006">
                <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
              </svg>
            </button>
            <button type="button" aria-label="Next song" onClick={() => go(1)} style={spot(568, 1281, 110, 110)} />
          </div>
        </div>
      )}
    </>
  );
}
