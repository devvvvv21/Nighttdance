// The pictures taken with the phone's camera (and enhanced copies), newest first.
// Kept in this browser's localStorage so they survive reloads, while keeping
// full-resolution enhanced outputs intact in memory when larger than storage quota.
import { useSyncExternalStore } from 'react';

export type Photo = {
  at: number;
  src: string;
  enhanced?: boolean;
  engineLabel?: string;
  scale?: number;
  width?: number;
  height?: number;
};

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

function notify() {
  listeners.forEach((l) => l());
}

function persist(list: Photo[]) {
  // If storage quota is tight, save as many of the newest as will fit.
  for (let keep = list.length; keep > 0; keep--) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, keep)));
      return true;
    } catch {
      // try with one fewer
    }
  }
  return false;
}

export function addPhoto(
  src: string,
  meta?: Omit<Photo, 'at' | 'src'>,
  persistSrc?: string,
) {
  const entry: Photo = { at: Date.now(), src, ...meta };
  photos = [entry, ...photos].slice(0, MOST);

  // Store the lighter fallback copy in localStorage if a huge full-res PNG
  // wouldn't fit, while keeping the crisp full-res `src` live in this session.
  const persisted = persist(photos);
  if (!persisted && persistSrc && persistSrc !== src) {
    const lighterList = [{ ...entry, src: persistSrc }, ...photos.slice(1)];
    persist(lighterList);
  }
  notify();
  return entry;
}

export function getPhotos(): Photo[] {
  return photos;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const usePhotos = () => useSyncExternalStore(subscribe, () => photos);
