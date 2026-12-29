import { useEffect, useState } from 'react';
import treeSitImg from './tree-sit.webp';

// Soft pink petals drifting gently across the tree-sitting scene
const PETALS = [
  { left: '12%', delay: '0s', dur: '11s', size: 8 },
  { left: '26%', delay: '-3.5s', dur: '13.5s', size: 6.5 },
  { left: '42%', delay: '-6s', dur: '12s', size: 7.5 },
  { left: '58%', delay: '-2s', dur: '14.5s', size: 6 },
  { left: '72%', delay: '-8s', dur: '12.5s', size: 7 },
  { left: '86%', delay: '-4.5s', dur: '15s', size: 6 },
];

export default function TreeSitView({ open }: { open: boolean }) {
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
      <img
        src={treeSitImg}
        data-shot
        alt="Sitting peacefully beneath the sakura tree"
        draggable={false}
        className="h-full w-full select-none object-cover object-left-bottom"
      />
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
    </div>
  );
}
