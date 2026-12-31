import { useSyncExternalStore } from 'react';

// true once the phone has been switched on and has shown its lock screen
let reached = false;
const listeners = new Set<() => void>();

export function markLockScreenReached() {
  if (reached) return;
  reached = true;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useLockScreenReached() {
  return useSyncExternalStore(subscribe, () => reached);
}

// A touch on the lock screen only moves the lock screen. When it unlocks, the
// browser can still send a click to the app underneath, so that click is dropped.
const PHONE = "[role='dialog'][aria-label='Phone']";
let onLockScreen = false;
let blockUntil = 0;

window.addEventListener(
  'pointerdown',
  (e) => {
    // the lock screen carries z-30 only while locked
    onLockScreen = !!(e.target as Element).closest(`${PHONE} .bg-black.z-30`);
    blockUntil = 0;
  },
  true,
);

const endLockTouch = () => {
  if (!onLockScreen) return;
  onLockScreen = false;
  blockUntil = performance.now() + 450;
};
window.addEventListener('pointerup', endLockTouch, true);
window.addEventListener('pointercancel', endLockTouch, true);

window.addEventListener(
  'click',
  (e) => {
    // e.detail is 0 for keyboard clicks, which are left alone
    if (e.detail === 0 || performance.now() > blockUntil) return;
    if (!(e.target as Element).closest(PHONE)) return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);
