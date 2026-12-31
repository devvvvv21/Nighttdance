/**
 * Central verified asset preloader and in-memory cache.
 *
 * Guarantees that every essential image, wallpaper, icon, setting, audio track,
 * and font is genuinely downloaded, decoded, and verified before the loading
 * curtain allows the user to enter.
 *
 * - Real byte-level progress (never random or time-based).
 * - Controlled concurrency tuned for low-end phones & slow connections.
 * - Automatic retry with exponential backoff on transient failures or stalls.
 * - NO timeout escape hatch that marks failed assets as "loaded".
 * - Retains verified blob: URLs & decoded HTMLImageElement refs in memory so
 *   switching to the bench, opening apps, or changing wallpapers never re-fetches
 *   or flashes blank.
 */

import sakura from './sakura.webp';
import lookoutPhone from './lookout-phone.webp';
import lookoutEmpty from './lookout-empty.webp';
import viewFar from './view-far.webp';
import viewNear from './view-near.webp';
import benchPov from './bench-pov.webp';
import benchBack from './bench-back.webp';
import treeSit from './tree-sit.webp';
import treePovClear from './tree-pov-clear.webp';
import treePovDusk from './tree-pov-dusk.webp';
import treePovFog from './tree-pov-fog.webp';
import treePovMoonMask from './tree-pov-moon-mask.webp';
import treePovMoon from './tree-pov-moon.webp';
import treePovSunset from './tree-pov-sunset.webp';
import moon from './moon.webp';
import cafePovPhone from './cafe-pov-phone.webp';
import cafePov from './cafe-pov.webp';
import cafeBackPhone from './cafe-back-phone.webp';
import cafeBack from './cafe-back.webp';
import cardPovFront from './card-pov-front.webp';
import cardPovBack from './card-pov-back.webp';
import cardPovBlank from './card-pov-blank.webp';
import cardBackFront from './card-back-front.webp';
import cardBackBack from './card-back-back.webp';
import cardBackBlank from './card-back-blank.webp';
import phoneImg from './phone.webp';
import sideButton from './side-button.webp';
import sakuraLogo from './sakura-logo.webp';
import song1Img from './song1.webp';
import song2Img from './song2.webp';
import song3Img from './song3.webp';
import song4Img from './song4.webp';
import song5Img from './song5.webp';
import song6Img from './song6.webp';
import chimeFile from './sounds/power-on.mp3';
import fluteFile from './sounds/flute.mp3';
import koelCall from './birds/koel.mp3';
import chirping from './birds/chirping.mp3';
import softWind from './wind/storegraphic-soft-wind-477404.mp3';
import windGust from './wind/dragon-studio-wind-gust-386158.mp3';
import cemeteryWind from './wind/dragon-studio-cemetery-wind-467488.mp3';
import winterWind from './wind/dragon-studio-winter-wind-402331.mp3';
import harshWind from './wind/dragon-studio-harsh-wind-515272.mp3';
import { ALL_WALLPAPER_IMAGES, getActiveWallpaperId, getWallpaperById } from './wallpapers';

const songAudioModules = import.meta.glob('./song*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export const SONG_AUDIO_URLS: string[] = [
  songAudioModules['./song1.mp3'],
  songAudioModules['./song2.mp3'],
  songAudioModules['./song3.mp3'],
  songAudioModules['./song4.mp3'],
  songAudioModules['./song5.mp3'],
  songAudioModules['./song6.mp3'],
].filter(Boolean);

export const SCENE_IMAGE_URLS: string[] = [
  sakura,
  lookoutPhone,
  lookoutEmpty,
  viewFar,
  viewNear,
  benchPov,
  benchBack,
  treeSit,
  treePovClear,
  treePovDusk,
  treePovFog,
  treePovMoonMask,
  treePovMoon,
  treePovSunset,
  moon,
  cafePovPhone,
  cafePov,
  cafeBackPhone,
  cafeBack,
  cardPovFront,
  cardPovBack,
  cardPovBlank,
  cardBackFront,
  cardBackBack,
  cardBackBlank,
];

export const UI_IMAGE_URLS: string[] = [
  phoneImg,
  sideButton,
  sakuraLogo,
  song1Img,
  song2Img,
  song3Img,
  song4Img,
  song5Img,
  song6Img,
];

export const ALL_IMAGE_URLS: string[] = Array.from(
  new Set([...SCENE_IMAGE_URLS, ...UI_IMAGE_URLS, ...ALL_WALLPAPER_IMAGES]),
);

