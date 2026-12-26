import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Procedurally generated ambient audio (no audio files):
 * - wind: filtered noise with a slow breathing gain
 * - crickets: periodic high chirps at night
 * - rain: broadband noise that follows rain intensity
 * - thunder: deep rumble burst, triggered alongside lightning
 * Levels are smoothed and follow scroll progress. Starts after the first
 * user gesture (browser autoplay policy).
 */
export interface AmbientAudio {
  setLevels: (night: number, rain: number) => void;
  thunder: (intensity: number) => void;
  muted: boolean;
  toggleMute: () => void;
}

export function useAmbientAudio(): AmbientAudio {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const windGainRef = useRef<GainNode | null>(null);
  const rainGainRef = useRef<GainNode | null>(null);
  const cricketGainRef = useRef<GainNode | null>(null);
  const levelsRef = useRef({ night: 0, rain: 0 });
  const cricketTimerRef = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const startedRef = useRef(false);

  const start = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    ctxRef.current = ctx;

    const master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    masterRef.current = master;

    // noise buffer shared by wind and rain
    const len = ctx.sampleRate * 2;
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let lastV = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastV = (lastV + 0.02 * white) / 1.02; // brown-ish, softer than white
      data[i] = lastV * 3.5;
    }

    // --- wind ---
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();
    windGainRef.current = windGain;

    // slow LFO on wind filter for gustiness
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    lfo.start();

    // --- rain ---
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noise;
    rainSrc.loop = true;
    rainSrc.playbackRate.value = 1.7;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1400;
    rainFilter.Q.value = 0.6;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    rainSrc.start();
    rainGainRef.current = rainGain;

    // --- crickets ---
    const cricketGain = ctx.createGain();
    cricketGain.gain.value = 0;
    cricketGain.connect(master);
    cricketGainRef.current = cricketGain;

    const chirp = () => {
      if (!ctxRef.current) return;
      const c = ctxRef.current;
      const now = c.currentTime;
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 4100 + Math.random() * 500;
      const g = c.createGain();
      const lvl = 0.05 * levelsRef.current.night * (1 - levelsRef.current.rain * 0.8);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(lvl, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g).connect(cricketGain);
      osc.start(now);
      osc.stop(now + 0.16);
      // trill: 3 quick pulses
      const osc2 = c.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 4300 + Math.random() * 400;
      const g2 = c.createGain();
      g2.gain.setValueAtTime(0, now + 0.18);
      g2.gain.linearRampToValueAtTime(lvl * 0.8, now + 0.21);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc2.connect(g2).connect(cricketGain);
      osc2.start(now + 0.18);
      osc2.stop(now + 0.34);
    };

    const scheduleCricket = () => {
      if (startedRef.current) chirp();
      const base = 600 + Math.random() * 900;
      cricketTimerRef.current = window.setTimeout(scheduleCricket, base);
    };
    scheduleCricket();
  }, [muted]);

  useEffect(() => {
    const begin = () => {
      start();
      ctxRef.current?.resume();
      window.removeEventListener('scroll', begin);
      window.removeEventListener('pointerdown', begin);
      window.removeEventListener('touchstart', begin);
      window.removeEventListener('keydown', begin);
    };
    window.addEventListener('scroll', begin, { passive: true });
    window.addEventListener('pointerdown', begin);
    window.addEventListener('touchstart', begin);
    window.addEventListener('keydown', begin);
    return () => {
      window.removeEventListener('scroll', begin);
      window.removeEventListener('pointerdown', begin);
      window.removeEventListener('touchstart', begin);
      window.removeEventListener('keydown', begin);
      if (cricketTimerRef.current) window.clearTimeout(cricketTimerRef.current);
      ctxRef.current?.close();
    };
  }, [start]);

  const setLevels = useCallback((night: number, rain: number) => {
    levelsRef.current = { night, rain };
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const smooth = (node: GainNode | null, v: number) => {
      if (node) node.gain.setTargetAtTime(v, now, 0.4);
    };
    // wind breathes through day, softens under heavy rain
    const p = 1 - Math.min(1, night + rain);
    smooth(windGainRef.current, 0.05 + p * 0.16);
    smooth(rainGainRef.current, rain * 0.3);
    smooth(cricketGainRef.current, night * (1 - rain * 0.85));
  }, []);

  const thunder = useCallback((intensity: number) => {
    const ctx = ctxRef.current;
    const master = masterRef.current;
    if (!ctx || !master) return;
    const now = ctx.currentTime;

    const dur = 2.2 + Math.random() * 1.5;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      v = (v + 0.04 * white) / 1.04;
      // rolling envelope: quick attack, long rumbling decay
      const env = Math.min(1, i / (ctx.sampleRate * 0.08)) * Math.pow(1 - i / len, 1.6);
      d[i] = v * env * 4;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(60, now + dur);
    const g = ctx.createGain();
    g.gain.value = 0.55 * Math.min(1, intensity);
    src.connect(filter).connect(g).connect(master);
    src.start(now);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      if (masterRef.current && ctxRef.current) {
        masterRef.current.gain.setTargetAtTime(next ? 0 : 0.9, ctxRef.current.currentTime, 0.2);
      }
      return next;
    });
  }, []);

  return { setLevels, thunder, muted, toggleMute };
}
