import { useCallback, useEffect, useRef, useState } from 'react';
import PinGate from '@/PinGate';
import Phone from '@/Phone';
import Notices from '@/Notices';
import LoadingCurtain from '@/LoadingCurtain';
import LetterOverlay from '@/LetterOverlay';
import CafeView, { type CafeTrackState } from '@/CafeView';
import InkReveal from '@/InkReveal';
import {
  CAFE_FALLBACK_SONG_INDEX,
  CAFE_SONG_INDEX,
  LETTER_FADE_IN_SEC,
} from '@/cafeContent';
import {
  AAJ_DIN_CHADHEYA_VOCAL_AT,
  POST_CLOSE_DELAY_MS,
  POV_HOLD_MAX_MS,
  POV_HOLD_MIN_MS,
  PRE_NOTIFY_PAUSE_MS,
  TRANSITION_RISE_SEC,
  TRANSITION_SETTLE_SEC,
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

  // Letter -> Cafe -> Fluid Black Ink Finale state
  const [letterVisible, setLetterVisible] = useState(false);
  const [inCafe, setInCafe] = useState(false);
  const [phoneOnTable, setPhoneOnTable] = useState(true);
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [inkActive, setInkActive] = useState(false);
  const [volumeScale, setVolumeScale] = useState(1);
  const [cafeEntrySignal, setCafeEntrySignal] = useState<{
    seq: number;
    targetIndex: number | null;
    fallbackIndex: number;
  }>({ seq: 0, targetIndex: CAFE_SONG_INDEX, fallbackIndex: CAFE_FALLBACK_SONG_INDEX });
  const [trackState, setTrackState] = useState<CafeTrackState>({
    index: CAFE_FALLBACK_SONG_INDEX,
    playing: false,
    time: 0,
    duration: 0,
  });

  // Updated at 10Hz by MusicPlayer so TreeSitView can animate at 60fps with zero extra re-renders
  const storyTimeRef = useRef(0);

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
    // Once the notification has arrived, the user is locked in POV mode
    if (storyPhase !== 'idle') return;
    setTreePov((p) => !p);
  }, [storyPhase]);
  const handleStoryAwaitClose = useCallback(() => {
    setStoryPhase('awaiting_close');
  }, []);
  const handleStoryAdvanceNext = useCallback(() => {
    storyTimeRef.current = 0;
    setFogCleared(true);
    setStoryPhase('playing_next');
  }, []);
  const handleStoryEnded = useCallback(() => {
    setStoryPhase('done');
    setFogCleared(true);
    // Keep the letter visible if it hadn't appeared yet
    setLetterVisible((prev) => prev || !inCafe);
  }, [inCafe]);
  const handleStoryTime = useCallback((seconds: number) => {
    storyTimeRef.current = seconds;
    if (
      storyPhase === 'playing' &&
      seconds >= AAJ_DIN_CHADHEYA_VOCAL_AT + TRANSITION_RISE_SEC + TRANSITION_SETTLE_SEC
    ) {
      setFogCleared(true);
    }
    // Fade in the beige letter right as "hmmmm" starts at 4:50 of Song 6
    if (
      storyPhase === 'playing_next' &&
      !inCafe &&
      !inkActive &&
      seconds >= LETTER_FADE_IN_SEC
    ) {
      setLetterVisible(true);
    }
  }, [storyPhase, inCafe, inkActive]);

  const handleWannaDrink = useCallback(() => {
    setLetterVisible(false);
    setPhoneOpen(false);
    setPowered(true);
    setInCafe(true);
    setPhoneOnTable(true);
    setEndDialogOpen(false);
    setCafeEntrySignal((prev) => ({
      seq: prev.seq + 1,
      targetIndex: CAFE_SONG_INDEX,
      fallbackIndex: CAFE_FALLBACK_SONG_INDEX,
    }));
  }, []);

  const noop = useRef(() => undefined).current;

  // Trigger helper: lock into POV and pause any playing Sakura song ~2.5s before notification
  const triggerPreNotify = useCallback(() => {
    setPowered(true);
    setTreePov(true);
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
      phoneInterruptedRef.current = true;
      return;
    }
    const id = window.setTimeout(() => {
      setPowered(true);
      setTreePov(true);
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
  // immediately start playing the song and lock both phone & Sakura until it finishes.
  useEffect(() => {
    if (storyPhase === 'awaiting_close' && !phoneOpen) {
      storyTimeRef.current = 0;
      setTreePov(true);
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
        phoneOpen={phoneOpen}
        treePov={storyPhase === 'idle' ? treePov : true}
        fogCleared={fogCleared}
        storyPhase={storyPhase}
        storyTimeRef={storyTimeRef}
        onToggleTreePov={handleToggleTreePov}
        onTreeSitChange={setTreeSitting}
      />
      <LetterOverlay
        visible={letterVisible && !inCafe && !inkActive}
        onWannaDrink={handleWannaDrink}
      />
      <CafeView
        open={inCafe}
        phoneOnTable={phoneOnTable}
        phoneOpen={phoneOpen}
        track={trackState}
        inkActive={inkActive}
        onPickUpPhone={() => {
          setPowered(true);
          setPhoneOpen(true);
        }}
        onRequestFinish={() => setEndDialogOpen(true)}
        confirmOpen={endDialogOpen}
        onKeepGoing={() => setEndDialogOpen(false)}
        onConfirmFinish={() => {
          setEndDialogOpen(false);
          setPhoneOpen(false);
          setInkActive(true);
        }}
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
        onStoryAdvanceNext={handleStoryAdvanceNext}
        onStoryEnded={handleStoryEnded}
        onStoryTime={handleStoryTime}
        inCafe={inCafe}
        phoneOnTable={phoneOnTable}
        onPlaceOnTable={() => setPhoneOnTable(true)}
        onKeepInHand={() => setPhoneOnTable(false)}
        onTrackState={setTrackState}
        cafeEntrySignal={cafeEntrySignal}
        volumeScale={volumeScale}
      />
      <InkReveal active={inkActive} onVolumeScale={setVolumeScale} />
    </>
  );
}
