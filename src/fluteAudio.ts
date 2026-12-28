// Soothing bansuri flute engine for the second bench.
// Uses Web Audio API for sample-accurate seamless looping and gentle volume
// swells on both iOS Safari and Android Chrome, with a plain <audio loop> fallback.
import fluteFile from './sounds/flute.mp3';
import { setFlutePlaying } from './duck';

const TARGET_GAIN = 0.85;
const FADE_OUT_S = 1.4;

let bytesPromise: Promise<ArrayBuffer | null> | null = null;
let cachedBytes: ArrayBuffer | null = null;
let decoded: AudioBuffer | null = null;
let decoding: Promise<AudioBuffer | null> | null = null;

let ctx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let gainNode: GainNode | null = null;
let fallbackAudio: HTMLAudioElement | null = null;
let fadeTimer: number | null = null;
let playing = false;
let session = 0;

function getCtx() {
  if (!ctx || ctx.state === 'closed') {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  return ctx;
}

// Start fetching the flute MP3 bytes (safe to call repeatedly; shares one request).
export function preloadFlute(): Promise<boolean> {
  if (!bytesPromise) {
    bytesPromise = fetch(fluteFile)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => {
        cachedBytes = buf;
        return buf;
      })
      .catch(() => null);
  }
  return bytesPromise.then((b) => !!b);
}

// Decode into an AudioBuffer ahead of time so the first tap plays instantaneously.
export function warmFlute(): void {
  if (decoded || decoding) return;
  const c = getCtx();
  decoding = (async () => {
    await preloadFlute();
    if (!cachedBytes) return null;
    try {
      const buf = await new Promise<AudioBuffer>((resolve, reject) => {
        const res = c.decodeAudioData(cachedBytes!.slice(0), resolve, reject);
        if (res && typeof res.then === 'function') {
          res.then(resolve, reject);
        }
      });
      decoded = buf;
      return buf;
    } catch {
      return null;
    } finally {
      decoding = null;
    }
  })();
}

function clearFadeTimer() {
  if (fadeTimer !== null) {
    window.clearTimeout(fadeTimer);
    fadeTimer = null;
  }
}

function stopFallback(immediate: boolean) {
  const el = fallbackAudio;
  if (!el) return;
  clearFadeTimer();
  if (immediate) {
    el.pause();
    el.currentTime = 0;
    return;
  }
  const startVol = el.volume;
  const started = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - started) / (FADE_OUT_S * 1000));
    el.volume = Math.max(0, startVol * (1 - k));
    if (k < 1) fadeTimer = window.setTimeout(step, 40);
    else {
      el.pause();
      el.currentTime = 0;
      el.volume = TARGET_GAIN;
      fadeTimer = null;
    }
  };
  step();
}

function stopWebAudio(immediate: boolean) {
  const s = source;
  const g = gainNode;
  const c = ctx;
  source = null;
  gainNode = null;
  if (!s || !g || !c) return;
  try {
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    if (immediate) {
      g.gain.setValueAtTime(0, now);
      s.stop(now + 0.02);
      s.disconnect();
      g.disconnect();
    } else {
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + FADE_OUT_S);
      s.stop(now + FADE_OUT_S + 0.08);
      window.setTimeout(() => {
        try {
          s.disconnect();
          g.disconnect();
        } catch {
          // already disconnected
        }
      }, (FADE_OUT_S + 0.2) * 1000);
    }
  } catch {
    // node may already have stopped
  }
}

export function stopFlute(immediate = false) {
  session += 1;
  clearFadeTimer();
  stopWebAudio(immediate);
  stopFallback(immediate);
  if (playing) {
    playing = false;
    setFlutePlaying(false);
  }
}

// Plays the soothing bansuri loop with a slow, calm build-up from silence.
// Call directly from the user's tap handler so mobile browsers unlock audio cleanly.
export async function startFlute(): Promise<boolean> {
  if (playing) return true;
  const mySession = ++session;
  clearFadeTimer();
  stopWebAudio(true);
  stopFallback(true);

  playing = true;
  setFlutePlaying(true);

  const c = getCtx();
  if (c.state !== 'running') {
    c.resume().catch(() => undefined);
  }

  // Try Web Audio seamless gapless buffer first
  let buf = decoded;
  if (!buf) {
    warmFlute();
    buf = (await decoding) ?? decoded;
  }

  if (mySession !== session) return false;

  if (buf && c.state !== 'closed') {
    if (c.state !== 'running') {
      await c.resume().catch(() => undefined);
    }
    if (mySession !== session) return false;

    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const gain = c.createGain();
    const now = c.currentTime;
    // Slow, velvety build-up: whispers in, blooms gently over ~9 seconds,
    // and stays calm and soothing on every seamless loop thereafter.
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(TARGET_GAIN * 0.22, now + 2.4);
    gain.gain.linearRampToValueAtTime(TARGET_GAIN * 0.62, now + 5.8);
    gain.gain.linearRampToValueAtTime(TARGET_GAIN, now + 9.5);

    src.connect(gain).connect(c.destination);
    src.start(now);
    source = src;
    gainNode = gain;
    return true;
  }

  // Fallback to native <audio loop> if Web Audio decoding isn't available
  try {
    if (!fallbackAudio) {
      fallbackAudio = new Audio(fluteFile);
      fallbackAudio.loop = true;
      fallbackAudio.preload = 'auto';
    }
    const el = fallbackAudio;
    el.currentTime = 0;
    el.volume = 0.02;
    await el.play();
    if (mySession !== session) {
      el.pause();
      return false;
    }
    const started = performance.now();
    const swell = () => {
      if (mySession !== session) return;
      const k = Math.min(1, (performance.now() - started) / 9000);
      const eased = k * k * (3 - 2 * k);
      el.volume = Math.max(0.02, eased * TARGET_GAIN);
      if (k < 1) fadeTimer = window.setTimeout(swell, 80);
      else fadeTimer = null;
    };
    swell();
    return true;
  } catch {
    playing = false;
    setFlutePlaying(false);
    return false;
  }
}

export function isFlutePlaying() {
  return playing;
}
