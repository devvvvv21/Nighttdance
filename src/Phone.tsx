import { useEffect, useState } from 'react';
import { ArrowLeft, Smartphone } from 'lucide-react';
import phoneImg from './phone.webp';

const BOOT = 4800; // ms the welcome stays before the home screen

export default function Phone({
  powered, // once on, it stays on
  open,
  onOpen,
  onClose,
}: {
  powered: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const [home, setHome] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!powered) return;
    const boot = window.setTimeout(() => setHome(true), BOOT);
    const clock = window.setInterval(() => setNow(new Date()), 10000);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(clock);
    };
  }, [powered]);

  if (!powered) return null;

  return (
    <>
      <style>{`@keyframes hello { 0% { opacity: 0; transform: scale(.94) } 35%, 75% { opacity: 1; transform: none } 100% { opacity: 0 } }`}</style>
      <div
        className={`fixed inset-0 z-[60] touch-none bg-black/40 backdrop-blur-sm transition-all duration-700 ${
          open ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
        onClick={onClose}
      >
        <button
          type="button"
          aria-label="Back"
          onClick={onClose}
          className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-white/25 text-white shadow-lg backdrop-blur-xl active:scale-90"
        >
          <ArrowLeft size={20} strokeWidth={1.6} />
        </button>
        <div
          role="dialog"
          aria-label="Phone"
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-0 left-1/2 aspect-[941/1672] w-[min(100vw,56.25vh)] -translate-x-1/2 transition-transform duration-700 ease-out ${
            open ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <img src={phoneImg} alt="" className="h-full w-full select-none" draggable={false} />
          {/* the screen, placed over the black glass of the picture */}
          <div className="absolute left-[19.9%] top-[18.5%] h-[72.9%] w-[60.7%] overflow-hidden rounded-[8%/4%] bg-black">
            {home ? (
              <div className="h-full w-full bg-gradient-to-b from-[#8ea2e0] via-[#e8a8c4] to-[#f7d5b5] pt-[22%] text-center text-white transition-opacity duration-1000">
                <p className="font-serif text-6xl font-light">
                  {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                </p>
                <p className="mt-1 text-sm">
                  {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center">
                <p
                  className="font-serif text-4xl font-light tracking-wide text-white [text-shadow:0_0_12px_#fff,0_0_32px_#f48fb1]"
                  style={{ animation: `hello ${BOOT}ms ease-in-out both` }}
                >
                  Welcome
                </p>
              </div>
            )}
          </div>
          {/* front camera */}
          <span className="absolute left-[50%] top-[20.2%] h-[1.6%] -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full bg-[#10131f] ring-1 ring-white/20" />
          {/* the back arrow drawn on the side button */}
          <button
            type="button"
            aria-label="Put the phone away"
            onClick={onClose}
            className="absolute left-[78%] top-[35.5%] h-[9%] w-[10%]"
          />
        </div>
      </div>
      {!open && (
        <button
          type="button"
          aria-label="Open phone"
          onClick={onOpen}
          className="fixed bottom-6 left-4 z-[55] flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-white/30 text-[#8a3f5c] shadow-lg backdrop-blur-xl active:scale-90"
        >
          <Smartphone size={19} strokeWidth={1.6} />
        </button>
      )}
    </>
  );
}
