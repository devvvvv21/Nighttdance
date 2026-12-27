import { useEffect, useRef, useState } from 'react';
import { Search, Volume2 } from 'lucide-react';
import { petalShape } from '../PinGate';
import bench from './bench.webp';
import far from './far.webp';
import near from './near.webp';
import './Lookout.css';

type Phase = 'wait' | 'approach' | 'look' | 'find' | 'cross';

// A few petals drift by all the time; `rush` sends a thick swirl across the
// screen to cover the change of scene.
function Petals({ rush }: { rush: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rushRef = useRef(rush);
  rushRef.current = rush;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const colors = ['#f6b8c6', '#f3a9bb', '#f9ccd5', '#ee9bb1'];
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const make = (i: number, fast: boolean) => ({
      // the rush starts just off the left edge
      x: fast ? -Math.random() * 1.1 - 0.05 : Math.random(),
      y: Math.random() * 1.1 - 0.05,
      vx: fast ? 1 + Math.random() * 0.8 : 0.02 + Math.random() * 0.04,
      vy: fast ? -0.05 + Math.random() * 0.2 : 0.02 + Math.random() * 0.03,
      size: fast ? 7 + Math.random() * 18 : 4 + Math.random() * 4,
      spin: 1 + Math.random() * 3,
      color: colors[i % colors.length],
      fast,
    });
    const petals = Array.from({ length: 16 }, (_, i) => make(i, false));
    let rushed = false;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      if (rushRef.current && !rushed) {
        rushed = true;
        for (let i = 0; i < 260; i++) petals.push(make(i, true));
      }
      ctx.clearRect(0, 0, w, h);
      petals.forEach((p, i) => {
        p.x += p.vx * dt;
        p.y += (p.vy + Math.sin(t * 2 + i) * (p.fast ? 0.25 : 0.02)) * dt;
        if (!p.fast && (p.x > 1.05 || p.y > 1.05)) {
          p.x = Math.random() * 0.8 - 0.1;
          p.y = -0.05;
        }
        ctx.save();
        ctx.translate(p.x * w, p.y * h);
        ctx.rotate(t * p.spin + i);
        ctx.scale(0.35 + Math.abs(Math.cos(t * p.spin + i)) * 0.65, 1);
        petalShape(ctx, p.size, p.color);
        ctx.restore();
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="lookout-petals" aria-hidden="true" />;
}

export default function Lookout({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>('wait');
  const [reveal, setReveal] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);

  const look = () => {
    if (phase !== 'wait') return;
    const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms));
    const show = () => {
      setReveal(true);
      onReveal();
    };
    setPhase('approach');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('cross');
      later(100, show);
      later(1100, onDone);
      return;
    }
    later(1700, () => setPhase('look')); // the view opens and comes into focus
    later(3400, () => setPhase('find')); // closing in on the tree
    later(5800, () => setPhase('cross')); // petals sweep across
    later(6600, show); // the sakura page appears behind them
    later(8600, onDone);
  };

  return (
    <div className={`lookout ${phase} ${reveal ? 'reveal' : ''}`}>
      <div className="lookout-back" />
      <div className="lookout-stage">
        <img className="lookout-img lookout-bench" src={bench} alt="" />
        <div className="lookout-dark" />
        <img className="lookout-img lookout-far" src={far} alt="" />
        <img className="lookout-img lookout-near" src={near} alt="" />
        <button type="button" className="lookout-search" onClick={look} aria-label="दूरबीन से देखिए">
          <Search size={30} strokeWidth={3} aria-hidden="true" />
        </button>
      </div>
      <Petals rush={phase === 'cross'} />
      <p className="lookout-note">
        <Volume2 size={16} aria-hidden="true" />
        आवाज़ बढ़ाकर सुनिए
      </p>
    </div>
  );
}
