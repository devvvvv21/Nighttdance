// Wallpaper collections for the phone's Lock Screen and Home Screen.
// The selected collection is persisted in this browser, defaulting to Spider-Man.
import { useSyncExternalStore } from 'react';
import spidermanLock from './wallpapers/spiderman-lock.webp';
import spidermanHome from './wallpapers/spiderman-home.webp';
import devLock from './wallpapers/dev-lock.webp';
import devHome from './wallpapers/dev-home.webp';
import viratLock from './wallpapers/virat-lock.webp';
import viratHome from './wallpapers/virat-home.webp';
import rohitLock from './wallpapers/rohit-lock.webp';
import rohitHome from './wallpapers/rohit-home.webp';
import ronaldoLock from './wallpapers/ronaldo-lock.webp';
import ronaldoHome from './wallpapers/ronaldo-home.webp';
import neymarLock from './wallpapers/neymar-lock.webp';
import neymarHome from './wallpapers/neymar-home.webp';

export type WallpaperId = 'spiderman' | 'dev' | 'virat' | 'rohit' | 'ronaldo' | 'neymar';

export type WallpaperSlot = {
  src: string;
  position: string;
  light: boolean; // true when top chrome / labels should use dark ink
  scrim?: string; // optional gradient overlay for crisp text readability
};

export type WallpaperCollection = {
  id: WallpaperId;
  name: string;
  subtitle: string;
  accent: string;
  lock: WallpaperSlot;
  home: WallpaperSlot;
};

export const DEFAULT_WALLPAPER_ID: WallpaperId = 'spiderman';

export const WALLPAPERS: WallpaperCollection[] = [
  {
    id: 'spiderman',
    name: 'Spider-Man',
    subtitle: 'Friendly Neighborhood',
    accent: '#e11d48',
    lock: {
      src: spidermanLock,
      position: '50% 45%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.38) 100%)',
    },
    home: {
      src: spidermanHome,
      position: '38% 50%',
      light: true,
    },
  },
  {
    id: 'dev',
    name: 'Dev',
    subtitle: 'DEV · 21',
    accent: '#22d3ee',
    lock: {
      src: devLock,
      position: '50% 35%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.08) 42%, rgba(0,0,0,0.36) 100%)',
    },
    home: {
      src: devHome,
      position: '50% 45%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.28) 26%, rgba(0,0,0,0) 40%)',
    },
  },
  {
    id: 'virat',
    name: 'Virat Kohli',
    subtitle: 'King Kohli · 18',
    accent: '#60a5fa',
    lock: {
      src: viratLock,
      position: '50% 72%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.08) 46%, rgba(0,0,0,0.48) 100%)',
    },
    home: {
      src: viratHome,
      position: '50% 55%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0) 30%)',
    },
  },
  {
    id: 'rohit',
    name: 'Rohit Sharma',
    subtitle: 'Hitman · 45',
    accent: '#fb923c',
    lock: {
      src: rohitLock,
      position: '50% 55%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(15,23,42,0.32) 0%, rgba(0,0,0,0.06) 46%, rgba(0,0,0,0.25) 100%)',
    },
    home: {
      src: rohitHome,
      position: '50% 50%',
      light: false,
    },
  },
  {
    id: 'ronaldo',
    name: 'Cristiano Ronaldo',
    subtitle: 'CR7 · 7',
    accent: '#ef4444',
    lock: {
      src: ronaldoLock,
      position: '62% 50%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.08) 46%, rgba(0,0,0,0.28) 100%)',
    },
    home: {
      src: ronaldoHome,
      position: '50% 50%',
      light: false,
    },
  },
  {
    id: 'neymar',
    name: 'Neymar',
    subtitle: 'NJ10 · 11',
    accent: '#facc15',
    lock: {
      src: neymarLock,
      position: '50% 55%',
      light: false,
    },
    home: {
      src: neymarHome,
      position: '50% 50%',
      light: false,
      scrim: 'linear-gradient(to bottom, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0) 28%)',
    },
  },
];

const KEY = 'sakura-wallpaper-v2';

const isWallpaperId = (value: unknown): value is WallpaperId =>
  WALLPAPERS.some((w) => w.id === value);

function read(): WallpaperId {
  try {
    const saved = localStorage.getItem(KEY);
    return isWallpaperId(saved) ? saved : DEFAULT_WALLPAPER_ID;
  } catch {
    return DEFAULT_WALLPAPER_ID;
  }
}

let activeId: WallpaperId = read();
const listeners = new Set<() => void>();

export function getActiveWallpaperId(): WallpaperId {
  return activeId;
}

export function getWallpaperById(id: WallpaperId): WallpaperCollection {
  return WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];
}

// Every lock and home wallpaper image so the initial loading curtain can
// download and decode all 12 before the user enters the scene.
export const ALL_WALLPAPER_IMAGES: string[] = WALLPAPERS.flatMap((w) => [
  w.lock.src,
  w.home.src,
]);

export function setWallpaperId(id: WallpaperId) {
  if (!isWallpaperId(id) || id === activeId) return;
  activeId = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // ignore storage errors
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useWallpaperId = () => useSyncExternalStore(subscribe, () => activeId);

export function useWallpaper(): WallpaperCollection {
  return getWallpaperById(useWallpaperId());
}
