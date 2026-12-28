import { createGalleryPersistCopy, getCloudMaxEdge, loadImageElement, prepareCanvas } from './imageUtils';
import type {
  FaceRestoreMode,
  FallbackReason,
  UpscaleProgress,
  UpscaleResult,
  UpscaleScale,
  UpscalerSettings,
} from './types';

export class CloudFallbackError extends Error {
  reason: FallbackReason;
  constructor(reason: FallbackReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

interface EdgeSuccessPayload {
  image: string;
  engine?: string;
  space?: string;
  model?: string;
  scale?: number;
  faceRestore?: FaceRestoreMode;
  elapsedMs?: number;
}

interface EdgeErrorPayload {
  error?: string;
  reason?: string;
  fallbackRecommended?: boolean;
}

function mapEdgeReason(status: number, reason?: string): FallbackReason {
  if (reason === 'SPACE_SLEEPING' || reason === 'GPU_BUSY' || reason === 'RATE_LIMITED' || reason === 'TIMEOUT' || reason === 'BAD_RESPONSE' || reason === 'UPSTREAM_ERROR') {
    return reason;
  }
  if (status === 429) return 'RATE_LIMITED';
  if (status === 504) return 'TIMEOUT';
  if (status === 503) return 'SPACE_SLEEPING';
  return 'UPSTREAM_ERROR';
}

export async function runCloudUpscale({
  src,
  scale,
  faceRestore,
  settings,
  signal,
  onProgress,
}: {
  src: string;
  scale: UpscaleScale;
  faceRestore: FaceRestoreMode;
  settings: UpscalerSettings;
  signal?: AbortSignal;
  onProgress?: (p: UpscaleProgress) => void;
}): Promise<UpscaleResult> {
  const endpoint = settings.cloudUrl.trim();
  if (!endpoint) {
    throw new CloudFallbackError(
      'NOT_CONFIGURED',
      'Cloud GPU endpoint is not configured yet.',
    );
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new CloudFallbackError('OFFLINE', 'You appear to be offline.');
  }

  const startedAt = performance.now();
  const { img, width: naturalW, height: naturalH } = await loadImageElement(src);
  const maxEdge = getCloudMaxEdge(scale);
  const prepared = prepareCanvas(img, naturalW, naturalH, maxEdge);
  const payloadDataUrl = prepared.canvas.toDataURL('image/jpeg', 0.92);
  const inputResizedNote = prepared.resized
    ? `Input scaled to ${prepared.width}×${prepared.height} for cloud speed`
    : undefined;

  const timeoutMs = settings.cloudTimeoutMs;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  const timeoutTimer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const tickTimer = window.setInterval(() => {
    const elapsedMs = performance.now() - startedAt;
    const pct = Math.min(92, Math.round((elapsedMs / timeoutMs) * 90));
    onProgress?.({
      phase: elapsedMs < 1500 ? 'cloud-connecting' : 'cloud-processing',
      label:
        elapsedMs < 1500
          ? 'Connecting to Cloud GPU…'
          : faceRestore === 'none'
            ? `Running Real-ESRGAN ${scale}× in cloud…`
            : `Running Real-ESRGAN + ${faceRestore === 'codeformer' ? 'CodeFormer' : 'GFPGAN'}…`,
      detail: 'Hugging Face ZeroGPU via Supabase Edge Function',
      percent: pct,
      elapsedMs,
      timeoutMs,
      canSkipToLocal: true,
    });
  }, 200);

  onProgress?.({
    phase: 'cloud-connecting',
    label: 'Connecting to Cloud GPU…',
    detail: 'Hugging Face ZeroGPU via Supabase Edge Function',
    percent: 5,
    elapsedMs: 0,
    timeoutMs,
    canSkipToLocal: true,
  });

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (settings.cloudAnonKey.trim()) {
      headers['Authorization'] = `Bearer ${settings.cloudAnonKey.trim()}`;
      headers['apikey'] = settings.cloudAnonKey.trim();
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        image: payloadDataUrl,
        scale,
        faceRestore,
        fidelity: 0.7,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      let errBody: EdgeErrorPayload = {};
      try {
        errBody = (await res.json()) as EdgeErrorPayload;
      } catch {
        // non-JSON error body
      }
      const reason = mapEdgeReason(res.status, errBody.reason);
      throw new CloudFallbackError(
        reason,
        errBody.error ?? `Cloud GPU returned HTTP ${res.status}.`,
      );
    }

    const data = (await res.json()) as EdgeSuccessPayload;
    if (!data?.image || typeof data.image !== 'string') {
      throw new CloudFallbackError('BAD_RESPONSE', 'Cloud GPU returned an empty image.');
    }

    onProgress?.({
      phase: 'finalizing',
      label: 'Finishing up…',
      percent: 96,
    });

    const outImg = await loadImageElement(data.image);
    const persistDataUrl = await createGalleryPersistCopy(data.image);

    return {
      dataUrl: data.image,
      persistDataUrl,
      engine: 'cloud-zerogpu',
      engineLabel: 'Cloud · Real-ESRGAN',
      modelLabel:
        data.model ??
        (faceRestore === 'codeformer'
          ? `Real-ESRGAN ${scale}× + CodeFormer`
          : faceRestore === 'gfpgan'
            ? `Real-ESRGAN ${scale}× + GFPGAN`
            : `Real-ESRGAN ${scale}×`),
      backendDetail: 'ZeroGPU · Supabase Edge Function',
      scale,
      faceRestore,
      inputWidth: prepared.width,
      inputHeight: prepared.height,
      outputWidth: outImg.width,
      outputHeight: outImg.height,
      elapsedMs: Math.round(performance.now() - startedAt),
      fellBackFromCloud: false,
      inputResizedNote,
    };
  } catch (err) {
    if (err instanceof CloudFallbackError) throw err;
    if (timedOut) {
      throw new CloudFallbackError(
        'TIMEOUT',
        `Cloud GPU timed out after ${Math.round(timeoutMs / 1000)}s.`,
      );
    }
    if (signal?.aborted) {
      throw err;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new CloudFallbackError('OFFLINE', 'Connection lost — switched to offline AI.');
    }
    throw new CloudFallbackError(
      'NETWORK_ERROR',
      err instanceof Error ? err.message : 'Could not reach Cloud GPU endpoint.',
    );
  } finally {
    window.clearTimeout(timeoutTimer);
    window.clearInterval(tickTimer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
