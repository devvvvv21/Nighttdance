import { useCallback, useEffect, useRef, useState } from 'react';
import PinGate from '@/PinGate';
import Phone from '@/Phone';
import Notices from '@/Notices';
import LoadingCurtain from '@/LoadingCurtain';
import {
  AAJ_DIN_CHADHEYA_VOCAL_AT,
  POST_CLOSE_DELAY_MS,
  POV_HOLD_MAX_MS,
  POV_HOLD_MIN_MS,
  PRE_NOTIFY_PAUSE_MS,
  type StoryPhase,
} from '@/storyMoment';

export default function App() {
  const [entered, setEntered] = useState(false); // user lifted the black curtain
  const [gateAudioReady, setGateAudioReady] = useState<Promise<void> | null>(null);
  const [powered, setPowered] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [sakuraPlaying, setSakuraPlaying] = useState(false);
  const [sakuraPauseSignal, setSakuraPauseSignal] = useState(0);

  // Tree-sitting POV & "Aaj Din Chadheya" story moment state
  const [treeSitting, setTreeSitting] = useState(false);
  const [treePov, setTreePov] = useState(false);
  const [storyPhase, setStoryPhase] = useState<StoryPhase>('idle');
  const [fogCleared, setFogCleared] = useState(false);

  const povTargetMs = useRef(
    POV_HOLD_MIN_MS + Math.random() * (POV_HOLD_MAX_MS - POV_HOLD_MIN_MS),
  );
  const povAccumMs = useRef(0);
  const povStartedAt = useRef<number | null>(null);
  const phoneInterruptedRef = useRef(false);
  const sakuraPlayingRef = useRef(sakuraPlaying);
  sakuraPlayingRef.current = sakuraPlaying;

  const openPhone = useCallback(() => {
    setPowered(true);
    setPhoneOpen(true);
  }, []);
  const closePhone = useCallback(() => {
    setPhoneOpen(false);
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
  const handleToggleTreePov = useCallback(() => {
    setTreePov((p) => !p);
  }, []);
  const handleStoryAwaitClose = useCallback(() => {
    setStoryPhase('awaiting_close');
  }, []);
  const handleStoryEnded = useCallback(() => {
    setStoryPhase('done');
  }, []);
  const handleStoryTime = useCallback((seconds: number) => {
    if (seconds >= AAJ_DIN_CHADHEYA_VOCAL_AT) {
      setFogCleared(true);
    }
  }, []);

  const noop = useRef(() => undefined).current;

  // Trigger helper: pause any currently playing Sakura song ~2.5s before showing notification
  const triggerPreNotify = useCallback(() => {
    setPowered(true);
    if (sakuraPlayingRef.current) {
      setStoryPhase('pausing');
      pauseSakura();
    } else {
      setStoryPhase('notified');
    }
  }, [pauseSakura]);

  // Finish the short pause gap before revealing the notification dot
  useEffect(() => {
    if (storyPhase !== 'pausing') return;
    if (phoneOpen) {
      // Wait until the user closes the phone again
      phoneInterruptedRef.current = true;
      return;
    }
    const id = window.setTimeout(() => {
      setPowered(true);
      setStoryPhase('notified');
    }, PRE_NOTIFY_PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [storyPhase, phoneOpen]);

  // Hold 22–25s in the tree-sitting POV without opening the phone to trigger notification.
  // If the user opens the phone while waiting in POV, wait 5s after closing the phone
  // (restarting that 5s countdown if they re-open it before 5s passes).
  useEffect(() => {
    if (storyPhase !== 'idle' || !treeSitting) return;

    if (phoneOpen) {
      if (povStartedAt.current !== null) {
        povAccumMs.current += Date.now() - povStartedAt.current;
        povStartedAt.current = null;
      }
      if (treePov || povAccumMs.current > 0) {
        phoneInterruptedRef.current = true;
      }
      return;
    }

    if (!treePov) {
      if (povStartedAt.current !== null) {
        povAccumMs.current += Date.now() - povStartedAt.current;
        povStartedAt.current = null;
      }
      return;
    }

    // If the phone was opened during the POV wait, use the 5s post-close delay
    if (phoneInterruptedRef.current) {
      const id = window.setTimeout(() => {
        phoneInterruptedRef.current = false;
        triggerPreNotify();
      }, POST_CLOSE_DELAY_MS);
      return () => window.clearTimeout(id);
    }

    // Otherwise count continuous POV hold time toward 22–25s
    const remaining = Math.max(0, povTargetMs.current - povAccumMs.current);
    povStartedAt.current = Date.now();
    const id = window.setTimeout(() => {
      povAccumMs.current = povTargetMs.current;
      povStartedAt.current = null;
      triggerPreNotify();
    }, remaining);
    return () => {
      if (povStartedAt.current !== null) {
        povAccumMs.current += Date.now() - povStartedAt.current;
        povStartedAt.current = null;
      }
      window.clearTimeout(id);
    };
  }, [storyPhase, treeSitting, treePov, phoneOpen, triggerPreNotify]);

  // Once the user taps Play on Aaj Din Chadheya (one-time prompt) and closes the phone,
  // immediately start playing the song and lock Sakura until it finishes.
  useEffect(() => {
    if (storyPhase === 'awaiting_close' && !phoneOpen) {
      setStoryPhase('playing');
    }
  }, [storyPhase, phoneOpen]);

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
        treePov={treePov}
        fogCleared={fogCleared}
        onToggleTreePov={handleToggleTreePov}
        onTreeSitChange={setTreeSitting}
      />
      <Phone
        taken={powered}
        open={phoneOpen}
        onOpen={openPhone}
        onClose={closePhone}
        sakuraPauseSignal={sakuraPauseSignal}
        onSakuraPlayingChange={setSakuraPlaying}
        storyPhase={storyPhase}
        onStoryAwaitClose={handleStoryAwaitClose}
        onStoryEnded={handleStoryEnded}
        onStoryTime={handleStoryTime}
      />
    </>
  );
}
