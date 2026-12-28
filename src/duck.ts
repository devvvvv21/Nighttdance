// The site's own sounds (breeze, koel, night ambience) step aside while a song or the flute plays.
const active = new Set<string>();
const listeners = new Set<() => void>();

function setSource(name: string, on: boolean) {
  const had = active.size > 0;
  if (on) active.add(name);
  else active.delete(name);
  if ((active.size > 0) === had) return;
  listeners.forEach((l) => l());
}

export function setMusicPlaying(on: boolean) {
  setSource('sakura', on);
}

export function setFlutePlaying(on: boolean) {
  setSource('flute', on);
}

// a gain node in front of `into` that goes silent while music or the flute is playing
export function duckable(ctx: AudioContext, into: AudioNode) {
  const gain = ctx.createGain();
  gain.gain.value = active.size > 0 ? 0 : 1;
  gain.connect(into);
  const update = () => {
    if (ctx.state === 'closed') listeners.delete(update);
    else gain.gain.setTargetAtTime(active.size > 0 ? 0 : 1, ctx.currentTime, 0.35);
  };
  listeners.add(update);
  return gain;
}
