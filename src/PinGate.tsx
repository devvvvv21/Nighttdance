import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Volume2, X } from 'lucide-react';
import sakura from './sakura.webp';
import { createGateAudio, type GateAudio } from './gateAudio';
import Journey, { TRAVEL } from './Journey';
import ZoomSlider from './ZoomSlider';
import BenchView from './BenchView';
import TreeSitView from './TreeSitView';
import type { StoryPhase } from './storyMoment';
import { startFlute, stopFlute, warmFlute } from './fluteAudio';
import { getAssetUrl } from './preloadRegistry';
import {
  drawSakuraPetal,
  ensurePetalAtlas,
  petalSizeForScale,
  pickPetalVariant,
  type PetalVariant,
} from './petals';

import { ANSWER_NOTES, checkSecond, serverLock, type Answer } from './unlock';

const HOLD = 1200; // ms you must stay on a zoom step before the next one
const PIN_DELAY = 2000; // ms of quiet under the tree before the PIN appears
const TREE_SIT_DELAY = 4500; // ms after the PIN fades before "Sit under the tree" appears

// With the server lock on, the PIN is checked in Supabase and has 6 digits.
// This one is only used while the lock is not set up.
const PIN = '1234';
const PIN_LENGTH = serverLock ? 6 : PIN.length;

// Places on the painting where petals let go of the tree, as fractions of the
// image's width and height. Change these if you change the picture.
const BLOSSOMS: Array<[number, number]> = [
  [0.08, 0.17], [0.2, 0.2], [0.3, 0.18], [0.45, 0.26], [0.52, 0.22], [0.14, 0.28],
  [0.34, 0.33], [0.5, 0.29], [0.6, 0.37], [0.1, 0.4], [0.27, 0.41], [0.52, 0.39],
  [0.4, 0.47], [0.62, 0.48], [0.18, 0.47], [0.48, 0.5], [0.66, 0.51], [0.33, 0.56],
  [0.42, 0.6], [0.14, 0.36],
];
const IMAGE_W = 756;
const IMAGE_H = 1344;

// Height of the grass across the painting: [across, down] as fractions.
const GROUND: Array<[number, number]> = [
  [0, 0.865], [0.2, 0.875], [0.4, 0.9], [0.6, 0.922], [0.8, 0.935], [1.2, 0.945],
];
const MAX_RESTING = 300; // oldest petals make way for new ones after this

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
  srcSize: number; // painted petal length in source-image px (756x1344)
  variant: PetalVariant;
  depth: number; // how far down into the grass it will settle
  age: number;
}

interface Resting {
  x: number;
  y: number;
  angle: number;
  flat: number;
  srcSize: number; // painted petal length in source-image px
  variant: PetalVariant;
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
    // Matched to sakura.webp's watercolor blossom petals (~15–23 src px)
    srcSize: 15 + Math.random() * 8,
    variant: pickPetalVariant(),
    depth: Math.pow(Math.random(), 0.8),
    age: 0,
  };
}

function settle(x: number, depth: number, srcSize: number, variant: PetalVariant): Resting {
  const top = groundAt(x);
  return {
    x,
    y: top + depth * (0.995 - top),
    angle: Math.random() * Math.PI * 2,
    flat: 0.38 + Math.random() * 0.34,
    srcSize: srcSize * (0.82 + Math.random() * 0.18),
    variant,
  };
}

// Realistic botanical sakura petal rendered with PinGate's exact 3-color palette
function petalShape(
  ctx: CanvasRenderingContext2D,
  s: number,
  variant: PetalVariant,
  resting = false,
) {
  drawSakuraPetal(ctx, s, variant, 0, { resting, palette: 'pin' });
}

// Wind drawn as in animated films: a few fine streams flowing together.
// Far ones are thin, faint and slow; near ones are wider and quicker.
interface Gust {
  y: number; // height on the screen, 0..1
  depth: number; // 0 = far away, 1 = close
  length: number; // how much of the path trails behind, 0..1
  speed: number;
  wave: number;
  phase: number;
  curl: number; // radius of the loop as a part of the width, 0 for none
  at: number; // where along the path the loop sits
  head: number;
  strength: number;
  strands: Array<{ lift: number; lag: number; size: number }>;
}

