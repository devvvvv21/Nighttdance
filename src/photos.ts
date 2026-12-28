// The pictures taken with the phone's camera, newest first. They are kept in
// this browser, so they are still there after a reload.
import { useSyncExternalStore } from 'react';

export type Photo = { at: number; src: string };

const KEY = 'sakura-photos';
const MOST = 30; // browsers give a site only a little room

function read(): Photo[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

let photos = read();
const listeners = new Set<() => void>();

export function addPhoto(src: string) {
  photos = [{ at: Date.now(), src }, ...photos].slice(0, MOST);
  // if the room runs out, save as many of the newest as will fit
  for (let keep = photos.length; keep > 0; keep--) {
    try {
      localStorage.setItem(KEY, JSON.stringify(photos.slice(0, keep)));
      break;
    } catch {
      // try with one fewer
    }
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const usePhotos = () => useSyncExternalStore(subscribe, () => photos);
