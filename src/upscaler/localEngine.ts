import { createGalleryPersistCopy, getLocalMaxEdge, loadImageElement, prepareCanvas } from './imageUtils';
import type {
  FaceRestoreMode,
  FallbackReason,
  UpscaleProgress,
  UpscaleResult,
  UpscaleScale,
} from './types';

type UpscalerInstance = InstanceType<typeof import('upscaler').default>;

const upscalerCache = new Map<UpscaleScale, Promise<UpscalerInstance>>();
let resolvedBackend: string | null = null;

function buildLocalModelDefinition(scale: UpscaleScale) {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return {
    scale,
    modelType: 'layers' as const,
    path: `${normalizedBase}models/esrgan-slim/x${scale}/model.json`,
    inputRange: [0, 255] as [number, number],
    outputRange: [0, 255] as [number, number],
    meta: {
      architecture: 'rdn',
      C: 1,
      D: 2,
      G: 4,
      G0: 64,
      T: 10,
      patchSize: scale === 3 ? 129 : 128,
      size: 'slim',
      dataset: 'div2k',
    },
  };
}

async function ensureTfBackend(): Promise<string> {
  if (resolvedBackend) return resolvedBackend;
  const tf = await import('@tensorflow/tfjs');
  await tf.ready();
  const current = tf.getBackend();
  if (current === 'webgl') {
    resolvedBackend = 'webgl';
    return 'webgl';
  }
  try {
    const ok = await tf.setBackend('webgl');
    if (ok) {
      await tf.ready();
      resolvedBackend = 'webgl';
      return 'webgl';
    }
  } catch {
    // WebGL unavailable — fall back cleanly to CPU backend
  }
  await tf.setBackend('cpu');
  await tf.ready();
  resolvedBackend = 'cpu';
  return 'cpu';
}

async function getUpscalerForScale(scale: UpscaleScale): Promise<UpscalerInstance> {
  const existing = upscalerCache.get(scale);
  if (existing) return existing;

  const promise = (async () => {
    await ensureTfBackend();
    const { default: Upscaler } = await import('upscaler');
    const instance = new Upscaler({
      model: buildLocalModelDefinition(scale),
    });
    return instance;
  })();

  upscalerCache.set(scale, promise);
  promise.catch(() => {
    upscalerCache.delete(scale);
  });
  return promise;
}

export function isLocalModelCached(scale: UpscaleScale): boolean {
  return upscalerCache.has(scale);
}

export function getLocalBackendLabel(): string {
  if (resolvedBackend === 'webgl') return 'WebGL · Offline';
  if (resolvedBackend === 'cpu') return 'CPU · Offline';
  return 'WebGL / CPU · Offline';
}

export async function runLocalUpscale({
  src,
  scale,
  faceRestore,
  signal,
  onProgress,
  fellBackFromCloud = false,
  fallbackReason,
  fallbackMessage,
}: {
  src: string;
  scale: UpscaleScale;
  faceRestore: FaceRestoreMode;
  signal?: AbortSignal;
  onProgress?: (p: UpscaleProgress) => void;
  fellBackFromCloud?: boolean;
  fallbackReason?: FallbackReason;
  fallbackMessage?: string;
}): Promise<UpscaleResult> {
  const startedAt = performance.now();

  onProgress?.({
    phase: 'local-loading',
    label: upscalerCache.has(scale)
      ? `Starting ESRGAN Slim ${scale}×…`
      : `Loading offline ESRGAN Slim ${scale}×…`,
    detail: upscalerCache.has(scale)
      ? 'Model cached on this device'
      : 'First load downloads ~0.9 MB once, then works offline',
    fallbackReason,
  });

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const { img, width: naturalW, height: naturalH } = await loadImageElement(src);
  const maxEdge = getLocalMaxEdge(scale);
  const prepared = prepareCanvas(img, naturalW, naturalH, maxEdge);
  const inputResizedNote = prepared.resized
    ? `Input capped to ${prepared.width}×${prepared.height} for smooth on-device AI`
    : undefined;

  const upscaler = await getUpscalerForScale(scale);
  const backend = await ensureTfBackend();
  const backendDetail = backend === 'webgl' ? 'WebGL · Offline' : 'CPU · Offline';

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onProgress?.({
    phase: 'local-enhancing',
    label: `Enhancing ${scale}× on-device…`,
    detail: `${backendDetail} · ESRGAN Slim`,
    elapsedMs: Math.round(performance.now() - startedAt),
    fallbackReason,
  });

  // Use patch tiling so mobile GPUs stay responsive and report real patch-by-patch progress.
  const patchSize = scale === 3 ? 63 : 64;
  const padding = 4;

  const outputDataUrl = await upscaler.upscale(prepared.canvas, {
    output: 'base64',
    patchSize,
    padding,
    awaitNextFrame: true,
    signal,
    progress: (amount: number) => {
      const clamped = Math.max(0, Math.min(1, amount));
      const pct = Math.min(99, Math.floor(clamped * 100));
      const spent = performance.now() - startedAt;
      onProgress?.({
        phase: 'local-enhancing',
        label: `Enhancing ${scale}× on-device…`,
        detail: `${backendDetail} · ${Math.round(clamped * 100)}% tiles`,
        percent: pct,
        etaSec: clamped > 0.05 ? Math.ceil((spent / clamped) * (1 - clamped) / 1000) : undefined,
        elapsedMs: Math.round(performance.now() - startedAt),
        fallbackReason,
      });
    },
  });

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onProgress?.({
    phase: 'finalizing',
    label: 'Finishing up…',
    detail: backendDetail,
    fallbackReason,
  });

  const outImg = await loadImageElement(outputDataUrl);
  const persistDataUrl = await createGalleryPersistCopy(outputDataUrl);

  return {
    dataUrl: outputDataUrl,
    persistDataUrl,
    engine: 'local-upscalerjs',
    engineLabel: 'On-Device · ESRGAN Slim',
    modelLabel: `ESRGAN Slim ${scale}×`,
    backendDetail,
    scale,
    faceRestore,
    inputWidth: prepared.width,
    inputHeight: prepared.height,
    outputWidth: outImg.width,
    outputHeight: outImg.height,
    elapsedMs: Math.round(performance.now() - startedAt),
    fellBackFromCloud,
    fallbackReason,
    fallbackMessage,
    inputResizedNote,
  };
}