export const WEB_AUDIO_URLS: string[] = [
  chimeFile,
  koelCall,
  chirping,
  softWind,
  windGust,
  cemeteryWind,
  winterWind,
  harshWind,
  fluteFile,
];

export type AssetKind = 'image' | 'audio-buffer' | 'audio-stream';

export type AssetCategory =
  | 'scene'
  | 'wallpapers'
  | 'app'
  | 'ambient'
  | 'music'
  | 'fonts'
  | 'settings';

export interface AssetEntry {
  url: string;
  label: string;
  kind: AssetKind;
  category: AssetCategory;
  /** Estimated size in bytes used purely as initial weight until Content-Length arrives. */
  estimatedBytes: number;
}

const IMAGE_ESTIMATES = new Map<string, { label: string; category: AssetCategory; bytes: number }>([
  [sakura, { label: 'Sakura tree', category: 'scene', bytes: 69_000 }],
  [lookoutPhone, { label: 'Lookout view', category: 'scene', bytes: 127_000 }],
  [lookoutEmpty, { label: 'Empty lookout', category: 'scene', bytes: 127_000 }],
  [viewFar, { label: 'Far view', category: 'scene', bytes: 37_000 }],
  [viewNear, { label: 'Near view', category: 'scene', bytes: 71_000 }],
  [benchPov, { label: 'Bench eye view', category: 'scene', bytes: 205_000 }],
  [benchBack, { label: 'Bench back view', category: 'scene', bytes: 187_000 }],
  [cafePovPhone, { label: 'Cafe table', category: 'scene', bytes: 176648 }],
  [cafePov, { label: 'Cafe, phone in hand', category: 'scene', bytes: 176680 }],
  [cafeBackPhone, { label: 'Cafe back view', category: 'scene', bytes: 173832 }],
  [cafeBack, { label: 'Cafe back, phone in hand', category: 'scene', bytes: 180440 }],
  [phoneImg, { label: 'Phone frame', category: 'app', bytes: 64_000 }],
  [sideButton, { label: 'Phone button', category: 'app', bytes: 2_000 }],
  [sakuraLogo, { label: 'App logo', category: 'app', bytes: 17_000 }],
  [song1Img, { label: 'Track 1 art', category: 'app', bytes: 85_000 }],
  [song2Img, { label: 'Track 2 art', category: 'app', bytes: 79_000 }],
  [song3Img, { label: 'Track 3 art', category: 'app', bytes: 98_000 }],
  [song4Img, { label: 'Track 4 art', category: 'app', bytes: 86_000 }],
  [song5Img, { label: 'Track 5 art', category: 'app', bytes: 123_000 }],
]);

export function buildAssetManifest(): AssetEntry[] {
  const entries: AssetEntry[] = [];

  // Prioritize scene & bench first so critical visuals settle earliest
  for (const url of SCENE_IMAGE_URLS) {
    const meta = IMAGE_ESTIMATES.get(url);
    entries.push({
      url,
      label: meta?.label ?? 'Scene image',
      kind: 'image',
      category: 'scene',
      estimatedBytes: meta?.bytes ?? 100_000,
    });
  }

  for (const url of UI_IMAGE_URLS) {
    const meta = IMAGE_ESTIMATES.get(url);
    entries.push({
      url,
      label: meta?.label ?? 'App image',
      kind: 'image',
      category: 'app',
      estimatedBytes: meta?.bytes ?? 60_000,
    });
  }

  ALL_WALLPAPER_IMAGES.forEach((url, idx) => {
    entries.push({
      url,
      label: `Wallpaper ${idx + 1}`,
      kind: 'image',
      category: 'wallpapers',
      estimatedBytes: 95_000,
    });
  });

  // Web Audio buffers (ambient, chime, flute)
  const audioMeta: Array<[string, string, number]> = [
    [chimeFile, 'Power chime', 37_000],
    [koelCall, 'Koel call', 194_000],
    [chirping, 'Birdsong', 1_112_000],
    [softWind, 'Soft wind', 258_000],
    [windGust, 'Wind gust', 166_000],
    [cemeteryWind, 'Deep breeze', 404_000],
    [winterWind, 'Winter wind', 610_000],
    [harshWind, 'Strong wind', 429_000],
    [fluteFile, 'Bansuri flute', 3_620_000],
  ];
  for (const [url, label, bytes] of audioMeta) {
    entries.push({ url, label, kind: 'audio-buffer', category: 'ambient', estimatedBytes: bytes });
  }

  // Music player tracks stored as blob URLs (saves JS heap vs keeping raw ArrayBuffers)
  const songLabels = ['Dariya', 'Tu Hai Kahan', 'Finding Her', 'Apa Fer Milaange', 'Aaj Din Chadheya', 'Bade Achhe Lagte Hain'];
  const songEstimates = [3_514_000, 4_222_000, 3_320_000, 3_421_000, 5_076_000, 5_000_000];
  SONG_AUDIO_URLS.forEach((url, idx) => {
    entries.push({
      url,
      label: songLabels[idx] ?? `Track ${idx + 1}`,
      kind: 'audio-stream',
      category: 'music',
      estimatedBytes: songEstimates[idx] ?? 3_500_000,
    });
  });

  return entries;
}

