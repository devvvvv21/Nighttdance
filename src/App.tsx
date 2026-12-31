import { useCallback, useEffect, useRef, useState } from 'react';
import PinGate from '@/PinGate';
import Phone from '@/Phone';
import Notices from '@/Notices';
import LoadingCurtain from '@/LoadingCurtain';import { useCallback, useEffect, useRef, useState } from 'react';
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
  POV_SWITCH_DELAY_MS,
  PRE_NOTIFY_PAUSE_MS,
  TRANSITION_RISE_SEC,
  TRANSITION_SETTLE_SEC,
  TREE_TOTAL_MAX_MS,
  TREE_TOTAL_MIN_MS,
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
  const totalTargetMs = useRef(
    TREE_TOTAL_MIN_MS + Math.random() * (TREE_TOTAL_MAX_MS - TREE_TOTAL_MIN_MS),
  );
  const totalElapsedMs = useRef(0);
  const totalStartedAt = useRef<number | null>(null);
  const totalDoneRef = useRef(false);
  const completedInBackViewRef = useRef(false);
  const [totalTimeDone, setTotalTimeDone] = useState(false);

  const phoneInterruptedRef = useRef(false);
  const sakuraPlayingRef = useRef(sakuraPlaying);
  sakuraPlayingRef.current = sakuraPlaying;
  const treePovRef = useRef(treePov);
  treePovRef.current = treePov;
  const phoneOpenRef = useRef(phoneOpen);
  phoneOpenRef.current = phoneOpen;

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
    // the table phone shows the cafe song from its very first frame, never the story song
    if (CAFE_SONG_INDEX !== null) {
      setTrackState({ index: CAFE_SONG_INDEX, playing: true, time: 0, duration: 0 });
    }
    setCafeEntrySignal((prev) => ({
      seq: prev.seq + 1,
      targetIndex: CAFE_SONG_INDEX,
      fallbackIndex: CAFE_FALLBACK_SONG_INDEX,
    }));
  }, []);

  const noop = useRef(() => undefined).current;

  // Trigger helper: ONLY ever fire while in POV mode with the phone closed,
  // so the user can never get locked in back view because of the notification.
  const triggerPreNotify = useCallback(() => {
    if (!treePovRef.current || phoneOpenRef.current) return;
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

  // Condition B: track total time spent in the tree-sitting scene (counting BOTH
  // POV and back-view modes). Switching between the two modes NEVER resets this timer.
  useEffect(() => {
    if (storyPhase !== 'idle' || !treeSitting || totalDoneRef.current) return;

    const remaining = Math.max(0, totalTargetMs.current - totalElapsedMs.current);
    totalStartedAt.current = Date.now();
    const id = window.setTimeout(() => {
      totalElapsedMs.current = totalTargetMs.current;
      totalStartedAt.current = null;
      totalDoneRef.current = true;
      // Record whether the user was in back view when Condition B finished
      completedInBackViewRef.current = !treePovRef.current;
      setTotalTimeDone(true);
    }, remaining);

    return () => {
      if (totalStartedAt.current !== null) {
        totalElapsedMs.current += Date.now() - totalStartedAt.current;
        totalStartedAt.current = null;
      }
      window.clearTimeout(id);
    };
  }, [storyPhase, treeSitting]);

  // Condition A (7–8s continuous POV) + safe POV-only delivery of Condition B (18–22s total).
  // The notification must ALWAYS appear in POV mode and never lock the user in back view.
  useEffect(() => {
    if (storyPhase !== 'idle' || !treeSitting) return;

    if (phoneOpen) {
      if (treePov) {
        phoneInterruptedRef.current = true;
      }
      return;
    }

    // Never push notification or start continuous POV timer while in back view
    if (!treePov) {
      return;
    }

    // Condition B already finished (either in back view, in POV, or while phone was open)
    if (totalTimeDone) {
      if (completedInBackViewRef.current) {
        // Completed while in back view -> wait 2 seconds after switching to POV
        const id = window.setTimeout(() => {
          if (!treePovRef.current || phoneOpenRef.current) return;
          completedInBackViewRef.current = false;
          phoneInterruptedRef.current = false;
          triggerPreNotify();
        }, POV_SWITCH_DELAY_MS);
        return () => window.clearTimeout(id);
      }

      if (phoneInterruptedRef.current) {
        const id = window.setTimeout(() => {
          if (!treePovRef.current || phoneOpenRef.current) return;
          phoneInterruptedRef.current = false;
          triggerPreNotify();
        }, POST_CLOSE_DELAY_MS);
        return () => window.clearTimeout(id);
      }

      triggerPreNotify();
      return;
    }

    // If the phone interrupted a POV wait before total time completed, wait briefly after close
    if (phoneInterruptedRef.current) {
      const id = window.setTimeout(() => {
        if (!treePovRef.current || phoneOpenRef.current) return;
        phoneInterruptedRef.current = false;
        triggerPreNotify();
      }, POST_CLOSE_DELAY_MS);
      return () => window.clearTimeout(id);
    }

    // Condition A: fresh continuous 7–8s hold in POV mode (resets whenever leaving POV)
    const id = window.setTimeout(() => {
      if (!treePovRef.current || phoneOpenRef.current) return;
      triggerPreNotify();
    }, povTargetMs.current);

    return () => window.clearTimeout(id);
  }, [storyPhase, treeSitting, treePov, phoneOpen, totalTimeDone, triggerPreNotify]);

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
  POV_SWITCH_DELAY_MS,
  PRE_NOTIFY_PAUSE_MS,
  TRANSITION_RISE_SEC,
  TRANSITION_SETTLE_SEC,
  TREE_TOTAL_MAX_MS,
  TREE_TOTAL_MIN_MS,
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
  const totalTargetMs = useRef(
    TREE_TOTAL_MIN_MS + Math.random() * (TREE_TOTAL_MAX_MS - TREE_TOTAL_MIN_MS),
  );
  const totalElapsedMs = useRef(0);
  const totalStartedAt = useRef<number | null>(null);
  const totalDoneRef = useRef(false);
  const completedInBackViewRef = useRef(false);
  const [totalTimeDone, setTotalTimeDone] = useState(false);

  const phoneInterruptedRef = useRef(false);
  const sakuraPlayingRef = useRef(sakuraPlaying);
  sakuraPlayingRef.current = sakuraPlaying;
  const treePovRef = useRef(treePov);
  treePovRef.current = treePov;
  const phoneOpenRef = useRef(phoneOpen);
  phoneOpenRef.current = phoneOpen;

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

  // Trigger helper: ONLY ever fire while in POV mode with the phone closed,
  // so the user can never get locked in back view because of the notification.
  const triggerPreNotify = useCallback(() => {
    if (!treePovRef.current || phoneOpenRef.current) return;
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

  // Condition B: track total time spent in the tree-sitting scene (counting BOTH
  // POV and back-view modes). Switching between the two modes NEVER resets this timer.
  useEffect(() => {
    if (storyPhase !== 'idle' || !treeSitting || totalDoneRef.current) return;

    const remaining = Math.max(0, totalTargetMs.current - totalElapsedMs.current);
    totalStartedAt.current = Date.now();
    const id = window.setTimeout(() => {
      totalElapsedMs.current = totalTargetMs.current;
      totalStartedAt.current = null;
      totalDoneRef.current = true;
      // Record whether the user was in back view when Condition B finished
      completedInBackViewRef.current = !treePovRef.current;
      setTotalTimeDone(true);
    }, remaining);

    return () => {
      if (totalStartedAt.current !== null) {
        totalElapsedMs.current += Date.now() - totalStartedAt.current;
        totalStartedAt.current = null;
      }
      window.clearTimeout(id);
    };
  }, [storyPhase, treeSitting]);

  // Condition A (7–8s continuous POV) + safe POV-only delivery of Condition B (18–22s total).
  // The notification must ALWAYS appear in POV mode and never lock the user in back view.
  useEffect(() => {
    if (storyPhase !== 'idle' || !treeSitting) return;

    if (phoneOpen) {
      if (treePov) {
        phoneInterruptedRef.current = true;
      }
      return;
    }

    // Never push notification or start continuous POV timer while in back view
    if (!treePov) {
      return;
    }

    // Condition B already finished (either in back view, in POV, or while phone was open)
    if (totalTimeDone) {
      if (completedInBackViewRef.current) {
        // Completed while in back view -> wait 2 seconds after switching to POV
        const id = window.setTimeout(() => {
          if (!treePovRef.current || phoneOpenRef.current) return;
          completedInBackViewRef.current = false;
          phoneInterruptedRef.current = false;
          triggerPreNotify();
        }, POV_SWITCH_DELAY_MS);
        return () => window.clearTimeout(id);
      }

      if (phoneInterruptedRef.current) {
        const id = window.setTimeout(() => {
          if (!treePovRef.current || phoneOpenRef.current) return;
          phoneInterruptedRef.current = false;
          triggerPreNotify();
        }, POST_CLOSE_DELAY_MS);
        return () => window.clearTimeout(id);
      }

      triggerPreNotify();
      return;
    }

    // If the phone interrupted a POV wait before total time completed, wait briefly after close
    if (phoneInterruptedRef.current) {
      const id = window.setTimeout(() => {
        if (!treePovRef.current || phoneOpenRef.current) return;
        phoneInterruptedRef.current = false;
        triggerPreNotify();
      }, POST_CLOSE_DELAY_MS);
      return () => window.clearTimeout(id);
    }

    // Condition A: fresh continuous 7–8s hold in POV mode (resets whenever leaving POV)
    const id = window.setTimeout(() => {
      if (!treePovRef.current || phoneOpenRef.current) return;
      triggerPreNotify();
    }, povTargetMs.current);

    return () => window.clearTimeout(id);
  }, [storyPhase, treeSitting, treePov, phoneOpen, totalTimeDone, triggerPreNotify]);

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
