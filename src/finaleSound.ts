// The sounds of the ending, made right here: a soft sad piano under the ink,
// and a bright bloom of bells the moment THANK YOU first glows.

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export const BAR_SEC = 3.6;
// Am(add9)  Fmaj7  Cmaj7  E  then the same chords with the tune lower
const BARS: Array<{ bass: number; arp: number[]; tune: Array<[number, number]> }> = [
  { bass: 45, arp: [57, 64, 71, 72, 71, 64], tune: [[0, 76], [1.8, 74], [2.7, 72]] },
  { bass: 41, arp: [57, 60, 64, 69, 64, 60], tune: [[0, 72], [2.4, 69]] },
  { bass: 48, arp: [55, 60, 64, 71, 64, 60], tune: [[0, 71], [1.8, 72], [2.7, 67]] },
  { bass: 40, arp: [56, 59, 64, 68, 64, 59], tune: [[0, 68], [2.4, 71]] },
  { bass: 45, arp: [57, 60, 64, 72, 64, 60], tune: [[0, 72], [1.2, 71], [2.4, 69]] },
  { bass: 38, arp: [57, 62, 65, 69, 65, 62], tune: [[0, 69], [1.8, 65]] },
  { bass: 40, arp: [57, 60, 64, 69, 64, 60], tune: [[0, 64], [1.8, 69], [2.7, 67]] },
  { bass: 40, arp: [56, 59, 62, 68, 62, 59], tune: [[0, 68]] },
];

/** A room for the notes to ring in. */
export function createHall(ctx: BaseAudioContext, out: AudioNode, wet: number) {
  const input = ctx.createGain();
  const seconds = 2.8;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = impulse.getChannelData(c);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      // gently muffled noise dying away
      last += 0.45 * (Math.random() * 2 - 1 - last);
      d[i] = last * Math.pow(1 - i / d.length, 2.6);
    }
  }
  const verb = ctx.createConvolver();
  verb.buffer = impulse;
  const wetGain = ctx.createGain();
  wetGain.gain.value = wet;
  input.connect(out);
  input.connect(verb).connect(wetGain).connect(out);
  return input;
}

// one struck string or bell: a few partials, the high ones dying first
function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  freq: number,
  level: number,
  length: number,
  partials: Array<[number, number, number]>,
  attack = 0.008,
) {
  for (const [ratio, amp, life] of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq * ratio;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level * amp, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length * life);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length * life + 0.05);
  }
}

const PIANO: Array<[number, number, number]> = [[1, 1, 1], [1.002, 0.5, 0.9], [2, 0.32, 0.55], [3, 0.12, 0.35], [4, 0.05, 0.2]];
const BELL: Array<[number, number, number]> = [[1, 1, 1], [2.001, 0.55, 0.7], [3.01, 0.25, 0.45], [4.17, 0.16, 0.3], [5.43, 0.08, 0.2]];

/** Writes bar number `n` of the sad tune, starting at `at`. */
export function scheduleBar(ctx: BaseAudioContext, out: AudioNode, n: number, at: number) {
  const bar = BARS[n % BARS.length];
  note(ctx, out, at, midi(bar.bass), 0.16, 4.2, PIANO, 0.02);
  bar.arp.forEach((m, i) => note(ctx, out, at + i * (BAR_SEC / 6), midi(m), i === 0 ? 0.075 : 0.055, 2.6, PIANO, 0.012));
  if (n > 0) {
    for (const [when, m] of bar.tune) note(ctx, out, at + when + 0.03, midi(m), 0.13, 3.4, PIANO, 0.012);
  }
}

