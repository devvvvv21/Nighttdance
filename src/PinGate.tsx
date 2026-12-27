import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import sakura from './sakura.webp';
import { createGateAudio, type GateAudio } from './gateAudio';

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

// Height of the grass across the painting: [across, down] as fractions.
const GROUND: Array<[number, number]> = [
  [0, 0.865], [0.2, 0.875], [0.4, 0.9], [0.6, 0.922], [0.8, 0.935], [1.2, 0.945],
];
const MAX_RESTING = 450; // oldest petals make way for new ones after this

function groundAt(x: number) {
  const i = GROUND.findIndex(([gx]) => gx >= x);
  if (i <= 0) return i === 0 ? GROUND[0][1] : GROUND[GROUND.length - 1][1];
  const [ax, ay] = GROUND[i - 1];
  const [bx, by] = GROUND[i];
  return ay + ((x - ax) / (bx - ax)) * (by - ay);
}

interface Petal {
  x: number; // position on the painting, 0..1
  y: number;
  drift: number;
  fall: number;
  swirl: number;
  spin: number;
  phase: number;
  size: number;
  color: string;
  depth: number; // how far down into the grass it will settle
  age: number;
}

interface Resting {
  x: number;
  y: number;
  angle: number;
  flat: number;
  size: number;
  color: string;
}

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function newPetal(): Petal {
  const [bx, by] = pick(BLOSSOMS);
  return {
    x: bx + (Math.random() - 0.5) * 0.08,
    y: by + (Math.random() - 0.5) * 0.04,
    // some drop almost straight down, others ride the breeze far across
    drift: -0.012 + Math.pow(Math.random(), 1.6) * 0.075,
    fall: 0.035 + Math.random() * 0.05,
    swirl: 0.012 + Math.random() * 0.035,
    spin: (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 1.8),
    phase: Math.random() * Math.PI * 2,
    size: 4 + Math.random() * 4,
    color: pick(PETAL_COLORS),
    depth: Math.pow(Math.random(), 0.8),
    age: 0,
  };
}

function settle(x: number, depth: number, size: number, color: string): Resting {
  const top = groundAt(x);
  return {
    x,
    y: top + depth * (0.995 - top),
    angle: Math.random() * Math.PI * 2,
    flat: 0.35 + Math.random() * 0.35,
    size: size * (0.8 + Math.random() * 0.2),
    color,
  };
}

// one long, curved sakura petal with a tiny nick at its tip
function petalShape(ctx: CanvasRenderingContext2D, s: number, color: string) {
  ctx.fillStyle = color;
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
}

