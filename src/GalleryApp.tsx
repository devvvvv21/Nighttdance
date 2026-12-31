import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { usePhotos, type Photo } from './photos';

// pictures taken in the same minute sit together; `photos` is newest first
function byMinute(photos: Photo[]) {
  const groups: { minute: number; photos: Photo[] }[] = [];
  for (const photo of photos) {
    const minute = Math.floor(photo.at / 60000);
    const group = groups[groups.length - 1];
    if (group?.minute === minute) group.photos.push(photo);
    else groups.push({ minute, photos: [photo] });
  }
  return groups;
}

// one picture full screen; swipe sideways for the others, tap to close
function Viewer({
  photos,
  src,
  onChange,
  onClose,
}: {
  photos: Photo[];
  src: string;
  onChange: (src: string) => void;
  onClose: () => void;
}) {
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  const index = photos.findIndex((p) => p.src === src);

  const step = (by: number) => {
    const next = photos[index + by];
    if (next) onChange(next.src);
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    start.current = e.clientX;
    moved.current = false;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (start.current === null) return;
    const dx = e.clientX - start.current;
    if (Math.abs(dx) > 8) moved.current = true;
    // resist at the first and last picture
    const atEnd = dx > 0 ? index <= 0 : index >= photos.length - 1;
    setDrag(atEnd ? dx * 0.3 : dx);
  };
  const up = (e: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (start.current === null) return;
    const dx = e.clientX - start.current;
    start.current = null;
    setDragging(false);
    setDrag(0);
    if (!cancelled && Math.abs(dx) > e.currentTarget.clientWidth * 0.18) step(dx < 0 ? 1 : -1);
  };

  return (
    <button
      type="button"
      aria-label="Close picture (arrow keys change picture)"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => up(e)}
      onPointerCancel={(e) => up(e, true)}
      onClick={() => {
        if (!moved.current) onClose();
      }}
      onKeyDown={(e) => {
        moved.current = false;
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      }}
      className="absolute inset-0 m-0 block h-full w-full touch-none overflow-hidden bg-black p-0"
    >
      {photos.map((p, i) =>
        Math.abs(i - index) <= 1 ? (
          <span
            key={p.src}
            className="absolute inset-0 flex items-center justify-center"
            style={{
              transform: `translateX(calc(${(i - index) * 100}% + ${drag}px))`,
              transition: dragging ? 'none' : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <img src={p.src} alt="" draggable={false} className="max-h-full max-w-full select-none object-contain" />
          </span>
        ) : null,
      )}
    </button>
  );
}

export default function GalleryApp({
  open, // the phone is out
  powerOn, // false when the phone is switched off
  active, // Gallery is the open app
  home, // goes up each time the phone's back arrow is pressed
  onShown,
  onLight,
}: {
  open: boolean;
  powerOn: boolean;
  active: boolean;
  home: number;
  onShown: (shown: boolean) => void;
  onLight: (light: boolean) => void; // the screen is white right now
  onEnhance?: (src: string) => void; // unused: enhancing lives in the Enhance app
}) {
  const [shown, setShown] = useState(false);
  const [big, setBig] = useState(''); // the picture being looked at
  const photos = usePhotos();

  useEffect(() => onShown(shown), [shown, onShown]);
  useEffect(() => onLight(shown && !big), [shown, big, onLight]);

  useEffect(() => {
    setShown(active && powerOn);
    if (!active || !powerOn) setBig('');
  }, [active, powerOn]);

  // the back arrow returns to the home screen (a song carries on playing)
  useEffect(() => {
    setShown(false);
    setBig('');
  }, [home]);


  if (!shown) return null;

  return (
    <div className="absolute inset-0 bg-white text-left">
      <div className="h-full touch-pan-y overflow-y-auto overscroll-contain px-[4%] pb-[12%] pt-[14%]">
        <h2 className="font-semibold text-neutral-900" style={{ fontSize: 'calc(var(--p, 1cqw) * 6)' }}>Gallery</h2>
        {!photos.length && (
          <p className="mt-[30%] text-center text-neutral-400" style={{ fontSize: 'calc(var(--p, 1cqw) * 3.2)' }}>
            No pictures yet. Take one with Camera.
          </p>
        )}
        {byMinute(photos).map((group) => {
          const when = new Date(group.minute * 60000);
          return (
            <section key={group.minute} style={{ marginTop: 'calc(var(--p, 1cqw) * 4)' }}>
              <h3 className="flex items-baseline" style={{ marginBottom: 'calc(var(--p, 1cqw) * 1.5)', gap: 'calc(var(--p, 1cqw) * 2)' }}>
                <span className="font-bold text-neutral-900" style={{ fontSize: 'calc(var(--p, 1cqw) * 4)' }}>
                  {when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                </span>
                <span className="text-neutral-400" style={{ fontSize: 'calc(var(--p, 1cqw) * 2.6)' }}>
                  {when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </h3>
              <div className="grid grid-cols-3" style={{ gap: 'calc(var(--p, 1cqw) * 0.8)' }}>
                {group.photos.map((p, i) => (
                  <button
                    key={`${p.at}-${i}`}
                    type="button"
                    aria-label="Open picture"
                    onClick={() => setBig(p.src)}
                    className="relative block w-full overflow-hidden bg-neutral-100 p-0"
                    style={{ paddingBottom: '133.33%', borderRadius: 'calc(var(--p, 1cqw) * 1)' }}
                  >
                    <img
                      src={p.src}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover object-center"
                    />
                    {p.enhanced && (
                      <span
                        className="absolute bottom-[5%] left-[6%] flex items-center rounded-full bg-black/70 font-medium text-[#ff9ec0] backdrop-blur-sm"
                        style={{
                          fontSize: 'calc(var(--p, 1cqw) * 1.55)',
                          padding: 'calc(var(--p, 1cqw) * 0.2) calc(var(--p, 1cqw) * 1)',
                          gap: 'calc(var(--p, 1cqw) * 0.4)',
                        }}
                      >
                        <Sparkles style={{ width: 'calc(var(--p, 1cqw) * 1.6)', height: 'calc(var(--p, 1cqw) * 1.6)' }} />
                        {p.scale ? `${p.scale}×` : 'AI'}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {big && <Viewer photos={photos} src={big} onChange={setBig} onClose={() => setBig('')} />}
    </div>
  );
}
