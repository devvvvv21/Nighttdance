// The site's own sounds (breeze, koel, night ambience) step aside while a song plays.
let music = false;
const listeners = new Set<() => void>();

export function setMusicPlaying(on: boolean) {
  if (on === music) return;
  music = on;
  listeners.forEach((l) => l());
}

// a gain node in front of `into` that goes silent while music is playing
export function duckable(ctx: AudioContext, into: AudioNode) {
  const gain = ctx.createGain();
  gain.gain.value = music ? 0 : 1;
  gain.connect(into);
  const update = () => {
    if (ctx.state === 'closed') listeners.delete(update);
    else gain.gain.setTargetAtTime(music ? 0 : 1, ctx.currentTime, 0.3);
  };
  listeners.add(update);
  return gain;
}