function newGust(strength: number): Gust {
  const depth = Math.random();
  return {
    y: 0.14 + Math.random() * 0.68,
    depth,
    length: 0.45 + Math.random() * 0.25,
    speed: 0.16 + depth * 0.2 + strength * 0.14,
    wave: 0.02 + Math.random() * 0.025,
    phase: Math.random() * Math.PI * 2,
    curl: depth > 0.35 && Math.random() < 0.5 ? 0.04 + depth * 0.04 : 0,
    at: 0.38 + Math.random() * 0.3,
    head: 0,
    strength,
    strands: [
      { lift: 0, lag: 0, size: 1 },
      { lift: 9 + Math.random() * 8, lag: 0.07 + Math.random() * 0.06, size: 0.5 },
      { lift: -(7 + Math.random() * 8), lag: 0.12 + Math.random() * 0.08, size: 0.32 },
    ],
  };
}

function gustPoint(g: Gust, u: number, w: number, h: number, t: number): [number, number] {
  let x = (u * 1.3 - 0.15) * w;
  // two waves of different size, slowly moving, so the stream never looks stiff
  let y =
    g.y * h +
    Math.sin(u * 6.5 + g.phase - t * 1.3) * g.wave * h +
    Math.sin(u * 14 + g.phase * 2 - t * 2.1) * g.wave * h * 0.22 -
    u * h * 0.05;
  const turn = (u - g.at) / 0.2;
  if (g.curl && turn > 0 && turn < 1) {
    const a = turn * turn * (3 - 2 * turn) * Math.PI * 2;
    x += Math.sin(a) * g.curl * w;
    y -= (1 - Math.cos(a)) * g.curl * w * 0.8;
  }
  return [x, y];
}

// Each stream is one filled shape: a fine tail that swells towards the front.
function drawGust(ctx: CanvasRenderingContext2D, g: Gust, w: number, h: number, t: number) {
  const STEPS = 56;
  const fade = Math.min(1, g.head * 3, (1 + g.length - g.head) * 2.5);
  const alpha = fade * (0.4 + g.depth * 0.35 + g.strength * 0.2);
  const width = 3.5 + g.depth * 8;

  for (const strand of g.strands) {
    const head = Math.min(1, g.head - strand.lag);
    const tail = Math.max(0, g.head - strand.lag - g.length * (0.55 + strand.size * 0.45));
    if (head - tail < 0.02) continue;
    const full = g.length * (0.55 + strand.size * 0.45);
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= STEPS; i++) {
      points.push(gustPoint(g, tail + ((head - tail) * i) / STEPS, w, h, t));
    }
    const top: Array<[number, number]> = [];
    const bottom: Array<[number, number]> = [];
    points.forEach(([x, y], i) => {
      const [ax, ay] = points[Math.max(0, i - 1)];
      const [bx, by] = points[Math.min(STEPS, i + 1)];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const u = tail + ((head - tail) * i) / STEPS;
      const k = Math.min(1, Math.max(0, (u - (g.head - strand.lag - full)) / full));
      const half = (Math.sin(Math.PI * Math.pow(k, 1.7)) * width * strand.size) / 2;
      const nx = (-(by - ay) / len) * half;
      const ny = ((bx - ax) / len) * half;
      const lift = strand.lift * (0.5 + g.depth);
      top.push([x + nx, y + ny + lift]);
      bottom.push([x - nx, y - ny + lift]);
    });

    const trace = (drop: number) => {
      ctx.beginPath();
      top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + drop) : ctx.moveTo(x, y + drop)));
      for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1] + drop);
      ctx.closePath();
    };
    const shade = (rgb: string, strength: number) => {
      const grad = ctx.createLinearGradient(points[0][0], 0, points[STEPS][0] + 1, 0);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(0.65, `rgba(${rgb}, ${strength * 0.75})`);
      grad.addColorStop(1, `rgba(${rgb}, ${strength * 0.35})`);
      return grad;
    };
    // a faint warm shadow just below gives the stream body, without any glow
    trace(1.5 + g.depth * 2.5);
    ctx.fillStyle = shade('150, 112, 128', alpha * 0.27);
    ctx.fill();
    trace(0);
    ctx.fillStyle = shade('255, 255, 255', alpha);
    ctx.fill();
  }
}

