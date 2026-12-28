// The phone's own sound: one chime as "Welcome" lights up.
import chimeFile from './sounds/power-on.mp3';

const chimeBytes = fetch(chimeFile)
  .then((r) => r.arrayBuffer())
  .catch(() => null);
let ctx: AudioContext | null = null;

// Call from the tap itself, or phones will not allow the sound.
// `chimeIn` is the number of seconds from now to the chime.
export function playPowerOn(chimeIn: number) {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const c = (ctx ??= new AC());
  c.resume().catch(() => undefined);
  const at = c.currentTime + chimeIn;
  chimeBytes.then((bytes) => {
    if (!bytes) return;
    // the callback form also works on older iPhones
    c.decodeAudioData(bytes.slice(0), (buffer) => {
      const src = c.createBufferSource();
      const gain = c.createGain();
      gain.gain.value = 0.45;
      src.buffer = buffer;
      src.connect(gain).connect(c.destination);
      src.start(Math.max(at, c.currentTime));
    });
  });
}