function Blossoms({
  gustRef,
  sound,
}: {
  gustRef: React.MutableRefObject<number>;
  sound: GateAudio;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let iw = 0;
    let ih = 0;

    // the grass starts clean; petals gather only as they land
    const resting: Resting[] = [];
    // resting petals are painted on their own layer, only when something lands
    const pile = document.createElement('canvas');
    const pileCtx = pile.getContext('2d')!;

    const paintResting = (r: Resting) => {
      pileCtx.save();
      pileCtx.translate(r.x * iw, h - ih + r.y * ih);
      pileCtx.scale(1, r.flat); // lying flat on the ground
      pileCtx.rotate(r.angle);
      petalShape(pileCtx, r.size, r.color);
      pileCtx.restore();
    };
    const repaintPile = () => {
      pileCtx.clearRect(0, 0, w, h);
      resting.forEach(paintResting);
    };

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      for (const c of [canvas, pile]) {
        c.width = w * dpr;
        c.height = h * dpr;
        c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // same placement as the picture: anchored at the bottom left
      const tall = w / h <= IMAGE_W / IMAGE_H;
      const scale = tall ? h / IMAGE_H : Math.min(w / IMAGE_W, (h * 1.25) / IMAGE_H);
      iw = IMAGE_W * scale;
      ih = IMAGE_H * scale;
      repaintPile();
    };
    resize();
    window.addEventListener('resize', resize);

    // start with petals already in the air, at different heights
    const petals = Array.from({ length: 55 }, () => {
      const p = newPetal();
      // high enough that none lands the moment the screen appears
      const t = Math.random() * ((0.72 - p.y) / p.fall);
      p.x += p.drift * t;
      p.y += p.fall * t;
      p.age = 1;
      return p;
    });

    // a slow breeze that comes and goes; petals and sound share its strength
    const COUNT = petals.length;
    let gustStart = performance.now() / 1000 + 1.5;
    let gustLength = 4;
    let gustPeak = 0.8;
    let toRelease = 14;

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const gust = gustRef.current;
      gustRef.current = Math.max(0, gust - dt * 0.8);
      if (t > gustStart + gustLength) {
        // calm for 3 to 6 seconds before the next one
        gustStart = t + 3 + Math.random() * 3;
        gustLength = 3.5 + Math.random() * 2;
        gustPeak = 0.6 + Math.random() * 0.4;
        toRelease = 14;
      }
      const phase = (t - gustStart) / gustLength;
      const breeze = phase > 0 && phase < 1 ? gustPeak * Math.sin(phase * Math.PI) ** 2 : 0;
      sound.setWind(breeze);
      // a few extra petals let go while the breeze rises
      if (toRelease > 0 && breeze > 0.2 && Math.random() < dt * 9) {
        petals.push(newPetal());
        toRelease--;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(pile, 0, 0, w, h);

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.age += dt;
        // the breeze swells and drops, differently for each petal
        p.x += (p.drift + Math.sin(t * 0.6 + p.phase) * 0.02 + breeze * (0.07 + p.fall * 0.5) + gust * 0.4) * dt;
        p.y += p.fall * dt * (1 - breeze * 0.35 + gust * 2);
        const turn = t * p.spin + p.phase;
        const u = p.x + Math.cos(turn) * p.swirl;
        const v = p.y + Math.sin(turn) * p.swirl * 0.6;
        const top = groundAt(u);

        if (v >= top + p.depth * (0.995 - top)) {
          // touched down: it stays here
          resting.push({ ...settle(u, p.depth, p.size, p.color), y: v });
          if (resting.length > MAX_RESTING) {
            resting.shift();
            repaintPile();
          } else {
            paintResting(resting[resting.length - 1]);
          }
          if (petals.length > COUNT) petals.splice(i--, 1);
          else petals[i] = newPetal();
          continue;
        }
        const x = u * iw;
        if (x > w + 12 || x < -12) {
          if (petals.length > COUNT) petals.splice(i--, 1);
          else petals[i] = newPetal();
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.age * 1.5);
        ctx.translate(x, h - ih + v * ih);
        ctx.rotate(turn * 0.7);
        ctx.scale(0.3 + Math.abs(Math.cos(turn * 1.3)) * 0.7, 1); // flips as it turns
        petalShape(ctx, p.size, p.color);
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [gustRef, sound]);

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
  const [sound] = useState(createGateAudio);

  // the first tap or key press anywhere starts the breeze and birds
  useEffect(() => {
    const events = ['pointerup', 'touchend', 'click', 'keydown'];
    const wake = () => sound.wake();
    events.forEach((e) => window.addEventListener(e, wake, true));
    return () => {
      events.forEach((e) => window.removeEventListener(e, wake, true));
      sound.close();
    };
  }, [sound]);
  // petals wait for the painting, so they never fall from an empty sky
  const [painted, setPainted] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (imgRef.current?.complete) setPainted(true);
  }, []);

  const press = useCallback(
    (digit: string) => {
      if (state !== 'idle' || entry.length >= PIN.length) return;
      const next = entry + digit;
      setEntry(next);
      sound.wake();
      sound.key(Number(digit));
      // start the music right on this tap, because browsers only allow it then
      if (next === PIN) onCorrect();
    },
    [state, entry, onCorrect, sound],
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
      if (entry === PIN) sound.right();
      else sound.wrong();
    }, 250);
    return () => window.clearTimeout(id);
  }, [entry, sound]);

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
        ref={imgRef}
        src={sakura}
        alt=""
        onLoad={() => setPainted(true)}
        onError={() => setPainted(true)}
        style={{ opacity: painted ? 1 : 0 }}
        className="transition-opacity duration-500 absolute bottom-0 left-0 h-full w-full object-cover object-left-bottom [@media(min-aspect-ratio:9/16)]:h-[125%] [@media(min-aspect-ratio:9/16)]:w-auto [@media(min-aspect-ratio:9/16)]:max-w-full [@media(min-aspect-ratio:9/16)]:object-contain [@media(min-aspect-ratio:9/16)]:[mask-image:linear-gradient(to_right,black_78%,transparent)]"
      />
      {painted && <Blossoms gustRef={gustRef} sound={sound} />}
      <p className="pointer-events-none absolute left-1/2 top-[max(1.25rem,env(safe-area-inset-top))] z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-white/70 bg-white/40 px-4 py-2 text-sm text-[#8a3f5c] shadow-[0_4px_14px_rgba(190,80,120,0.18)] backdrop-blur">
        <Volume2 size={16} aria-hidden="true" />
        आवाज़ बढ़ाकर सुनिए
      </p>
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