function Blossoms({
  gustRef,
  sound,
  active,
}: {
  active: React.MutableRefObject<boolean>;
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
    let imgScale = 1;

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
      petalShape(pileCtx, petalSizeForScale(r.srcSize, imgScale), r.variant, true);
      pileCtx.restore();
    };
    const repaintPile = () => {
      pileCtx.clearRect(0, 0, w, h);
      resting.forEach(paintResting);
    };
    ensurePetalAtlas(() => {
      if (w > 0 && h > 0) repaintPile();
    });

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
      imgScale = tall ? h / IMAGE_H : Math.min(w / IMAGE_W, (h * 1.25) / IMAGE_H);
      iw = IMAGE_W * imgScale;
      ih = IMAGE_H * imgScale;
      repaintPile();
    };
    resize();
    window.addEventListener('resize', resize);

    // start with petals already in the air, at different heights
    const petals = Array.from({ length: 32 }, () => {
      const p = newPetal();
      // high enough that none lands the moment the screen appears
      const t = Math.random() * ((0.72 - p.y) / p.fall);
      p.x += p.drift * t;
      p.y += p.fall * t;
      p.age = 1;
      return p;
    });

    // breezes come and go; petals follow the loudness of the one playing
    const COUNT = petals.length;
    let owed = 0; // extra petals waiting to leave the tree
    const gusts: Gust[] = [];
    let gustWait = 0;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // hidden behind the binocular views: draw nothing
      if (!active.current) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const t = now / 1000;
      const gust = gustRef.current;
      gustRef.current = Math.max(0, gust - dt * 0.8);
      const breeze = sound.breeze(t);
      // stronger wind shakes more petals loose
      owed = breeze > 0.2 ? owed + breeze * 2.5 * dt : 0;
      if (owed >= 1 && petals.length < COUNT + 14) {
        petals.push(newPetal());
        owed -= 1;
      }

      // wipe the last frame, then lay down the petals already on the grass
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(pile, 0, 0, w, h);

      // wind ribbons, only while a breeze is blowing
      gustWait -= dt;
      if (!calm && breeze > 0.15 && gustWait <= 0 && gusts.length < 4) {
        gusts.push(newGust(breeze));
        gustWait = 1.5 - breeze + Math.random() * 0.7;
      }
      for (let i = gusts.length - 1; i >= 0; i--) {
        const g = gusts[i];
        g.head += g.speed * dt;
        if (g.head > 1 + g.length) gusts.splice(i, 1);
        else if (g.depth < 0.5) drawGust(ctx, g, w, h, t);
      }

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
          resting.push({ ...settle(u, p.depth, p.srcSize, p.variant), y: v });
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
        ctx.scale(0.32 + Math.abs(Math.cos(turn * 1.3)) * 0.68, 1); // flips as it turns
        petalShape(ctx, petalSizeForScale(p.srcSize, imgScale), p.variant);
        ctx.restore();
      }
      for (const g of gusts) {
        if (g.depth >= 0.5) drawGust(ctx, g, w, h, t);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [gustRef, sound, active]);

  return <canvas ref={ref} data-shot className="absolute inset-0 w-full h-full" aria-hidden="true" />;
}

