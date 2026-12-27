import { useCallback, useEffect, useRef, useState } from 'react';

// ✏️ Change your PIN here (digits only, any length)
const PIN = '1234';

// seeded random, so the tree has the same shape on every visit
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

type Pt = [number, number];

function drawTree(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = seeded(21);
  const unit = Math.min(w, h * 0.62);
  const blooms: Array<[number, number, number]> = [];

  // a tapering, curved branch drawn as many overlapping round strokes
  const branch = (a: Pt, c: Pt, b: Pt, from: number, to: number, bloom: boolean) => {
    const at = (t: number): Pt => [
      (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
      (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
    ];
    ctx.lineCap = 'round';
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const p = at(i / steps);
      const q = at((i + 1) / steps);
      const width = from + (to - from) * (i / steps);
      ctx.strokeStyle = '#6b4a4f';
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
      // light on the upper side of the bark
      ctx.strokeStyle = 'rgba(190, 145, 140, 0.35)';
      ctx.lineWidth = width * 0.3;
      ctx.beginPath();
      ctx.moveTo(p[0] + width * 0.2, p[1] - width * 0.15);
      ctx.lineTo(q[0] + width * 0.2, q[1] - width * 0.15);
      ctx.stroke();
    }
    // bark grain on the thick wood
    if (from > unit * 0.08) {
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 90; i++) {
        const t = rnd() * 0.92;
        const width = from + (to - from) * t;
        const off = (rnd() - 0.5) * width * 0.8;
        const p = at(t);
        const q = at(t + 0.03 + rnd() * 0.05);
        ctx.strokeStyle = rnd() > 0.5 ? 'rgba(62, 38, 45, 0.45)' : 'rgba(196, 152, 146, 0.4)';
        ctx.beginPath();
        ctx.moveTo(p[0] + off, p[1]);
        ctx.lineTo(q[0] + off, q[1]);
        ctx.stroke();
      }
    }
    if (!bloom) return;
    for (let t = 0.3; t <= 1.001; t += 0.14) {
      const p = at(t);
      blooms.push([p[0], p[1], unit * (0.045 + rnd() * 0.05)]);
      const q: Pt = [p[0] + (rnd() - 0.4) * unit * 0.22, p[1] + (rnd() - 0.6) * unit * 0.18];
      ctx.strokeStyle = '#7a555a';
      ctx.lineWidth = Math.max(1, to * 0.7);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.quadraticCurveTo((p[0] + q[0]) / 2, p[1], q[0], q[1]);
      ctx.stroke();
      blooms.push([q[0], q[1], unit * (0.035 + rnd() * 0.04)]);
    }
  };

  const X = (n: number) => n * unit;
  const Y = (n: number) => n * h;
  // trunk
  branch([X(0.02), Y(1.02)], [X(0.2), Y(0.74)], [X(0.07), Y(0.48)], unit * 0.17, unit * 0.09, false);
  branch([X(0.07), Y(0.48)], [X(-0.01), Y(0.34)], [X(0.14), Y(0.22)], unit * 0.09, unit * 0.045, true);
  // main limbs
  branch([X(0.08), Y(0.5)], [X(0.3), Y(0.36)], [X(0.62), Y(0.3)], unit * 0.06, unit * 0.008, true);
  branch([X(0.07), Y(0.36)], [X(0.3), Y(0.2)], [X(0.8), Y(0.15)], unit * 0.05, unit * 0.007, true);
  branch([X(0.14), Y(0.22)], [X(0.26), Y(0.08)], [X(0.58), Y(0.05)], unit * 0.04, unit * 0.006, true);
  branch([X(0.14), Y(0.22)], [X(0.04), Y(0.1)], [X(0.18), Y(0.01)], unit * 0.035, unit * 0.006, true);
  branch([X(0.08), Y(0.64)], [X(0.2), Y(0.58)], [X(0.34), Y(0.6)], unit * 0.03, unit * 0.005, true);

  // blossom clouds: soft haze first, then small five-petal flowers
  for (const [x, y, r] of blooms) {
    const haze = ctx.createRadialGradient(x, y, 0, x, y, r * 1.5);
    haze.addColorStop(0, 'rgba(255, 196, 214, 0.55)');
    haze.addColorStop(1, 'rgba(255, 196, 214, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
  }
  const shades = ['#ffd9e4', '#ffc4d6', '#f7a8c2', '#ffe9f0', '#f293b3'];
  for (const [x, y, r] of blooms) {
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * r;
      const s = unit * (0.008 + rnd() * 0.009);
      ctx.save();
      ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
      ctx.rotate(rnd() * Math.PI);
      ctx.fillStyle = shades[Math.floor(rnd() * shades.length)];
      for (let k = 0; k < 5; k++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.75, s * 0.52, s * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#d9668c';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function Blossoms({ gustRef }: { gustRef: React.MutableRefObject<number> }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const tree = document.createElement('canvas');
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.clientWidth === w && canvas.clientHeight === h) return;
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      for (const c of [canvas, tree]) {
        c.width = w * dpr;
        c.height = h * dpr;
        c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      drawTree(tree.getContext('2d')!, w, h); // painted once, then reused
    };
    resize();
    window.addEventListener('resize', resize);

    const bits = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 2.5 + Math.random() * 4.5,
      v: 0.025 + Math.random() * 0.045,
      p: Math.random() * Math.PI * 2,
    }));

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const gust = gustRef.current;
      gustRef.current = Math.max(0, gust - dt * 0.8);

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(tree, 0, 0, w, h);

      // small petal pieces drifting down
      for (const b of bits) {
        b.y += b.v * dt * (1 + gust * 5);
        b.x += (0.015 + Math.sin(t * 0.8 + b.p) * 0.03 + gust * 0.35) * dt;
        if (b.y > 1.03 || b.x > 1.05) {
          b.x = Math.random() * 0.75;
          b.y = Math.random() * 0.35;
        }
        ctx.save();
        ctx.translate(b.x * w, b.y * h);
        ctx.rotate(t * 0.9 + b.p);
        ctx.scale(1, 0.35 + Math.abs(Math.sin(t * 1.6 + b.p)) * 0.65); // flutter
        ctx.fillStyle = b.p > 3 ? 'rgba(244, 143, 177, 0.85)' : 'rgba(255, 190, 210, 0.9)';
        ctx.beginPath();
        ctx.moveTo(0, b.s);
        ctx.bezierCurveTo(-b.s, 0, -b.s * 0.6, -b.s, 0, -b.s * 0.55);
        ctx.bezierCurveTo(b.s * 0.6, -b.s, b.s, 0, 0, b.s);
        ctx.fill();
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
      style={{ background: 'linear-gradient(170deg, #dfe4fb 0%, #fbe3ee 45%, #ffe9dc 100%)' }}
    >
      <Blossoms gustRef={gustRef} />
      <div className="absolute inset-0 flex items-center justify-center p-6">
        <div
          className="relative w-full max-w-[18rem] rounded-[2.5rem] border border-white/70 px-6 py-8 text-center backdrop-blur-md shadow-[0_20px_60px_rgba(190,80,120,0.25)]"
          style={{
            background: 'linear-gradient(155deg, rgba(255,255,255,0.45), rgba(255,183,208,0.28))',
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