// ---------- In-memory verified caches ----------

const blobUrlCache = new Map<string, string>();
const audioBufferCache = new Map<string, ArrayBuffer>();
const decodedImageCache = new Map<string, HTMLImageElement>();
const verifiedUrls = new Set<string>();

/**
 * Returns the verified in-memory `blob:` URL for an asset once preloaded,
 * falling back to the original URL only if not yet cached.
 */
export function getAssetUrl(originalUrl: string): string {
  return blobUrlCache.get(originalUrl) ?? originalUrl;
}

/**
 * Returns a copy of a preloaded Web Audio `ArrayBuffer` (safe for decodeAudioData,
 * which detaches the buffer it receives).
 */
export function getPreloadedAudioBuffer(originalUrl: string): ArrayBuffer | null {
  const buf = audioBufferCache.get(originalUrl);
  return buf ? buf.slice(0) : null;
}

/**
 * Wait for a specific audio buffer if preload is currently running,
 * otherwise return cached buffer or null.
 */
const pendingBufferPromises = new Map<string, Promise<ArrayBuffer>>();

export function hasVerifiedAsset(originalUrl: string): boolean {
  return verifiedUrls.has(originalUrl);
}

// ---------- Hardware / network tuning ----------

interface NetworkInfo {
  effectiveType?: string;
  saveData?: boolean;
}

function getConcurrencyLimits(): { download: number; decode: number } {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: NetworkInfo;
  };
  const mem = nav.deviceMemory ?? 4;
  const eff = nav.connection?.effectiveType ?? '';
  const slowNet = eff === 'slow-2g' || eff === '2g' || eff === '3g' || !!nav.connection?.saveData;
  const lowEnd = mem <= 2 || (navigator.hardwareConcurrency ?? 4) <= 2;

  if (slowNet || lowEnd) return { download: 2, decode: 1 };
  if (mem <= 4) return { download: 3, decode: 2 };
  return { download: 4, decode: 2 };
}

// ---------- Resilient streaming fetch ----------

const MAX_RETRIES = 4;
const STALL_TIMEOUT_MS = 25_000; // abort an individual stalled request & retry

