// Sounds for the entry screen: recorded breezes and a koel, plus keypad chimes,
// the wrong-PIN whoosh and the right-PIN shimmer made in the browser.
import koelCall from './birds/koel.mp3';
import chirping from './birds/chirping.mp3';
import softWind from './wind/storegraphic-soft-wind-477404.mp3';
import windGust from './wind/dragon-studio-wind-gust-386158.mp3';
import cemeteryWind from './wind/dragon-studio-cemetery-wind-467488.mp3';
import winterWind from './wind/dragon-studio-winter-wind-402331.mp3';
import harshWind from './wind/dragon-studio-harsh-wind-515272.mp3';
import { duckable } from './duck';

// strength: how hard the petals are pushed (0 to 1)
// volume: evens out the recordings, which are very different in loudness
// seconds: length, used for the silent breeze before the first tap
const BREEZES = [
  { url: softWind, strength: 0.4, volume: 1.1, seconds: 8 },
  { url: windGust, strength: 0.55, volume: 2.5, seconds: 5.2 },
  { url: cemeteryWind, strength: 0.75, volume: 0.5, seconds: 12.6 },
  { url: winterWind, strength: 0.7, volume: 0.6, seconds: 19 },
  { url: harshWind, strength: 0.9, volume: 0.5, seconds: 13.4 },
];
// first breeze under the tree: a new random wait on every visit to 4x
const ARRIVAL = 1.4; // seconds the 3x to 4x zoom takes
const FIRST_MIN = 6;
const FIRST_MAX = 12;
const STEP = 0.1; // seconds between loudness readings

// short pieces of the koel recording: [starts at, lasts], in seconds
const KOEL_PHRASES = [
  [3.1, 3.1], // two soft calls
  [5.1, 3.1], // two more
  [7.1, 4.5], // three, a little brighter
];
const KOEL_VOLUME = 0.12; // very soft, so it sounds far away
// quiet seconds between wind gusts
const CALM_MIN = 15;
const CALM_MAX = 25;
// quiet seconds after one koel phrase before the next may start
const KOEL_MIN = 8;
const KOEL_MAX = 16;
const BIRD_VOLUME = 0.12;
const BIRD_GAP = 3.5; // seconds of quiet before the chirping plays again

