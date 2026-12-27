// Sounds for the entry screen, all made in the browser: breeze, birds,
// keypad chimes, the wrong-PIN whoosh and the right-PIN shimmer.

// a pentatonic scale, so any PIN sounds like a small tune (keys 0 to 9)
const NOTES = [1318.5, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];

export function createGateAudio() {
  let ctx: AudioContext | null = null;
  let out: GainNode;
  let echo: GainNode;
  let windGain: GainNode;
  let windFilter: BiquadFilterNode;
  let rustleGain: GainNode;
  let noise: AudioBuffer;
  let birdTimer = 0;
  let lastWind = 0;

  // soft, natural (pink) noise, different in each ear
  const makeNoise = (c: AudioContext) => {
    const len = c.sampleRate * 8;
    const fade = c.sampleRate;
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(len + fade);
      let a = 0;
      let b = 0;
      let d = 0;
      for (let i = 0; i < raw.length; i++) {
        const white = Math.random() * 2 - 1;
        a = 0.99765 * a + white * 0.099046;
        b = 0.963 * b + white * 0.2965164;
        d = 0.57 * d + white * 1.0526913;
        raw[i] = (a + b + d + white * 0.1848) * 0.11;
      }
      const data = buf.getChannelData(ch);
      data.set(raw.subarray(0, len));
      // blend the tail into the start, so the loop has no click
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        data[i] = raw[i] * Math.sqrt(k) + raw[len + i] * Math.sqrt(1 - k);
      }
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

  const loop = (c: AudioContext, filter: BiquadFilterNode, gain: GainNode) => {
    const src = c.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.connect(filter).connect(gain).connect(out);
    src.start(0, Math.random() * 6);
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
    tone(freq * 5.4, at, 0.25, level * 0.08, 0.6, pan);
  };

  // a short call of two to four quick whistles, far away
  const bird = () => {
    const at = ctx!.currentTime + 0.05;
    const base = 2400 + Math.random() * 1400;
    const pan = Math.random() * 1.6 - 0.8;
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const start = base * (0.92 + Math.random() * 0.2);
      tone(start, at + i * 0.13, 0.09, 0.035, 0.9, pan, start * (Math.random() < 0.6 ? 1.3 : 0.8));
    }
  };

  const nextBird = (delay: number) => {
    birdTimer = window.setTimeout(() => {
      if (ctx?.state === 'running') bird();
      nextBird(3500 + Math.random() * 5000);
    }, delay);
  };

  const build = () => {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new AC();
    ctx = c;
    const limiter = c.createDynamicsCompressor();
    limiter.connect(c.destination);
    out = c.createGain();
    out.gain.setValueAtTime(0, c.currentTime);
    out.gain.linearRampToValueAtTime(1, c.currentTime + 0.4);
    out.connect(limiter);
    echo = c.createGain();
    const room = c.createConvolver();
    room.buffer = makeRoom(c);
    const roomLevel = c.createGain();
    roomLevel.gain.value = 0.35;
    echo.connect(room).connect(roomLevel).connect(out);

    noise = makeNoise(c);
    windFilter = c.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 500;
    windGain = c.createGain();
    windGain.gain.value = 0.05;
    loop(c, windFilter, windGain);
    // the faint rustle of blossoms, heard only when the breeze picks up
    const high = c.createBiquadFilter();
    high.type = 'bandpass';
    high.frequency.value = 3800;
    high.Q.value = 0.6;
    rustleGain = c.createGain();
    rustleGain.gain.value = 0;
    loop(c, high, rustleGain);
    nextBird(900);
  };

  return {
    // browsers allow sound only after a tap or key press
    wake() {
      if (!ctx) build();
      if (ctx!.state !== 'running') ctx!.resume().catch(() => undefined);
    },
    // 0 = still air, 1 = the strongest breeze; follows the petals
    setWind(amount: number) {
      if (!ctx || ctx.currentTime - lastWind < 0.05) return;
      lastWind = ctx.currentTime;
      const t = ctx.currentTime;
      windGain.gain.setTargetAtTime(0.05 + amount * 0.3, t, 0.12);
      windFilter.frequency.setTargetAtTime(500 + amount * 1300, t, 0.12);
      rustleGain.gain.setTargetAtTime(amount * amount * 0.09, t, 0.12);
    },
    key(digit: number) {
      if (ctx) bell(NOTES[digit], ctx.currentTime + 0.01, 0.16);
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
      window.clearTimeout(birdTimer);
      const old = ctx;
      ctx = null;
      if (old) window.setTimeout(() => old.close(), 2500);
    },
  };
}

export type GateAudio = ReturnType<typeof createGateAudio>;
