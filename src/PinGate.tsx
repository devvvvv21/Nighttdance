import { useCallback, useEffect, useRef, useState } from 'react';
import sakura from './sakura.jpg';

// ✏️ Change your PIN here (digits only, any length)
const PIN = '1234';

// Places on the painting where petals let go of the tree, as fractions of the
// image's width and height. Change these if you change the picture.
const BLOSSOMS: Array<[number, number]> = [
  [0.08, 0.17], [0.2, 0.2], [0.3, 0.18], [0.45, 0.26], [0.52, 0.22], [0.14, 0.28],
  [0.34, 0.33], [0.5, 0.29], [0.6, 0.37], [0.1, 0.4], [0.27, 0.41], [0.52, 0.39],
  [0.4, 0.47], [0.62, 0.48], [0.18, 0.47], [0.48, 0.5], [0.66, 0.51], [0.33, 0.56],
  [0.42, 0.6], [0.14, 0.36],
];
const PETAL_COLORS = ['#f6b8c6', '#f3a9bb', '#f9ccd5', '#ee9bb1'];
const IMAGE_W = 756;
const IMAGE_H = 1344;

interface Petal {
  age: number;
  life: number;
  x: number; // position on the painting, 0..1
  y: number;
  drift: number;
  fall: number;
  swirl: number;
  spin: number;
  phase: number;
  size: number;
  color: string;
}

function newPetal(): Petal {
  const [bx, by] = BLOSSOMS[Math.floor(Math.random() * BLOSSOMS.length)];
  return {
    age: 0,
    life: 8 + Math.random() * 7,
    x: bx + (Math.random() - 0.5) * 0.08,
    y: by + (Math.random() - 0.5) * 0.04,
    drift: 0.018 + Math.random() * 0.04,
    fall: 0.028 + Math.random() * 0.035,
    swirl: 0.012 + Math.random() * 0.03,
    spin: (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 1.8),
    phase: Math.random() * Math.PI * 2,
    size: 4 + Math.random() * 4,
    color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
  };
}

function Blossoms({ gustRef }: { gustRef: React.MutableRefObject<number> }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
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

    // start with petals already in the air
    const petals = Array.from({ length: 46 }, () => {
      const p = newPetal();
      p.age = Math.random() * p.life;
      return p;
    });

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const gust = gustRef.current;
      gustRef.current = Math.max(0, gust - dt * 0.8);
      ctx.clearRect(0, 0, w, h);

      // same placement as the picture: anchored at the bottom left
      const tall = w / h <= IMAGE_W / IMAGE_H;
      const scale = tall ? h / IMAGE_H : Math.min(w / IMAGE_W, (h * 1.25) / IMAGE_H);
      const iw = IMAGE_W * scale;
      const ih = IMAGE_H * scale;

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.age += dt * (1 + gust);
        p.x += (p.drift + gust * 0.4) * dt;
        p.y += p.fall * dt * (1 + gust * 2);
        const turn = t * p.spin + p.phase;
        const x = (p.x + Math.cos(turn) * p.swirl) * iw;
        const y = h - ih + (p.y + Math.sin(turn) * p.swirl * 0.6) * ih;
        if (p.age > p.life || y > h + 12 || x > w + 12) {
          petals[i] = newPetal();
          continue;
        }
        const s = p.size;
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.age * 1.5, (p.life - p.age) * 0.7);
        ctx.translate(x, y);
        ctx.rotate(turn * 0.7);
        ctx.scale(0.3 + Math.abs(Math.cos(turn * 1.3)) * 0.7, 1); // flips as it turns
        // one long, curved sakura petal with a tiny nick at its tip
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, s * 1.25);
        ctx.bezierCurveTo(-s * 0.8, s * 0.5, -s * 0.85, -s * 0.7, -s * 0.22, -s);
        ctx.lineTo(0, -s * 0.82);
        ctx.lineTo(s * 0.22, -s);
        ctx.bezierCurveTo(s * 0.7, -s * 0.6, s * 0.55, s * 0.55, 0, s * 1.25);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214, 108, 134, 0.45)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [gustRef]);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" aria-hidden="true" />;
}

