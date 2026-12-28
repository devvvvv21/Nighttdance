import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import PinGate from '@/PinGate';
import Phone from '@/Phone';
import Notices from '@/Notices';
import LoadingCurtain from '@/LoadingCurtain';
import SkyCanvas from '@/sky/SkyCanvas';
import SkyOverlay from '@/sky/SkyOverlay';
import { useScrollProgress } from '@/sky/useScrollProgress';
import { useAmbientAudio } from '@/sky/useAmbientAudio';

function ScrollHint() {
  const scrollRef = useScrollProgress();
  const [faded, setFaded] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFaded(scrollRef.current.progress > 0.04);
    }, 120);
    return () => window.clearInterval(id);
  }, [scrollRef]);

  return (
    <div
      className="fixed bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 transition-opacity duration-700 pointer-events-none"
      style={{ opacity: faded ? 0 : 0.8 }}
      aria-hidden="true"
    >
      <div className="w-5 h-9 rounded-full border border-white/50 flex justify-center pt-2">
        <div className="w-1 h-2 rounded-full bg-white/70 animate-bounce" />
      </div>
      <span className="text-[11px] uppercase tracking-[0.3em] text-white/70">Scroll</span>
    </div>
  );
}

function VolumeControl({
  volume,
  setVolume,
  unlocked,
}: {
  volume: number;
  setVolume: (value: number) => void;
  unlocked: boolean;
}) {
  return (
    <div className="fixed right-5 bottom-6 z-30 flex items-center gap-3 rounded-full border border-white/25 bg-white/10 px-4 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.18)] backdrop-blur-xl">
      <Volume2 size={18} strokeWidth={1.8} className="text-white/85 shrink-0" />
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        onChange={(event) => setVolume(Number(event.target.value))}
        className="volume-range w-24 sm:w-32"
        aria-label="Ambient sound volume"
        title={unlocked ? 'Ambient sound volume' : 'Tap to start ambient sound'}
      />
    </div>
  );
}

export default function App() {
  const [entered, setEntered] = useState(false); // user lifted the black curtain
  const [gateAudioReady, setGateAudioReady] = useState<Promise<void> | null>(null);
  const [locked, setLocked] = useState(true);
  const [revealing, setRevealing] = useState(false); // right PIN entered
  const audio = useAmbientAudio(!locked);
  const [powered, setPowered] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [sakuraPlaying, setSakuraPlaying] = useState(false);
  const [sakuraPauseSignal, setSakuraPauseSignal] = useState(0);
  const openPhone = useCallback(() => {
    setPowered(true);
    setPhoneOpen(true);
  }, []);
  const pauseSakura = useCallback(() => {
    setSakuraPauseSignal((n) => n + 1);
  }, []);
  const handleAudioReady = useCallback((ready: Promise<void>) => {
    setGateAudioReady(ready);
  }, []);
  const handleEnter = useCallback(() => {
    setEntered(true);
  }, []);
  const siteRef = useRef<HTMLDivElement>(null);
  const unlockSite = useCallback(() => setLocked(false), []);

  // The site is already loaded behind the curtain & PIN screen; it just can't be
  // scrolled or clicked until unlocked.
  useEffect(() => {
    if (!locked) return;
    window.history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    const site = siteRef.current;
    site?.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    return () => {
      site?.removeAttribute('inert');
      document.body.style.overflow = '';
    };
  }, [locked]);

  return (
    <>
      <Notices />
      <LoadingCurtain gateAudioReady={gateAudioReady} onEnter={handleEnter} />
      {locked && (
        <PinGate
          entered={entered}
          onAudioReady={handleAudioReady}
          sakuraPlaying={sakuraPlaying}
          onPauseSakura={pauseSakura}
          onCorrect={() => {
            audio.start();
            setRevealing(true);
          }}
          onUnlock={unlockSite}
          onPhone={openPhone}
          phoneTaken={powered}
        />
      )}
      <Phone
        taken={powered}
        open={phoneOpen}
        onOpen={openPhone}
        onClose={() => setPhoneOpen(false)}
        sakuraPauseSignal={sakuraPauseSignal}
        onSakuraPlayingChange={setSakuraPlaying}
      />
      <div ref={siteRef} className="bg-[#0a1128]">
        <SkyCanvas audio={audio} paused={locked && !revealing} />
        <ScrollHint />
        {!audio.unlocked && (
          <p className="fixed top-5 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-full bg-black/25 px-4 py-2 text-xs text-white backdrop-blur pointer-events-none animate-pulse">
            🔊 आवाज़ के लिए कहीं भी टैप करें
          </p>
        )}
        <SkyOverlay />
        <VolumeControl volume={audio.volume} setVolume={audio.setVolume} unlocked={audio.unlocked} />
      </div>
    </>
  );
}
