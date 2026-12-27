import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Procedurally generated ambient audio (no audio files):
 * - wind: filtered noise with a slow breathing gain
 * - crickets: periodic high chirps at night
 * - rain: broadband noise that follows rain intensity
 * - thunder: deep rumble burst, triggered alongside lightning
 * Levels are smoothed and follow scroll progress.
 *
 * The engine starts muted (browsers block autoplay). Pressing the sound
 * button is a real user gesture, which reliably unlocks audio — relying on
 * a scroll event does not work on many browsers and silently fails in
 * production deploys.
 */
export interface AmbientAudio {
  setLevels: (night: number, rain: number) => void;
  thunder: (intensity: number) => void;
  muted: boolean;
  unlocked: boolean;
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
  const [unlocked, setUnlocked] = useState(false);
  const mutedRef = useRef(false);
  const unlockedRef = useRef(false);
  const builtRef = useRef(false);

  const buildGraph = useCallback(() => {
    if (builtRef.current) return;
    builtRef.current = true;

    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    ctxRef.current = ctx;

    const master = ctx.createGain();
    master.gain.value = mutedRef.current ? 0 : 0.9;
    master.connect(ctx.destination);
    masterRef.current = master;

    const len = ctx.sampleRate * 2;
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let lastV = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastV = (lastV + 0.02 * white) / 1.02;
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
      const lvl = 0.05 * levelsRef.current.night * (1 - levelsRef.current.rain * 0.8);
      const pulses = [0, 0.18];
      pulses.forEach((offset, idx) => {
        const osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 4100 + Math.random() * 500 + idx * 150;
        const g = c.createGain();
        g.gain.setValueAtTime(0, now + offset);
        g.gain.linearRampToValueAtTime(lvl * (idx === 0 ? 1 : 0.8), now + offset + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.15);
        osc.connect(g).connect(cricketGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.17);
      });
    };

    const scheduleCricket = () => {
      if (ctxRef.current) chirp();
      cricketTimerRef.current = window.setTimeout(scheduleCricket, 600 + Math.random() * 900);
    };
    scheduleCricket();
  }, []);

  const unlock = useCallback(() => {
    buildGraph();
    const ctx = ctxRef.current;
    if (!ctx) return;
    const markReady = () => {
      if (ctx.state === 'running') {
        unlockedRef.current = true;
        setUnlocked(true);
        mutedRef.current = false;
        setMuted(false);
      }
    };
    if (ctx.state === 'running') {
      markReady();
    } else {
      ctx.resume().then(markReady).catch(() => undefined);
    }
  }, [buildGraph]);

  useEffect(() => {
    // Try immediately on page load. If the browser permits autoplay, sound
    // starts now; otherwise the first click/tap/keypress unlocks the same graph.
    buildGraph();
    unlock();

    const begin = () => {
      unlock();
      window.removeEventListener('pointerdown', begin);
      window.removeEventListener('keydown', begin);
    };
    window.addEventListener('pointerdown', begin);
    window.addEventListener('keydown', begin);
    return () => {
      window.removeEventListener('pointerdown', begin);
      window.removeEventListener('keydown', begin);
      if (cricketTimerRef.current) window.clearTimeout(cricketTimerRef.current);
      ctxRef.current?.close();
    };
  }, [buildGraph, unlock]);

  const setLevels = useCallback((night: number, rain: number) => {
    levelsRef.current = { night, rain };
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const smooth = (node: GainNode | null, v: number) => {
      if (node) node.gain.setTargetAtTime(v, now, 0.4);
    };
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
    if (!unlockedRef.current) {
      unlock();
      return;
    }
    const ctx = ctxRef.current;
    setMuted((m) => {
      const next = !m;
      mutedRef.current = next;
      if (masterRef.current && ctx) {
        masterRef.current.gain.setTargetAtTime(next ? 0 : 0.9, ctx.currentTime, 0.2);
      }
      return next;
    });
  }, [unlock]);

  return { setLevels, thunder, muted, unlocked, toggleMute };
}