export default function PinGate({
  onCorrect,
  onUnlock,
}: {
  onCorrect: () => void;
  onUnlock: () => void;
}) {
  const [entry, setEntry] = useState('');
  const [state, setState] = useState<'idle' | 'wrong' | 'open'>('idle');
  const gustRef = useRef(0);

  const press = useCallback(
    (digit: string) => {
      if (state !== 'idle' || entry.length >= PIN.length) return;
      const next = entry + digit;
      setEntry(next);
      // start the music right on this tap, because browsers only allow it then
      if (next === PIN) onCorrect();
    },
    [state, entry, onCorrect],
  );
  const erase = useCallback(() => {
    if (state === 'idle') setEntry((e) => e.slice(0, -1));
  }, [state]);

  useEffect(() => {
    if (entry.length !== PIN.length) return;
    const id = window.setTimeout(() => {
      // wrong PIN: a gust of petals carries the entry away
      gustRef.current = 1;
      setState(entry === PIN ? 'open' : 'wrong');
    }, 250);
    return () => window.clearTimeout(id);
  }, [entry]);

  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(
      () => {
        if (state === 'open') onUnlock();
        else {
          setEntry('');
          setState('idle');
        }
      },
      state === 'open' ? 1500 : 1100,
    );
    return () => window.clearTimeout(id);
  }, [state, onUnlock]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') erase();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, erase]);

  const key =
    'h-14 w-14 rounded-full border border-white/70 bg-white/35 font-serif text-2xl text-[#8a3f5c] ' +
    'shadow-[0_4px_14px_rgba(190,80,120,0.18)] transition active:scale-90 active:bg-pink-200/80 select-none';

  return (
    <div
      role="dialog"
      aria-label="Enter PIN"
      className={`fixed inset-0 z-50 overflow-hidden touch-none transition-all duration-[1400ms] ease-in ${
        state === 'open' ? 'opacity-0 scale-110 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'linear-gradient(180deg, #dee0ed 0%, #ecebf0 20%, #f5e6e3 40%, #fbf5e9 60%, #fcf6ea 93%, #e7e0c4 100%)',
      }}
    >
      {/* the painting keeps its tree in view on every screen shape */}
      <img
        src={sakura}
        alt=""
        className="absolute bottom-0 left-0 h-full w-full object-cover object-left-bottom [@media(min-aspect-ratio:9/16)]:h-[125%] [@media(min-aspect-ratio:9/16)]:w-auto [@media(min-aspect-ratio:9/16)]:max-w-full [@media(min-aspect-ratio:9/16)]:object-contain [@media(min-aspect-ratio:9/16)]:[mask-image:linear-gradient(to_right,black_78%,transparent)]"
      />
      <Blossoms gustRef={gustRef} />
      <div className="absolute inset-0 flex items-center justify-center p-6">
        <div
          className="relative w-full max-w-[16.5rem] rounded-[2.5rem] border border-white/70 px-5 py-7 text-center backdrop-blur-[3px] shadow-[0_20px_60px_rgba(190,80,120,0.25)]"
          style={{
            background: 'linear-gradient(155deg, rgba(255,255,255,0.38), rgba(255,183,208,0.18))',
          }}
        >
          <p className="font-serif text-3xl text-[#8a3f5c]">ज़रा ठहर के…</p>
          <p className="mt-1 text-sm text-[#8a3f5c]/80">अपनी चाबी लिखो</p>

          <div
            className={`my-6 flex justify-center gap-4 transition-all duration-1000 ${
              state === 'wrong' ? 'translate-x-16 -translate-y-6 opacity-0 blur-sm' : ''
            }`}
          >
            {Array.from({ length: PIN.length }, (_, i) => (
              <span
                key={i}
                className={`h-4 w-4 rounded-tl-full rounded-br-full border border-[#d9668c] transition-all duration-300 ${
                  i < entry.length ? 'rotate-45 scale-125 bg-[#f48fb1]' : 'bg-white/40'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 justify-items-center gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} type="button" className={key} onClick={() => press(d)}>
                {d}
              </button>
            ))}
            <span />
            <button type="button" className={key} onClick={() => press('0')}>
              0
            </button>
            <button type="button" className={key} onClick={erase} aria-label="Delete">
              ⌫
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
