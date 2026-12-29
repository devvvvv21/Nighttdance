import { useCallback, useRef, useState } from 'react';
import PinGate from '@/PinGate';
import Phone from '@/Phone';
import Notices from '@/Notices';
import LoadingCurtain from '@/LoadingCurtain';

export default function App() {
  const [entered, setEntered] = useState(false); // user lifted the black curtain
  const [gateAudioReady, setGateAudioReady] = useState<Promise<void> | null>(null);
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
  const noop = useRef(() => undefined).current;

  return (
    <>
      <Notices />
      <LoadingCurtain gateAudioReady={gateAudioReady} onEnter={handleEnter} />
      <PinGate
        entered={entered}
        onAudioReady={handleAudioReady}
        sakuraPlaying={sakuraPlaying}
        onPauseSakura={pauseSakura}
        onCorrect={noop}
        onUnlock={noop}
        onPhone={openPhone}
        phoneTaken={powered}
      />
      <Phone
        taken={powered}
        open={phoneOpen}
        onOpen={openPhone}
        onClose={() => setPhoneOpen(false)}
        sakuraPauseSignal={sakuraPauseSignal}
        onSakuraPlayingChange={setSakuraPlaying}
      />
    </>
  );
}