/** The bloom: a low swell, a rising run of bells into a wide major chord, and glitter. */
export function scheduleChime(ctx: BaseAudioContext, out: AudioNode, at: number) {
  // deep warm "whoom"
  const low = ctx.createOscillator();
  const lowGain = ctx.createGain();
  low.frequency.setValueAtTime(130.8, at);
  low.frequency.exponentialRampToValueAtTime(65.4, at + 0.7);
  lowGain.gain.setValueAtTime(0, at);
  lowGain.gain.linearRampToValueAtTime(0.34, at + 0.05);
  lowGain.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
  low.connect(lowGain).connect(out);
  low.start(at);
  low.stop(at + 2.3);

  // quick run upwards, then the chord lands together
  [72, 76, 79, 83, 86].forEach((m, i) => note(ctx, out, at + i * 0.065, midi(m), 0.1, 2.2, BELL));
  for (const m of [60, 67, 76, 79, 84, 88]) note(ctx, out, at + 0.36, midi(m), m > 80 ? 0.075 : 0.095, 3.8, BELL, 0.012);

  // glitter falling after it
  [91, 96, 93, 100, 95, 103, 98, 96, 105, 100].forEach((m, i) =>
    note(ctx, out, at + 0.55 + i * 0.13 + (i % 3) * 0.03, midi(m), 0.028 - i * 0.0018, 1.1, [[1, 1, 1], [2.76, 0.2, 0.4]]),
  );

  // a breath of air sweeping up
  const air = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.4), ctx.sampleRate);
  const d = air.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = air;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(900, at);
  band.frequency.exponentialRampToValueAtTime(9000, at + 1.1);
  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(0, at);
  airGain.gain.linearRampToValueAtTime(0.06, at + 0.4);
  airGain.gain.exponentialRampToValueAtTime(0.0001, at + 1.35);
  src.connect(band).connect(airGain).connect(out);
  src.start(at);
}

function spill(ctx: AudioContext, out: AudioNode, x: number, size: number) {
  const at = ctx.currentTime;
  const pan = ctx.createStereoPanner();
  pan.pan.value = (x - 0.5) * 1.2;
  pan.connect(out);
  const bubble = ctx.createOscillator();
  const envelope = ctx.createGain();
  const pitch = 116 / size + 95 * x;
  bubble.frequency.setValueAtTime(pitch * 0.64, at);
  bubble.frequency.exponentialRampToValueAtTime(pitch * 1.85, at + 0.065);
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(0.32 * size, at + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.19);
  bubble.connect(envelope).connect(pan);
  bubble.start(at);
  bubble.stop(at + 0.2);

  const wash = ctx.createBufferSource();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  wash.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(2300, at);
  filter.frequency.exponentialRampToValueAtTime(460, at + 0.18);
  filter.frequency.exponentialRampToValueAtTime(190, at + 1.95);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.13, at + 0.009);
  gain.gain.linearRampToValueAtTime(0.036, at + 0.09);
  gain.gain.linearRampToValueAtTime(0.105, at + 0.56);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 2);
  wash.connect(filter).connect(gain).connect(pan);
  wash.start(at);
  wash.onended = () => pan.disconnect();
}

let ctx: AudioContext | null = null;

/** Call from the tap itself, or phones will not allow the sound later. */
export function primeFinale() {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  ctx.resume().catch(() => undefined);
  return ctx;
}

/** Starts the sad tune after `delaySec`; `chime()` rings the bloom over it. */
export function startFinale(delaySec: number) {
  const c = primeFinale();
  if (!c) return { drop: () => undefined, chime: () => undefined, stop: () => undefined };
  const master = c.createGain();
  master.connect(c.destination);
  const music = c.createGain();
  const start = c.currentTime + delaySec;
  music.gain.setValueAtTime(0, c.currentTime);
  music.gain.setValueAtTime(0.18, start);
  music.gain.linearRampToValueAtTime(0.74, start + 2.5);
  music.connect(createHall(c, master, 0.55));
  const bells = createHall(c, master, 0.7);

  let bar = 0;
  const pump = () => {
    while (start + bar * BAR_SEC < c.currentTime + 4) {
      scheduleBar(c, music, bar, Math.max(c.currentTime, start + bar * BAR_SEC));
      bar += 1;
    }
  };
  pump();
  const id = window.setInterval(pump, 500);
  bells.gain.value = 0.55;
  return {
    drop(x: number, size: number) {
      spill(c, bells, x, size);
    },
    chime() {
      const now = c.currentTime;
      // the tune steps back while the bells ring
      music.gain.cancelScheduledValues(now);
      music.gain.setValueAtTime(music.gain.value, now);
      music.gain.linearRampToValueAtTime(0.35, now + 0.15);
      music.gain.linearRampToValueAtTime(0.85, now + 4);
      scheduleChime(c, bells, now + 0.02);
    },
    stop() {
      window.clearInterval(id);
      master.gain.setTargetAtTime(0, c.currentTime, 0.2);
      window.setTimeout(() => master.disconnect(), 1200);
    },
  };
}