// how loud a recording is at each moment (0 to 1), so petals can follow it
function shapeOf(buf: AudioBuffer) {
  const data = buf.getChannelData(0);
  const size = Math.floor(buf.sampleRate * STEP);
  const raw: number[] = [];
  for (let i = 0; i < data.length; i += size) {
    let sum = 0;
    const end = Math.min(data.length, i + size);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    raw.push(Math.sqrt(sum / (end - i)));
  }
  // average over about a second, so petals glide instead of jerking
  const smooth = raw.map((_, i) => {
    const near = raw.slice(Math.max(0, i - 5), i + 6);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
  const top = Math.max(...smooth) || 1;
  return smooth.map((v) => v / top);
}

// a pentatonic scale, so any PIN sounds like a small tune (keys 0 to 9)
const NOTES = [1318.5, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];

export function createGateAudio() {
  let ctx: AudioContext | null = null;
  let out: GainNode;
  let ambientOut: GainNode;
  let echo: GainNode;
  let noise: AudioBuffer;
  let koelAt = 0; // when the koel may next call
  let koelCount = 0;
  let koelGain: GainNode | null = null;
  let koelBuffer: AudioBuffer | undefined;
  let lastKey = -10;
  let windOn = false; // only under the tree (4x)
  let windNow: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  let birdsOn = false;
  let birdBuffer: AudioBuffer | undefined;
  let birdNow: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  let birdTimer = 0;
  const birdFile = fetch(chirping)
    .then((r) => r.arrayBuffer())
    .catch(() => null);
  const koelFile = fetch(koelCall)
    .then((r) => r.arrayBuffer())
    .catch(() => null);

  // fetch the recordings straight away, so they are ready by the first tap
  const files = BREEZES.map((b) =>
    fetch(b.url)
      .then((r) => r.arrayBuffer())
      .catch(() => null),
  );
  const clips: Array<{ buffer: AudioBuffer; shape: number[] } | undefined> = [];
  let bag: number[] = [];
  let previous = -1;
  let current: { index: number; start: number; live: boolean } | null = null;
  let nextAt = 0;

  // every recording plays once, in random order, before any repeats
  const draw = () => {
    if (!bag.length) {
      bag = BREEZES.map((_, i) => i).sort(() => Math.random() - 0.5);
      if (bag[bag.length - 1] === previous) bag.unshift(bag.pop()!);
    }
    previous = bag.pop()!;
    return previous;
  };

  // plain noise, for the wrong-PIN whoosh
  const makeNoise = (c: AudioContext) => {
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.1 * (Math.random() * 2 - 1)) / 1.1;
      data[i] = last * 2.5;
    }
    return buf;
  };

  const makeRoom = (c: AudioContext) => {
    const len = Math.floor(c.sampleRate * 2.2);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  };

  // one note with a soft start and a long natural fade
  const tone = (
    freq: number,
    at: number,
    length: number,
    level: number,
    wet = 0.5,
    pan = 0,
    slideTo?: number,
  ) => {
    const c = ctx!;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const side = c.createStereoPanner();
    const send = c.createGain();
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    side.pan.value = pan;
    send.gain.value = wet;
    osc.connect(gain).connect(side);
    side.connect(out);
    side.connect(send).connect(echo);
    osc.start(at);
    osc.stop(at + length + 0.05);
  };

  // a wind-chime strike: one note plus two faint bell-like overtones
  const bell = (freq: number, at: number, level: number, pan = 0) => {
    tone(freq, at, 1.8, level, 0.6, pan);
    tone(freq * 2.76, at, 0.7, level * 0.22, 0.6, pan);
  };

  // one short phrase from a distant tree, with echo, to the left or right
  const koel = () => {
    const c = ctx!;
    const [from, length] = KOEL_PHRASES[koelCount % KOEL_PHRASES.length];
    const t = c.currentTime + 0.05;
    const src = c.createBufferSource();
    const gain = c.createGain();
    const side = c.createStereoPanner();
    const send = c.createGain();
    src.buffer = koelBuffer!;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(KOEL_VOLUME, t + 0.25);
    gain.gain.setValueAtTime(KOEL_VOLUME, t + length - 0.5);
    gain.gain.linearRampToValueAtTime(0, t + length);
    side.pan.value = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.35);
    send.gain.value = 0.6;
    src.connect(gain).connect(side);
    side.connect(ambientOut);
    side.connect(send).connect(echo);
    src.start(t, from, length);
    koelGain = gain;
    koelCount++;
  };

  // only in the calm between breezes, and never while a PIN is being typed
  const maybeKoel = (now: number, calmLeft: number) => {
    if (!koelBuffer) return;
    const t = ctx!.currentTime;
    const length = KOEL_PHRASES[koelCount % KOEL_PHRASES.length][1];
    if (now < koelAt || calmLeft < length + 0.5 || t - lastKey < 4) return;
    koel();
    koelAt = now + length + KOEL_MIN + Math.random() * (KOEL_MAX - KOEL_MIN);
  };

  const playBirds = () => {
    if (!birdsOn) return;
    // not loaded yet: look again shortly
    if (!ctx || !birdBuffer) {
      birdTimer = window.setTimeout(playBirds, 200);
      return;
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = birdBuffer;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(BIRD_VOLUME, ctx.currentTime + 0.6);
    src.connect(gain).connect(out);
    src.onended = () => {
      if (birdsOn) birdTimer = window.setTimeout(playBirds, BIRD_GAP * 1000);
    };
    src.start();
    birdNow = { src, gain };
  };

  const setBirds = (on: boolean) => {
    if (on === birdsOn) return;
    birdsOn = on;
    window.clearTimeout(birdTimer);
    if (on) return playBirds();
    if (ctx && birdNow) {
      birdNow.src.onended = null;
      birdNow.gain.gain.cancelScheduledValues(ctx.currentTime);
      birdNow.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      birdNow.src.stop(ctx.currentTime + 1);
    }
    birdNow = null;
  };

  const build = () => {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new AC();
    ctx = c;
    const limiter = c.createDynamicsCompressor();
    // only catch real peaks; the default settings squeeze every sound
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.25;
    limiter.connect(c.destination);
    out = c.createGain();
    out.gain.setValueAtTime(0, c.currentTime);
    out.gain.linearRampToValueAtTime(1, c.currentTime + 0.4);
    out.connect(limiter);
    ambientOut = duckable(c, out);
    echo = c.createGain();
    const room = c.createConvolver();
    room.buffer = makeRoom(c);
    const roomLevel = c.createGain();
    roomLevel.gain.value = 0.35;
    const damp = c.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2800;
    echo.connect(damp).connect(room).connect(roomLevel).connect(ambientOut);

    noise = makeNoise(c);
    files.forEach((file, i) => {
      file
        .then((bytes) => {
          if (!bytes) return;
          // the callback form also works on older iPhones
          c.decodeAudioData(bytes.slice(0), (buffer) => {
            clips[i] = { buffer, shape: shapeOf(buffer) };
          });
        })
        .catch(() => undefined);
    });
    birdFile
      .then((bytes) => {
        if (bytes) c.decodeAudioData(bytes.slice(0), (buffer) => (birdBuffer = buffer));
      })
      .catch(() => undefined);
    koelFile
      .then((bytes) => {
        if (bytes) c.decodeAudioData(bytes.slice(0), (buffer) => (koelBuffer = buffer));
      })
      .catch(() => undefined);
  };

  const ready = Promise.all([birdFile, koelFile, ...files]).then(() => undefined);

  return {
    ready,
    birds: setBirds,
    wind(on: boolean) {
      if (on === windOn) return;
      windOn = on;
      if (on) return;
      if (ctx && windNow) {
        const t = ctx.currentTime;
        windNow.gain.gain.cancelScheduledValues(t);
        windNow.gain.gain.setTargetAtTime(0, t, 0.25);
        windNow.src.stop(t + 1.2);
      }
      windNow = null;
      current = null;
      nextAt = 0;
      koelAt = 0; // a fresh wait for the koel on the next visit
    },
    // binocular focus ring: fine ratchet ticks, a soft rub, then it seats
    lens(forward: boolean, seconds: number) {
      if (!ctx) return;
      const c = ctx;
      const start = c.currentTime + 0.02;
      const hit = (at: number, length: number, freq: number, q: number, level: number) => {
        const src = c.createBufferSource();
        const filter = c.createBiquadFilter();
        const gain = c.createGain();
        src.buffer = noise;
        filter.type = 'bandpass';
        filter.frequency.value = freq;
        filter.Q.value = q;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(level, at + Math.min(0.002 + length * 0.1, length / 2));
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        src.connect(filter).connect(gain).connect(c.destination);
        src.start(at, Math.random());
        src.stop(at + length + 0.02);
      };
      const pitch = forward ? 1 : 0.88;
      const ticks = 11;
      for (let i = 0; i < ticks; i++) {
        const k = i / (ticks - 1);
        // ticks bunch up in the middle, like a thumb turning the wheel
        const eased = Math.acos(1 - 2 * k) / Math.PI;
        const at = start + eased * seconds * 0.85 + Math.random() * 0.012;
        hit(at, 0.028, (2600 + Math.random() * 600) * pitch, 6, 0.35);
      }
      hit(start, seconds * 0.85, 900 * pitch, 1.5, 0.07); // rubbing of the ring
      hit(start + seconds * 0.9, 0.07, 1300 * pitch, 3, 0.7); // the stop
      hit(start + seconds * 0.9, 0.09, 320, 2, 0.6); // its low body
    },
    // browsers allow sound only after a tap or key press
    wake() {
      if (!ctx) build();
      if (ctx!.state !== 'running') ctx!.resume().catch(() => undefined);
    },
    // Call every frame with the time in seconds. Returns how hard the breeze
    // is blowing now (0 to 1) and starts the next recording when it is due.
    breeze(now: number) {
      if (!windOn) return 0;
      const live = ctx?.state === 'running' && clips.some(Boolean);
      // the first tap came during a silent breeze: start a real one instead
      if (live && current && !current.live) {
        current = null;
        nextAt = now;
      }
      if (!nextAt) nextAt = now + ARRIVAL + FIRST_MIN + Math.random() * (FIRST_MAX - FIRST_MIN);
      if (live && !koelAt) koelAt = now + 3 + Math.random() * 3;

      if (!current) {
        if (now < nextAt) {
          if (live) maybeKoel(now, nextAt - now);
          return 0;
        }
        let index = draw();
        while (live && !clips[index]) index = draw();
        current = { index, start: live ? ctx!.currentTime : now, live: !!live };
        if (live) {
          const src = ctx!.createBufferSource();
          const gain = ctx!.createGain();
          const { buffer } = clips[index]!;
          const t = ctx!.currentTime;
          const level = BREEZES[index].volume;
          src.buffer = buffer;
          // ease in and out, so no breeze starts or stops abruptly
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(level, t + 0.8);
          gain.gain.setValueAtTime(level, t + buffer.duration - 1.2);
          gain.gain.linearRampToValueAtTime(0, t + buffer.duration);
          // not connected to the speakers: the breeze is seen (petals), not heard
          src.connect(gain);
          src.start(t);
          windNow = { src, gain };
        }
      }

      const { index, start } = current;
      const clip = current.live ? clips[index]! : undefined;
      const age = (current.live ? ctx!.currentTime : now) - start;
      const length = clip ? clip.buffer.duration : BREEZES[index].seconds;
      if (age >= length) {
        current = null;
        nextAt = now + CALM_MIN + Math.random() * (CALM_MAX - CALM_MIN);
        return 0;
      }
      const swell = clip
        ? (clip.shape[Math.floor(age / STEP)] ?? 0)
        : Math.sin((age / length) * Math.PI) ** 2;
      return swell * BREEZES[index].strength;
    },
    key(digit: number) {
      if (!ctx) return;
      lastKey = ctx.currentTime;
      // the koel falls silent as soon as someone starts typing
      const koelLevel = koelGain?.gain.value ?? 0;
      koelGain?.gain.cancelScheduledValues(lastKey);
      koelGain?.gain.setValueAtTime(koelLevel, lastKey);
      koelGain?.gain.setTargetAtTime(0, lastKey, 0.15);
      bell(NOTES[digit], lastKey + 0.01, 0.12);
    },
    wrong() {
      if (!ctx) return;
      const t = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = 'bandpass';
      filter.Q.value = 1.2;
      filter.frequency.setValueAtTime(250, t);
      filter.frequency.exponentialRampToValueAtTime(1800, t + 0.45);
      filter.frequency.exponentialRampToValueAtTime(400, t + 1.1);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.6, t + 0.4);
      gain.gain.linearRampToValueAtTime(0, t + 1.1);
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.connect(filter).connect(gain).connect(out);
      src.start(t);
      src.stop(t + 1.15);
    },
    right() {
      if (!ctx) return;
      const t = ctx.currentTime;
      [5, 6, 7, 8, 9].forEach((n, i) => bell(NOTES[n], t + 0.15 + i * 0.11, 0.11, -0.6 + i * 0.3));
      bell(NOTES[6] * 2, t + 0.75, 0.08);
      // then fade away, as the second page's sound takes over
      out.gain.setTargetAtTime(0, t + 1.2, 0.5);
    },
    close() {
      setBirds(false);
      const old = ctx;
      ctx = null;
      if (old) window.setTimeout(() => old.close(), 2500);
    },
  };
}

export type GateAudio = ReturnType<typeof createGateAudio>;
