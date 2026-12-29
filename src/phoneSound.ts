// The phone's own sounds: tactile side-button click, power-on chime, and power-off tone.
import chimeFile from './sounds/power-on.mp3';

import { getOrFetchAudioBuffer } from './preloadRegistry';

let chimePromise: Promise<ArrayBuffer | null> | null = null;
function getChimeBytes(): Promise<ArrayBuffer | null> {
  if (!chimePromise) {
    chimePromise = getOrFetchAudioBuffer(chimeFile);
  }
  return chimePromise;
}
export const chimeReady: Promise<void> = Promise.resolve();
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let pendingPowerOn: { cancelled: boolean; source: AudioBufferSourceNode | null } | null = null;

function getCtx() {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const c = (ctx ??= new AC());
  c.resume().catch(() => undefined);
  return c;
}

function getNoise(c: AudioContext) {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const len = Math.floor(c.sampleRate * 0.1);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

// Short crisp tactile click for the physical side button
export function playSideClick() {
  const c = getCtx();
  const t = c.currentTime + 0.005;
  const src = c.createBufferSource();
  src.buffer = getNoise(c);
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2400;
  filter.Q.value = 3.2;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.32, t + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t);
  src.stop(t + 0.03);
}

export function cancelPowerOn() {
  if (!pendingPowerOn) return;
  pendingPowerOn.cancelled = true;
  if (pendingPowerOn.source) {
    try {
      pendingPowerOn.source.stop();
    } catch {
      // already ended
    }
    pendingPowerOn.source = null;
  }
  pendingPowerOn = null;
}

// Call from the tap itself, or phones will not allow the sound.
// `chimeIn` is the number of seconds from now to the chime.
export function playPowerOn(chimeIn: number) {
  cancelPowerOn();
  const c = getCtx();
  const at = c.currentTime + chimeIn;
  const handle = { cancelled: false, source: null as AudioBufferSourceNode | null };
  pendingPowerOn = handle;
  getChimeBytes().then((bytes) => {
    if (!bytes || handle.cancelled) return;
    // the callback form also works on older iPhones
    c.decodeAudioData(bytes.slice(0), (buffer) => {
      if (handle.cancelled) return;
      const src = c.createBufferSource();
      const gain = c.createGain();
      gain.gain.value = 0.45;
      src.buffer = buffer;
      src.connect(gain).connect(c.destination);
      handle.source = src;
      src.onended = () => {
        if (pendingPowerOn === handle) pendingPowerOn = null;
      };
      src.start(Math.max(at, c.currentTime));
    });
  });
}

// Warm descending chime + gentle screen-off fade tone
export function playPowerOff() {
  cancelPowerOn();
  const c = getCtx();
  const t = c.currentTime + 0.08;

  // Soft descending three-note bell cadence (mirrors the gentle "Welcome" warmth)
  const notes = [
    { freq: 659.25, at: 0, dur: 0.48, level: 0.14 },
    { freq: 493.88, at: 0.13, dur: 0.56, level: 0.12 },
    { freq: 329.63, at: 0.28, dur: 0.9, level: 0.11 },
  ];
  for (const n of notes) {
    const osc = c.createOscillator();
    const overtone = c.createOscillator();
    const gain = c.createGain();
    const overGain = c.createGain();
    const filter = c.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, t + n.at);
    osc.frequency.exponentialRampToValueAtTime(n.freq * 0.985, t + n.at + n.dur);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(n.freq * 2, t + n.at);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, t + n.at);
    filter.frequency.exponentialRampToValueAtTime(420, t + n.at + n.dur);

    gain.gain.setValueAtTime(0, t + n.at);
    gain.gain.linearRampToValueAtTime(n.level, t + n.at + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + n.at + n.dur);

    overGain.gain.setValueAtTime(0, t + n.at);
    overGain.gain.linearRampToValueAtTime(n.level * 0.18, t + n.at + 0.012);
    overGain.gain.exponentialRampToValueAtTime(0.0001, t + n.at + n.dur * 0.55);

    osc.connect(filter);
    overtone.connect(overGain).connect(filter);
    filter.connect(gain).connect(c.destination);

    osc.start(t + n.at);
    overtone.start(t + n.at);
    osc.stop(t + n.at + n.dur + 0.05);
    overtone.stop(t + n.at + n.dur + 0.05);
  }

  // Subtle falling power-down hum fading into silence
  const hum = c.createOscillator();
  const humGain = c.createGain();
  hum.type = 'sine';
  hum.frequency.setValueAtTime(220, t + 0.05);
  hum.frequency.exponentialRampToValueAtTime(62, t + 0.72);
  humGain.gain.setValueAtTime(0, t + 0.05);
  humGain.gain.linearRampToValueAtTime(0.07, t + 0.14);
  humGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
  hum.connect(humGain).connect(c.destination);
  hum.start(t + 0.05);
  hum.stop(t + 0.85);
}
