// The phone's own sounds: a vibration buzz as the side button is pressed,
// then one chime as "Welcome" lights up.
import chimeFile from './sounds/power-on.mp3';

const chimeBytes = fetch(chimeFile)
  .then((r) => r.arrayBuffer())
  .catch(() => null);
let ctx: AudioContext | null = null;

// like a phone's vibration motor: a low growl that flutters
function buzz(c: AudioContext) {
  const t = c.currentTime + 0.01;
  const length = 0.38;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.22, t + 0.03);
  gain.gain.setValueAtTime(0.22, t + length - 0.07);
  gain.gain.linearRampToValueAtTime(0, t + length);
  const flutter = c.createOscillator();
  const depth = c.createGain();
  flutter.frequency.value = 32;
  depth.gain.value = 0.07;
  flutter.connect(depth).connect(gain.gain);
  filter.connect(gain).connect(c.destination);
  [
    ['sawtooth', 160],
    ['square', 163],
  ].forEach(([type, freq]) => {
    const osc = c.createOscillator();
    osc.type = type as OscillatorType;
    osc.frequency.value = freq as number;
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + length);
  });
  flutter.start(t);
  flutter.stop(t + length);
}

// Call from the tap itself, or phones will not allow the sound.
// `chimeIn` is the number of seconds from now to the chime.
export function playPowerOn(chimeIn: number) {
  navigator.vibrate?.(350); // a real buzz too, where the phone allows it
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const c = (ctx ??= new AC());
  c.resume().catch(() => undefined);
  buzz(c);
  const at = c.currentTime + chimeIn;
  chimeBytes.then((bytes) => {
    if (!bytes) return;
    // the callback form also works on older iPhones
    c.decodeAudioData(bytes.slice(0), (buffer) => {
      const src = c.createBufferSource();
      const gain = c.createGain();
      gain.gain.value = 0.8;
      src.buffer = buffer;
      src.connect(gain).connect(c.destination);
      src.start(Math.max(at, c.currentTime));
    });
  });
}
