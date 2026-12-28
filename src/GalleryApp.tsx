import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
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

export default function GalleryApp({
  open, // the phone is out
  home, // goes up each time the phone's back arrow is pressed
  hidden, // another app is on screen
  onShown,
  onLight,
}: {
  open: boolean;
  home: number;
  hidden: boolean;
  onShown: (shown: boolean) => void;
  onLight: (light: boolean) => void; // the screen is white right now
}) {
  const [shown, setShown] = useState(false);
  const [big, setBig] = useState(''); // the picture being looked at
  const photos = usePhotos();

  useEffect(() => onShown(shown), [shown, onShown]);
  useEffect(() => onLight(shown && !big), [shown, big, onLight]);

  // the back arrow returns to the home screen (a song carries on playing)
  useEffect(() => {
    setShown(false);
    setBig('');
  }, [home]);

  // putting the phone away closes the gallery
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => {
      setShown(false);
      setBig('');
    }, 500);
    return () => window.clearTimeout(id);
  }, [open]);

  if (!shown) {
    if (hidden) return null;
    // the Gallery icon on the home screen, beside Camera
    return (
      <button
        type="button"
        aria-label="Open gallery"
        onClick={() => setShown(true)}
        className="absolute flex flex-col items-center active:scale-95"
        style={{ left: '56.5%', top: '10.7%', width: '17.4%' }}
      >
        <span className="flex aspect-square w-full items-center justify-center rounded-[28%] bg-black shadow-lg">
          <ImageIcon className="h-3/5 w-3/5 text-[#ff8fb6]" strokeWidth={1.7} />
        </span>
        <span className="text-white" style={{ marginTop: 'calc(var(--p, 1cqw) * 1)', fontSize: 'calc(var(--p, 1cqw) * 2.7)' }}>Gallery</span>
      </button>
    );
  }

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
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {big && (
        <button
          type="button"
          aria-label="Close picture"
          onClick={() => setBig('')}
          className="absolute inset-0 m-0 flex h-full w-full items-center justify-center overflow-hidden bg-black p-0"
        >
          <img src={big} alt="" className="max-h-full max-w-full object-contain" />
        </button>
      )}
    </div>
  );
}
