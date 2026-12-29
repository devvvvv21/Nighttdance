import { useEffect, useState } from 'react';
import { Eye, User } from 'lucide-react';
import treeSitImg from './tree-sit.webp';
import treePovFog from './tree-pov-fog.webp';
import treePovClear from './tree-pov-clear.webp';

// Soft pink petals drifting gently across the tree-sitting scene
const PETALS = [
  { left: '12%', delay: '0s', dur: '11s', size: 8 },
  { left: '26%', delay: '-3.5s', dur: '13.5s', size: 6.5 },
  { left: '42%', delay: '-6s', dur: '12s', size: 7.5 },
  { left: '58%', delay: '-2s', dur: '14.5s', size: 6 },
  { left: '72%', delay: '-8s', dur: '12.5s', size: 7 },
  { left: '86%', delay: '-4.5s', dur: '15s', size: 6 },
];

export default function TreeSitView({
  open,
  pov,
  fogCleared,
  onTogglePov,
}: {
  open: boolean;
  pov: boolean;
  fogCleared: boolean;
  onTogglePov: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
    const id = window.setTimeout(() => setMounted(false), 1200);
    return () => window.clearTimeout(id);
  }, [open]);

  // Preload POV images smoothly once the tree-sit scene mounts
  useEffect(() => {
    if (!open) return;
    new Image().src = treePovFog;
    new Image().src = treePovClear;
  }, [open]);

  if (!mounted) return null;

  return (
    <div
      data-shot="tree-sit"
      className={`fixed inset-0 z-30 overflow-hidden bg-[#f5e6e3] transition-opacity duration-[1400ms] ease-out ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <style>{`
        @keyframes treeSitPetal {
          0% { transform: translate3d(0, -8vh, 0) rotate(0deg); opacity: 0; }
          12% { opacity: 0.78; }
          88% { opacity: 0.62; }
          100% { transform: translate3d(52px, 108vh, 0) rotate(240deg); opacity: 0; }
        }
      `}</style>

      {/* Back view under the sakura tree */}
      <img
        src={treeSitImg}
        data-shot
        alt="Sitting peacefully beneath the sakura tree"
        draggable={false}
        className={`absolute inset-0 h-full w-full select-none object-cover object-left-bottom transition-opacity duration-[900ms] ease-in-out ${
          pov ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {/* POV (close look): clear sunset lake underneath, foggy layer fading out when the lyric enters */}
      <div
        className={`absolute inset-0 transition-opacity duration-[900ms] ease-in-out ${
          pov ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <img
          src={treePovClear}
          data-shot
          alt="Looking out at the sunset lake from beneath the sakura tree"
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover object-bottom"
        />
        <img
          src={treePovFog}
          data-shot
          alt=""
          aria-hidden="true"
          draggable={false}
          className={`absolute inset-0 h-full w-full select-none object-cover object-bottom transition-opacity duration-[9000ms] ease-in-out ${
            fogCleared ? 'opacity-0' : 'opacity-100'
          }`}
        />
      </div>

      {/* Gentle falling petals */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {PETALS.map((p, i) => (
          <span
            key={i}
            className="absolute -top-6 rounded-tl-full rounded-br-full bg-[#f6b8c6]"
            style={{
              left: p.left,
              width: p.size,
              height: p.size * 1.45,
              animation: `treeSitPetal ${p.dur} linear ${p.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Small button to toggle between Back view and POV (close look) */}
      <button
        type="button"
        onClick={onTogglePov}
        aria-label={pov ? 'Switch to back view' : 'Switch to POV'}
        className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-4 z-40 flex items-center gap-2 rounded-full border border-white/75 bg-white/45 px-4 py-2 text-xs font-medium text-[#7a3350] shadow-[0_8px_24px_rgba(120,60,90,0.22)] backdrop-blur-md transition active:scale-95"
      >
        {pov ? (
          <>
            <User size={15} strokeWidth={1.8} aria-hidden="true" />
            Back view
          </>
        ) : (
          <>
            <Eye size={15} strokeWidth={1.8} aria-hidden="true" />
            POV
          </>
        )}
      </button>
    </div>
  );
}