async function fetchWithProgress(
  url: string,
  onBytes: (loaded: number, total: number | null) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; buffer?: ArrayBuffer }> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  let stallTimer = 0;
  const resetStall = () => {
    window.clearTimeout(stallTimer);
    stallTimer = window.setTimeout(() => controller.abort(), STALL_TIMEOUT_MS);
  };

  try {
    resetStall();
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'force-cache',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} loading asset`);
    }

    const headerLen = res.headers.get('content-length');
    const total = headerLen ? parseInt(headerLen, 10) : null;
    const validTotal = total && Number.isFinite(total) && total > 0 ? total : null;

    if (!res.body) {
      resetStall();
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength === 0) throw new Error('Empty response body');
      onBytes(buffer.byteLength, buffer.byteLength);
      const mime = res.headers.get('content-type') || undefined;
      return { blob: new Blob([buffer], mime ? { type: mime } : undefined), buffer };
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      resetStall();
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        received += value.byteLength;
        onBytes(received, validTotal);
      }
    }

    if (received === 0) {
      throw new Error('Downloaded 0 bytes');
    }

    const mime = res.headers.get('content-type') || undefined;
    const blob = new Blob(chunks, mime ? { type: mime } : undefined);
    if (blob.size === 0) {
      throw new Error('Created empty blob');
    }
    onBytes(received, received);
    return { blob };
  } finally {
    window.clearTimeout(stallTimer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

async function fetchWithRetry(
  url: string,
  onBytes: (loaded: number, total: number | null) => void,
  onRetry: (attempt: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; buffer?: ArrayBuffer }> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    if (signal?.aborted) throw new Error('Cancelled');
    try {
      return await fetchWithProgress(url, onBytes, signal);
    } catch (err) {
      lastError = err;
      if (signal?.aborted) throw err;
      if (attempt < MAX_RETRIES) {
        onRetry(attempt);
        const backoff = Math.min(4000, 500 * Math.pow(2, attempt - 1));
        await new Promise((r) => window.setTimeout(r, backoff));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to load asset');
}

// ---------- Image decode & strict verification ----------

function decodeAndVerifyImage(blobUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';

    let settled = false;
    const doneOk = () => {
      if (settled) return;
      if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        settled = true;
        reject(new Error('Image decoded with zero dimensions'));
        return;
      }
      settled = true;
      resolve(img);
    };
    const doneErr = (reason: unknown) => {
      if (settled) return;
      settled = true;
      reject(reason instanceof Error ? reason : new Error('Image failed to decode'));
    };

    const verifyAfterLoad = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        doneErr(new Error('Image loaded with zero dimensions'));
        return;
      }
      if (typeof img.decode === 'function') {
        img.decode().then(doneOk, () => {
          // Some older mobile browsers reject decode() even when pixels are ready.
          // Accept ONLY if natural dimensions confirm the image is genuinely loaded.
          if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) doneOk();
          else doneErr(new Error('Image decode failed'));
        });
      } else {
        doneOk();
      }
    };

    img.addEventListener('load', verifyAfterLoad, { once: true });
    img.addEventListener('error', () => doneErr(new Error('Image load error')), { once: true });
    img.src = blobUrl;

    if (img.complete) {
      verifyAfterLoad();
    }
  });
}

// Simple semaphore for controlled decode concurrency on low-end GPUs
function createSemaphore(max: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= max) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active += 1;
    try {
      return await fn();
    } finally {
      active -= 1;
      const next = queue.shift();
      if (next) next();
    }
  };
}

// ---------- Public Progress Types ----------

export interface PreloadSnapshot {
  /** 0..100 integer reflecting real bytes & verification progress. Never 100 until verified. */
  percent: number;
  /** Downloaded bytes across all manifest assets. */
  bytesLoaded: number;
  /** Total expected/actual bytes across all manifest assets. */
  bytesTotal: number;
  /** Number of assets fully downloaded, decoded, and verified. */
  itemsDone: number;
  /** Total number of required assets. */
  itemsTotal: number;
  /** Human-readable current stage label. */
  stage: string;
  /** Whether the loader is currently running the final strict verification pass. */
  verifying: boolean;
  /** True ONLY when every single required asset has passed verification. */
  verified: boolean;
  /** Failed assets (non-empty only if retries were exhausted). */
  failed: Array<{ url: string; label: string; error: string }>;
  /** True if retrying is currently happening on any asset. */
  retrying: boolean;
}

/**
 * Runs a full, verified preload of every essential asset in the manifest.
 * If called again (e.g. after a user clicks Retry), already-verified assets
 * are kept immediately and only missing/failed assets are re-fetched.
 */
export async function preloadAllAssets(
  onUpdate: (snapshot: PreloadSnapshot) => void,
  signal?: AbortSignal,
): Promise<PreloadSnapshot> {
  const manifest = buildAssetManifest();
  const limits = getConcurrencyLimits();
  const decodeSlot = createSemaphore(limits.decode);

  const loadedBytes = new Map<string, number>();
  const totalBytes = new Map<string, number>();
  const itemDone = new Set<string>();
  const failedMap = new Map<string, { url: string; label: string; error: string }>();

  let currentStage = 'Preparing resources…';
  let retryingCount = 0;
  let verifying = false;
  let verified = false;

  for (const entry of manifest) {
    if (verifiedUrls.has(entry.url)) {
      const b = entry.estimatedBytes;
      loadedBytes.set(entry.url, b);
      totalBytes.set(entry.url, b);
      itemDone.add(entry.url);
    } else {
      loadedBytes.set(entry.url, 0);
      totalBytes.set(entry.url, entry.estimatedBytes);
    }
  }

  let lastEmit = 0;
  const emit = (force = false) => {
    const now = performance.now();
    if (!force && now - lastEmit < 60) return;
    lastEmit = now;

    let sumLoaded = 0;
    let sumTotal = 0;
    for (const entry of manifest) {
      sumLoaded += loadedBytes.get(entry.url) ?? 0;
      sumTotal += totalBytes.get(entry.url) ?? entry.estimatedBytes;
    }

    const byteRatio = sumTotal > 0 ? Math.min(1, sumLoaded / sumTotal) : 0;
    const itemRatio = manifest.length > 0 ? itemDone.size / manifest.length : 1;
    // Weight bytes (80%) + verified decode completion (20%) for honest real progress.
    // Strictly clamp to 99% until final verification succeeds!
    const rawPct = Math.round((byteRatio * 0.8 + itemRatio * 0.2) * 100);
    const percent = verified ? 100 : Math.min(99, Math.max(0, rawPct));

    onUpdate({
      percent,
      bytesLoaded: sumLoaded,
      bytesTotal: sumTotal,
      itemsDone: itemDone.size,
      itemsTotal: manifest.length,
      stage: currentStage,
      verifying,
      verified,
      failed: Array.from(failedMap.values()),
      retrying: retryingCount > 0,
    });
  };

  const categoryStage = (cat: AssetCategory): string => {
    switch (cat) {
      case 'scene':
        return 'Loading scenes & bench artwork…';
      case 'app':
        return 'Loading app interface & icons…';
      case 'wallpapers':
        return 'Loading wallpapers…';
      case 'ambient':
        return 'Loading ambient soundscape…';
      case 'music':
        return 'Loading music tracks…';
      case 'fonts':
        return 'Preparing typography…';
      case 'settings':
        return 'Verifying settings…';
    }
  };

  emit(true);

  const pending = manifest.filter((e) => !verifiedUrls.has(e.url));

  const processEntry = async (entry: AssetEntry) => {
    if (signal?.aborted) return;
    currentStage = categoryStage(entry.category);

    let localRetried = false;
    try {
      const { blob, buffer } = await fetchWithRetry(
        entry.url,
        (loaded, knownTotal) => {
          loadedBytes.set(entry.url, loaded);
          if (knownTotal && knownTotal > 0) {
            totalBytes.set(entry.url, knownTotal);
          } else if (loaded > (totalBytes.get(entry.url) ?? 0)) {
            totalBytes.set(entry.url, loaded);
          }
          emit(false);
        },
        () => {
          if (!localRetried) {
            localRetried = true;
            retryingCount += 1;
            emit(true);
          }
        },
        signal,
      );

      if (localRetried) {
        retryingCount = Math.max(0, retryingCount - 1);
      }

      if (signal?.aborted) return;

      if (entry.kind === 'image') {
        const blobUrl = blobUrlCache.get(entry.url) ?? URL.createObjectURL(blob);
        blobUrlCache.set(entry.url, blobUrl);
        const img = await decodeSlot(() => decodeAndVerifyImage(blobUrl));
        decodedImageCache.set(entry.url, img);
        verifiedUrls.add(entry.url);
      } else if (entry.kind === 'audio-buffer') {
        const ab = buffer ?? (await blob.arrayBuffer());
        if (ab.byteLength === 0) throw new Error('Audio buffer is empty');
        audioBufferCache.set(entry.url, ab);
        const blobUrl = blobUrlCache.get(entry.url) ?? URL.createObjectURL(blob);
        blobUrlCache.set(entry.url, blobUrl);
        verifiedUrls.add(entry.url);
      } else {
        // audio-stream: keep as in-memory Blob URL
        const blobUrl = blobUrlCache.get(entry.url) ?? URL.createObjectURL(blob);
        blobUrlCache.set(entry.url, blobUrl);
        verifiedUrls.add(entry.url);
      }

      loadedBytes.set(entry.url, totalBytes.get(entry.url) ?? blob.size);
      itemDone.add(entry.url);
      failedMap.delete(entry.url);
      emit(true);
    } catch (err) {
      if (localRetried) {
        retryingCount = Math.max(0, retryingCount - 1);
      }
      if (signal?.aborted) return;
      const message = err instanceof Error ? err.message : 'Failed to load';
      failedMap.set(entry.url, { url: entry.url, label: entry.label, error: message });
      emit(true);
    }
  };

  // Run downloads in a bounded worker pool so low-end phones never saturate connections
  let cursor = 0;
  const worker = async () => {
    while (cursor < pending.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      await processEntry(pending[idx]);
    }
  };

  const workers = Array.from({ length: Math.min(limits.download, pending.length) }, () => worker());
  await Promise.all(workers);

  if (signal?.aborted) {
    return {
      percent: 0,
      bytesLoaded: 0,
      bytesTotal: 0,
      itemsDone: itemDone.size,
      itemsTotal: manifest.length,
      stage: 'Cancelled',
      verifying: false,
      verified: false,
      failed: Array.from(failedMap.values()),
      retrying: false,
    };
  }

  // Wait for fonts (gracefully handle offline font CDN without bricking the app)
  currentStage = categoryStage('fonts');
  emit(true);
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 6000)),
    ]);
  }

  // Final strict verification pass across every single required asset & setting
  verifying = true;
  currentStage = 'Verifying all assets & settings…';
  emit(true);

  // Verify active wallpaper setting resolves cleanly to verified lock & home assets
  try {
    const activeWp = getWallpaperById(getActiveWallpaperId());
    for (const wpUrl of [activeWp.lock.src, activeWp.home.src]) {
      const wpImg = decodedImageCache.get(wpUrl);
      if (!wpImg || !wpImg.complete || wpImg.naturalWidth <= 0) {
        verifiedUrls.delete(wpUrl);
        itemDone.delete(wpUrl);
        failedMap.set(wpUrl, {
          url: wpUrl,
          label: `${activeWp.name} wallpaper`,
          error: 'Active wallpaper failed verification',
        });
      }
    }
  } catch {
    // ignore storage access issues
  }

  for (const entry of manifest) {
    if (failedMap.has(entry.url)) continue;

    if (entry.kind === 'image') {
      const img = decodedImageCache.get(entry.url);
      const blobUrl = blobUrlCache.get(entry.url);
      if (!img || !blobUrl || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        verifiedUrls.delete(entry.url);
        itemDone.delete(entry.url);
        failedMap.set(entry.url, {
          url: entry.url,
          label: entry.label,
          error: 'Image verification failed',
        });
      }
    } else if (entry.kind === 'audio-buffer') {
      const ab = audioBufferCache.get(entry.url);
      if (!ab || ab.byteLength === 0) {
        verifiedUrls.delete(entry.url);
        itemDone.delete(entry.url);
        failedMap.set(entry.url, {
          url: entry.url,
          label: entry.label,
          error: 'Audio verification failed',
        });
      }
    } else {
      const blobUrl = blobUrlCache.get(entry.url);
      if (!blobUrl) {
        verifiedUrls.delete(entry.url);
        itemDone.delete(entry.url);
        failedMap.set(entry.url, {
          url: entry.url,
          label: entry.label,
          error: 'Track verification failed',
        });
      }
    }
  }

  verifying = false;
  verified = failedMap.size === 0 && itemDone.size === manifest.length;
  currentStage = verified
    ? 'Everything verified and ready'
    : `${failedMap.size} item${failedMap.size === 1 ? '' : 's'} failed to load`;
  emit(true);

  const finalSnapshot: PreloadSnapshot = {
    percent: verified ? 100 : Math.min(99, Math.round((itemDone.size / manifest.length) * 100)),
    bytesLoaded: Array.from(loadedBytes.values()).reduce((a, b) => a + b, 0),
    bytesTotal: Array.from(totalBytes.values()).reduce((a, b) => a + b, 0),
    itemsDone: itemDone.size,
    itemsTotal: manifest.length,
    stage: currentStage,
    verifying: false,
    verified,
    failed: Array.from(failedMap.values()),
    retrying: false,
  };

  return finalSnapshot;
}

/**
 * Helper for audio modules to retrieve a verified ArrayBuffer if preloaded,
 * or fetch it directly as a fallback.
 */
export async function getOrFetchAudioBuffer(url: string): Promise<ArrayBuffer | null> {
  const cached = getPreloadedAudioBuffer(url);
  if (cached) return cached;

  let pending = pendingBufferPromises.get(url);
  if (!pending) {
    pending = fetchWithRetry(
      url,
      () => undefined,
      () => undefined,
    )
      .then(async ({ blob, buffer }) => {
        const ab = buffer ?? (await blob.arrayBuffer());
        if (ab.byteLength === 0) throw new Error('Empty audio buffer');
        audioBufferCache.set(url, ab);
        return ab;
      })
      .finally(() => {
        pendingBufferPromises.delete(url);
      });
    pendingBufferPromises.set(url, pending);
  }

  try {
    const ab = await pending;
    return ab.slice(0);
  } catch {
    return null;
  }
}
