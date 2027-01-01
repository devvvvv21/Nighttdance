// TESTING ONLY: skip buttons to check changes quickly.
// Delete this file and the site is exactly as before. Anyone who opens the
// site can see these buttons while this file exists.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LETTER_FADE_IN_SEC } from './cafeContent';
import { MOON_RISE_START_SEC, type StoryPhase } from './storyMoment';

const PIN = '1234'; // keep the same as in PinGate.tsx

const PHASES = ['idle', 'pausing', 'notified', 'awaiting_close', 'playing', 'playing_next', 'done'];
const PHONE = ['off', 'boot', 'lock', 'home', 'shutdown'];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const $ = (s: string) => document.querySelector<HTMLElement>(s);
const button = (text: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (b) => b.getAttribute('aria-label') === text || b.textContent?.trim() === text,
  );

async function waitFor<T>(get: () => T | null | undefined | false, what: string, ms = 120_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = get();
    if (v) return v;
    if (Date.now() > end) throw new Error(`stuck at: ${what}`);
    await sleep(150);
  }
}

// ---- reading and setting React's own state, so no other file has to change ----
/* eslint-disable @typescript-eslint/no-explicit-any */
function findState(values: string[]): any {
  const root = document.getElementById('root') as any;
  const key = Object.keys(root).find((k) => k.startsWith('__reactContainer'));
  const queue: any[] = key ? [root[key].stateNode.current] : [];
  while (queue.length) {
    const fiber = queue.shift();
    if (typeof fiber.type === 'function') {
      for (let hook = fiber.memoizedState; hook; hook = hook.next) {
        if (hook.queue?.dispatch && values.includes(hook.memoizedState)) return hook;
      }
    }
    if (fiber.child) queue.push(fiber.child);
    if (fiber.sibling) queue.push(fiber.sibling);
  }
  return null;
}

// walk through the site the normal way until we are sitting under the tree
const atTree = () => $('[aria-label="Switch to POV"], [aria-label="Switch to back view"]');

async function goToTree() {
  if (atTree()) return;
  const lift = button('Lift the curtain');
  if (lift) {
    await waitFor(() => !lift.disabled, 'loading');
    lift.click();
    await sleep(1800);
  }
  if (!button('Sit under the tree')) {
    const phone = button('Pick up the phone');
    if (phone) {
      phone.click();
      await sleep(900);
      $('[role="dialog"][aria-label="Phone"]')?.parentElement?.click(); // put it away
      await sleep(900);
    }
    const look = button('दूरबीन से देखो');
    look?.click();
    const slider = await waitFor(() => $('[role="slider"][aria-label="Zoom"]'), 'zoom');
    while (slider.getAttribute('aria-valuenow') !== '4') {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await sleep(600);
    }
    // type the PIN once its card has appeared
    await sleep(3800);
    for (const digit of PIN) {
      button(digit)?.click();
      await sleep(250);
    }
  }
  (await waitFor(() => button('Sit under the tree'), 'PIN', 20_000)).click();
  await waitFor(atTree, 'tree');
  await sleep(1200);
}

async function play(phase: StoryPhase, from: number) {
  await goToTree();
  const story = findState(PHASES);
  if (!story) throw new Error('story state not found');
  const fog = story.next; // "fogCleared" is declared right after "storyPhase" in App.tsx
  findState(PHONE)?.queue.dispatch('home'); // the music only plays while the phone is on

  story.queue.dispatch('idle');
  await sleep(150);
  fog?.queue?.dispatch(phase !== 'playing');
  story.queue.dispatch(phase);
  await sleep(600);

  const audio = await waitFor(() => document.querySelector('audio'), 'music');
  await waitFor(() => audio.readyState >= 1, 'song', 30_000);
  audio.currentTime = from;
  await audio.play().catch(() => {
    throw new Error('tap the button once more for sound');
  });
}

function DevSkip() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const run = (phase: StoryPhase, from: number) => async () => {
    setBusy(true);
    setNote('Skipping…');
    try {
      await play(phase, from);
      setNote('');
      setOpen(false);
    } catch (err) {
      setNote((err as Error).message);
    }
    setBusy(false);
  };

  const style = 'rounded-full bg-white px-3 py-2 text-xs font-medium text-black shadow-lg disabled:opacity-50';
  return (
    <div style={{ position: 'fixed', left: 8, top: '42%', zIndex: 2147483647 }} className="flex flex-col items-start gap-2">
      <button type="button" className={`${style} opacity-70`} onClick={() => setOpen((o) => !o)}>
        {open ? '✕' : '⏭'}
      </button>
      {open && (
        <>
          <button type="button" disabled={busy} className={style} onClick={run('playing', 0)}>
            Aaj Din Chadheya
          </button>
          <button type="button" disabled={busy} className={style} onClick={run('playing_next', 0)}>
            Bade Achhe
          </button>
          <button
            type="button"
            disabled={busy}
            className={style}
            onClick={run('playing_next', MOON_RISE_START_SEC - 15)}
          >
            Moonrise −15s
          </button>
          <button
            type="button"
            disabled={busy}
            className={style}
            onClick={run('playing_next', Math.max(0, LETTER_FADE_IN_SEC - 5))}
          >
            Letter −5s
          </button>
        </>
      )}
      {note && <span className="rounded bg-black/70 px-2 py-1 text-[11px] text-white">{note}</span>}
    </div>
  );
}

const holder = document.createElement('div');
holder.className = 'dev-skip-controls';
document.body.appendChild(holder);
createRoot(holder).render(<DevSkip />);
