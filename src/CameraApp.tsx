import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Camera } from 'lucide-react';
import { addPhoto } from './photos';
// what the camera looks at: the world around the phone
import scene from './lookout-empty.webp';

// the frame, as parts of the viewfinder's width and height
const FRAME_W = 0.56;
const FRAME_H = 0.62;
const BAR = '19%'; // black strip with the shutter

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export default function CameraApp({
  open, // the phone is out
  hidden, // another app is on screen
  onShown,
}: {
  open: boolean;
  hidden: boolean;
  onShown: (shown: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  // where the frame sits: 0 is left/top, 1 is right/bottom
  const [at, setAt] = useState({ x: 0.5, y: 0.45 });
  const [photo, setPhoto] = useState('');
  const view = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => onShown(shown), [shown, onShown]);

  // putting the phone away closes the camera
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => {
      setShown(false);
      setPhoto('');
    }, 500);
    return () => window.clearTimeout(id);
  }, [open]);

  // the captured picture shows for a moment, then makes way
  useEffect(() => {
    if (!photo) return;
    const id = window.setTimeout(() => setPhoto(''), 2500);
    return () => window.clearTimeout(id);
  }, [photo]);

  // a finger anywhere on the view drags the frame along
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!last.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - last.current.x) / (box.width * (1 - FRAME_W));
    const dy = (e.clientY - last.current.y) / (box.height * (1 - FRAME_H));
    last.current = { x: e.clientX, y: e.clientY };
    setAt((p) => ({ x: clamp(p.x + dx), y: clamp(p.y + dy) }));
  };
  const drop = () => {
    last.current = null;
  };

  // cut out exactly what is inside the frame
  const capture = () => {
    const v = view.current!;
    const f = frame.current!;
    const img = picture.current!;
    if (!img.naturalWidth) return;
    // the scene fills the viewfinder, cropped evenly on the overflowing side
    const scale = Math.max(v.clientWidth / img.naturalWidth, v.clientHeight / img.naturalHeight);
    const left = (v.clientWidth - img.naturalWidth * scale) / 2;
    const top = (v.clientHeight - img.naturalHeight * scale) / 2;
    const w = f.offsetWidth / scale;
    const h = f.offsetHeight / scale;
    const canvas = document.createElement('canvas');
    // small enough that the gallery can keep a good number of them
    canvas.height = Math.round(Math.min(720, h));
    canvas.width = Math.round((canvas.height * w) / h);
    canvas
      .getContext('2d')!
      .drawImage(img, (f.offsetLeft - left) / scale, (f.offsetTop - top) / scale, w, h, 0, 0, canvas.width, canvas.height);
    const shot = canvas.toDataURL('image/jpeg', 0.85);
    addPhoto(shot);
    setPhoto(shot);
  };

  if (!shown) {
    if (hidden) return null;
    // the Camera icon on the home screen, beside Sakura
    return (
      <button
        type="button"
        aria-label="Open camera"
        onClick={() => setShown(true)}
        className="absolute flex flex-col items-center active:scale-95"
        style={{ left: '32.5%', top: '10.7%', width: '17.4%' }}
      >
        <span className="flex aspect-square w-full items-center justify-center rounded-[28%] bg-black shadow-lg">
          <Camera className="h-3/5 w-3/5 text-[#ff8fb6]" strokeWidth={1.7} />
        </span>
        <span className="mt-[1cqw] text-[2.7cqw] text-white">Camera</span>
      </button>
    );
  }

  return (
    <div className="absolute inset-0 bg-black">
      <style>{`@keyframes flash { from { opacity: 1 } to { opacity: 0 } }
        @keyframes develop { from { opacity: 0; transform: scale(1.08) } }`}</style>
      <div
        ref={view}
        onPointerDown={(e) => {
          last.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={drag}
        onPointerUp={drop}
        onPointerCancel={drop}
        className="absolute inset-x-0 top-0 touch-none overflow-hidden"
        style={{ bottom: BAR }}
      >
        <img ref={picture} src={scene} alt="" draggable={false} className="h-full w-full select-none object-cover" />
        {/* its huge shadow dims everything outside it */}
        <div
          ref={frame}
          data-frame
          className="absolute cursor-move border border-white"
          style={{
            left: `${at.x * (1 - FRAME_W) * 100}%`,
            top: `${at.y * (1 - FRAME_H) * 100}%`,
            width: `${FRAME_W * 100}%`,
            height: `${FRAME_H * 100}%`,
            boxShadow: '0 0 0 200vmax rgba(0,0,0,.45)',
          }}
        >
          {[1, 2].map((i) => (
            <span key={`col${i}`} className="absolute inset-y-0 w-px bg-white/70" style={{ left: `${(i * 100) / 3}%` }} />
          ))}
          {[1, 2, 3].map((i) => (
            <span key={`row${i}`} className="absolute inset-x-0 h-px bg-white/70" style={{ top: `${i * 25}%` }} />
          ))}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black" style={{ height: BAR }}>
        <button
          type="button"
          aria-label="Take photo"
          onClick={capture}
          className="aspect-square rounded-full bg-white active:scale-90"
          style={{ width: '15%', border: '0 solid', boxShadow: '0 0 0 1.4cqw #2e2e2e' }}
        />
      </div>

      {photo && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-x-0 top-0 flex items-center justify-center bg-black/70" style={{ bottom: BAR }}>
            <img
              src={photo}
              alt="Captured photo"
              className="rounded-[2cqw] border-2 border-white shadow-2xl"
              style={{ width: '70%', animation: 'develop .35s ease-out both' }}
            />
          </div>
          <div key={photo} className="absolute inset-0 bg-white" style={{ animation: 'flash .35s ease-out both' }} />
        </div>
      )}
    </div>
  );
}