export default function PinGate({
  onCorrect,
  onUnlock,
  onPhone,
  phoneTaken,
  phoneOpen = false,
  entered = true,
  onAudioReady,
  sakuraPlaying = false,
  onPauseSakura,
  treePov = false,
  fogCleared = false,
  storyPhase = 'idle',
  storyTimeRef,
  onToggleTreePov,
  onTreeSitChange,
}: {
  phoneTaken: boolean;
  phoneOpen?: boolean;
  onPhone: () => void;
  onCorrect: () => void;
  onUnlock: () => void;
  entered?: boolean;
  onAudioReady?: (ready: Promise<void>) => void;
  sakuraPlaying?: boolean;
  onPauseSakura?: () => void;
  treePov?: boolean;
  fogCleared?: boolean;
  storyPhase?: StoryPhase;
  storyTimeRef?: RefObject<number>;
  onToggleTreePov?: () => void;
  onTreeSitChange?: (sitting: boolean) => void;
}) {
  const defaultStoryTimeRef = useRef(0);
  const [entry, setEntry] = useState('');
  const [state, setState] = useState<'idle' | 'wrong' | 'open'>('idle');
  const gustRef = useRef(0);
  const [note, setNote] = useState('');
  const [sound] = useState(createGateAudio);
  const [level, setLevel] = useState(1);
  const [ready, setReady] = useState(true);
  const [visited, setVisited] = useState(false); // has reached 4x once
  const [showPin, setShowPin] = useState(false);
  const [opened, setOpened] = useState(false); // slider stays once shown
  const [sitting, setSitting] = useState(false);
  const [unlocked, setUnlocked] = useState(false); // right PIN entered; scene stays open
  const [showSitButton, setShowSitButton] = useState(false);
  const [sittingUnderTree, setSittingUnderTree] = useState(false);
  const [flutePlaying, setFlutePlaying] = useState(false);
  const [sakuraNotice, setSakuraNotice] = useState(0);
  const prevSakuraRef = useRef(sakuraPlaying);

  useEffect(() => {
    onAudioReady?.(sound.ready);
  }, [onAudioReady, sound]);

  // Wake audio & decode the flute buffer as soon as the user lifts the curtain
  useEffect(() => {
    if (!entered) return;
    sound.wake();
    warmFlute();
  }, [entered, sound]);

  // If the user starts Sakura while the flute is playing, softly fade out the flute
  useEffect(() => {
    const wasPlaying = prevSakuraRef.current;
    prevSakuraRef.current = sakuraPlaying;
    if (!wasPlaying && sakuraPlaying && flutePlaying) {
      stopFlute();
      setFlutePlaying(false);
    }
  }, [sakuraPlaying, flutePlaying]);

  useEffect(() => () => stopFlute(true), []);

  const handleToggleFlute = useCallback(() => {
    sound.wake();
    if (flutePlaying) {
      stopFlute();
      setFlutePlaying(false);
      return;
    }
    if (sakuraPlaying) {
      onPauseSakura?.();
      setSakuraNotice((n) => n + 1);
    }
    setFlutePlaying(true);
    startFlute().then((ok) => {
      if (!ok) setFlutePlaying(false);
    });
  }, [flutePlaying, sakuraPlaying, onPauseSakura, sound]);

  const handleStand = useCallback(() => {
    setSitting(false);
    if (flutePlaying) {
      stopFlute();
      setFlutePlaying(false);
    }
  }, [flutePlaying]);

  const underTree = useRef(false);
  useEffect(() => {
    underTree.current = level === 4;
    sound.wind(level === 4);
  }, [level, sound]);

  // birds sing once the user interacts with the looking glass, phone, or bench,
  // but stay quiet during the dusk/night story songs and moonlit night.
  useEffect(() => {
    const quietNight =
      storyPhase === 'playing' || storyPhase === 'playing_next' || storyPhase === 'done';
    sound.birds(!quietNight && (level > 1 || phoneTaken || sitting));
  }, [level, phoneTaken, sitting, storyPhase, sound]);

  const go = useCallback(
    (next: number) => {
      if (!ready || state !== 'idle' || Math.abs(next - level) !== 1) return;
      sound.wake();
      sound.lens(next > level, TRAVEL / 1000);
      setReady(false);
      setShowPin(false);
      setEntry('');
      setLevel(next);
      setOpened(true);
    },
    [ready, state, level, sound],
  );

  useEffect(() => {
    const unlock = window.setTimeout(() => setReady(true), TRAVEL + HOLD);
    if (level !== 4 || unlocked) return () => window.clearTimeout(unlock);
    setVisited(true);
    const pin = window.setTimeout(() => setShowPin(true), TRAVEL + PIN_DELAY);
    return () => {
      window.clearTimeout(unlock);
      window.clearTimeout(pin);
    };
  }, [level, unlocked]);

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
      if (!showPin || unlocked || state !== 'idle' || entry.length >= PIN_LENGTH) return;
      const next = entry + digit;
      setEntry(next);
      sound.wake();
      sound.key(Number(digit));
      // start the music right on this tap, because browsers only allow it then
      if (!serverLock && next === PIN) onCorrect();
    },
    [showPin, unlocked, state, entry, onCorrect, sound],
  );
  const erase = useCallback(() => {
    // a full entry is already being checked
    if (state === 'idle' && !unlocked && entry.length < PIN_LENGTH) setEntry((e) => e.slice(0, -1));
  }, [state, unlocked, entry]);

  useEffect(() => {
    if (entry.length !== PIN_LENGTH || unlocked) return;
    let live = true;
    const id = window.setTimeout(async () => {
      setNote('');
      const answer: Answer = serverLock ? await checkSecond(entry) : entry === PIN ? 'ok' : 'wrong';
      if (!live) return;
      if (answer !== 'ok' && answer !== 'wrong') setNote(ANSWER_NOTES[answer]);
      // wrong PIN: a gust of petals carries the entry away
      gustRef.current = 1;
      setState(answer === 'ok' ? 'open' : 'wrong');
      if (answer === 'ok') sound.right();
      else sound.wrong();
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [entry, unlocked, sound]);

  useEffect(() => {
    if (state === 'idle') return;
    if (state === 'open') {
      // Keep the scene exactly the same — only fade out the PIN box
      setShowPin(false);
      setUnlocked(true);
      onUnlock();
      return;
    }
    const id = window.setTimeout(() => {
      setEntry('');
      setState('idle');
    }, 1100);
    return () => window.clearTimeout(id);
  }, [state, onUnlock]);

  // After 4.5s under the tree following unlock, gently reveal the sit button
  useEffect(() => {
    if (!unlocked || level !== 4 || sittingUnderTree) {
      setShowSitButton(false);
      return;
    }
    const id = window.setTimeout(() => setShowSitButton(true), TREE_SIT_DELAY);
    return () => window.clearTimeout(id);
  }, [unlocked, level, sittingUnderTree]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') erase();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, erase]);

  const key =
    'h-14 w-14 rounded-full border border-white/50 bg-gradient-to-b from-white/50 to-white/15 font-serif text-[1.7rem] font-light text-[#7a3350] ' +
    'transition duration-300 hover:border-white active:scale-95 active:bg-pink-200/70 select-none';

  return (
    <div
      role="dialog"
      aria-label="Enter PIN"
      data-shot="gate"
      className="fixed inset-0 z-50 overflow-hidden touch-none opacity-100"
      style={{
        background:
          'linear-gradient(180deg, #dee0ed 0%, #ecebf0 20%, #f5e6e3 40%, #fbf5e9 60%, #fcf6ea 93%, #e7e0c4 100%)',
      }}
    >
      {/* the painting keeps its tree in view on every screen shape */}
      <div
        className={`absolute inset-0 transition-transform duration-[1600ms] ease-out ${
          level === 4 ? 'scale-100' : 'scale-[1.18]'
        }`}
      >
        <img
          ref={imgRef}
          data-shot
          src={getAssetUrl(sakura)}
          alt=""
          onLoad={() => setPainted(true)}
          onError={() => setPainted(true)}
          style={{ opacity: painted ? 1 : 0 }}
          className="transition-opacity duration-500 absolute bottom-0 left-0 h-full w-full object-cover object-left-bottom [@media(min-aspect-ratio:9/16)]:h-[125%] [@media(min-aspect-ratio:9/16)]:w-auto [@media(min-aspect-ratio:9/16)]:max-w-full [@media(min-aspect-ratio:9/16)]:object-contain [@media(min-aspect-ratio:9/16)]:[mask-image:linear-gradient(to_right,black_78%,transparent)]"
        />
      </div>
      {painted && visited && <Blossoms gustRef={gustRef} sound={sound} active={underTree} />}
      <Journey
        level={level}
        onLook={() => go(2)}
        onPhone={() => {
          sound.wake();
          sound.birds(true);
          onPhone();
        }}
        onSit={() => {
          sound.wake();
          sound.birds(true);
          setSitting(true);
        }}
        sitting={sitting}
        phoneTaken={phoneTaken}
        phoneOpen={phoneOpen}
      />
      <BenchView
        open={sitting}
        flutePlaying={flutePlaying}
        sakuraNotice={sakuraNotice}
        onStand={handleStand}
        onToggleFlute={handleToggleFlute}
      />
      <TreeSitView
        open={sittingUnderTree}
        pov={treePov}
        fogCleared={fogCleared}
        storyPhase={storyPhase}
        storyTimeRef={storyTimeRef ?? defaultStoryTimeRef}
        onTogglePov={() => onToggleTreePov?.()}
      />
      {opened && !sitting && !sittingUnderTree && (
        <ZoomSlider level={level} ready={ready} onStep={go} />
      )}
      {entered && !sitting && !sittingUnderTree && (
        <p className="pointer-events-none absolute left-1/2 top-[max(1.25rem,env(safe-area-inset-top))] z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-white/70 bg-white/40 px-4 py-2 text-sm text-[#8a3f5c] shadow-[0_4px_14px_rgba(190,80,120,0.18)] backdrop-blur">
          <Volume2 size={16} aria-hidden="true" />
          आवाज़ बढ़ाकर सुनिए
        </p>
      )}
      {unlocked && level === 4 && !sittingUnderTree && (
        <button
          type="button"
          onClick={() => {
            sound.wake();
            sound.birds(true);
            setSittingUnderTree(true);
            onTreeSitChange?.(true);
          }}
          aria-label="Sit under the tree"
          className={`absolute bottom-[16%] left-[22%] z-30 flex items-center gap-3 whitespace-nowrap rounded-full border border-white/70 py-1.5 pl-1.5 pr-6 text-[#6d2a45] shadow-[0_14px_34px_rgba(150,55,95,0.32),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md transition-all duration-[1200ms] ease-out active:scale-95 ${
            showSitButton
              ? 'visible translate-y-0 opacity-100'
              : 'pointer-events-none invisible translate-y-3 opacity-0'
          }`}
          style={{ background: 'linear-gradient(135deg, rgba(255,250,251,0.86) 0%, rgba(255,218,231,0.74) 55%, rgba(249,184,208,0.7) 100%)' }}
        >
          <style>{'@keyframes sitHalo { 0% { transform: scale(1); opacity: .7 } 70%, 100% { transform: scale(1.09, 1.32); opacity: 0 } }'}</style>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-white/90"
            style={{ animation: 'sitHalo 2.8s ease-out infinite' }}
          />
          {/* a single blossom from the tree */}
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-gradient-to-b from-[#f59bbb] to-[#d9608b] shadow-[0_4px_10px_rgba(160,50,95,0.35),inset_0_1px_0_rgba(255,255,255,0.5)]"
          >
            <svg viewBox="-12 -12 24 24" className="h-6 w-6">
              {[0, 72, 144, 216, 288].map((turn) => (
                <path
                  key={turn}
                  transform={`rotate(${turn})`}
                  d="M0 -1C-3.2 -3 -5.2 -7.4 -2.6 -9.6L0 -8L2.6 -9.6C5.2 -7.4 3.2 -3 0 -1Z"
                  fill="#fff4f8"
                />
              ))}
              <circle r="1.9" fill="#f6c36b" />
            </svg>
          </span>
          <span className="font-serif text-[1.02rem] italic tracking-wide">Sit under the tree</span>
        </button>
      )}
      <div
        className={`absolute inset-0 z-20 flex items-center justify-center p-6 [@media(max-height:600px)]:pt-16 transition-all ease-out ${
          showPin
            ? 'visible translate-y-0 opacity-100 blur-0 duration-[1800ms]'
            : 'pointer-events-none invisible translate-y-4 opacity-0 blur-sm duration-[1400ms]'
        }`}
      >
        <div
          className="relative w-full max-w-[16.5rem] rounded-[2.5rem] border border-white/70 px-5 py-7 [@media(max-height:600px)]:shrink-0 [@media(max-height:600px)]:scale-[0.82] text-center backdrop-blur-[3px] shadow-[0_20px_60px_rgba(190,80,120,0.25)]"
          style={{
            background: 'linear-gradient(155deg, rgba(255,255,255,0.38), rgba(255,183,208,0.18))',
          }}
        >
          <p className="font-serif text-3xl text-[#8a3f5c]">ज़रा ठहर के…</p>
          <p className="mt-1 text-sm text-[#8a3f5c]/80">{note || 'अपनी चाबी लिखो'}</p>

          <div
            className={`my-6 flex justify-center gap-4 transition-all duration-1000 ${
              state === 'wrong' ? 'translate-x-16 -translate-y-6 opacity-0 blur-sm' : ''
            }`}
          >
            {Array.from({ length: PIN_LENGTH }, (_, i) => (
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
            <button
              type="button"
              onClick={erase}
              aria-label="Delete"
              className={`flex h-14 w-14 items-center justify-center rounded-full text-[#8a3f5c] transition-all duration-500 hover:bg-white/30 active:scale-90 ${
                entry.length ? 'opacity-90' : 'opacity-30'
              }`}
            >
              <X size={22} strokeWidth={1.25} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
