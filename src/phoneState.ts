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
