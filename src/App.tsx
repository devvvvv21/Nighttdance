import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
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

export default function App() {
  const audio = useAmbientAudio();

  return (
    <div className="bg-[#0a1128]">
      <SkyCanvas audio={audio} />
      <ScrollHint />
      <SkyOverlay />
      <button
        onClick={audio.toggleMute}
        className="fixed bottom-6 right-6 z-30 p-3 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-white/80 hover:bg-white/20 hover:text-white transition-colors"
        aria-label={audio.unlocked ? (audio.muted ? 'Unmute ambient sound' : 'Mute ambient sound') : 'Start ambient sound'}
        title={audio.unlocked ? (audio.muted ? 'Unmute ambient sound' : 'Mute ambient sound') : 'Start ambient sound'}
      >
        {audio.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
    </div>
  );
}
