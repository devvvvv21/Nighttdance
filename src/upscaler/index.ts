import { CloudFallbackError, runCloudUpscale } from './cloudEngine';
import { runLocalUpscale } from './localEngine';
import { isCloudConfigured } from './settings';
import type {
  FallbackReason,
  UpscaleRequest,
  UpscaleResult,
} from './types';

function describeFallbackReason(reason: FallbackReason): string {
  switch (reason) {
    case 'NOT_CONFIGURED':
      return 'Cloud endpoint not configured — running offline AI.';
    case 'OFFLINE':
      return 'You are offline — running on-device AI.';
    case 'SPACE_SLEEPING':
      return 'Cloud GPU is sleeping — switched to on-device AI.';
    case 'GPU_BUSY':
      return 'Cloud GPU is busy — switched to on-device AI.';
    case 'RATE_LIMITED':
      return 'Cloud GPU limit reached — switched to on-device AI.';
    case 'TIMEOUT':
      return 'Cloud GPU timed out — switched to on-device AI.';
    case 'USER_SWITCHED':
      return 'Switched to on-device AI.';
    case 'NETWORK_ERROR':
      return 'Cloud unreachable — switched to on-device AI.';
    case 'BAD_RESPONSE':
    case 'UPSTREAM_ERROR':
    default:
      return 'Cloud GPU unavailable — switched to on-device AI.';
  }
}

export interface RunUpscaleOptions extends UpscaleRequest {
  skipCloudSignal?: AbortSignal;
}

/**
 * Orchestrates the hybrid zero-cost upscaling pipeline:
 *  - `local`: Runs offline UpscalerJS (ESRGAN Slim) directly.
 *  - `cloud`: Runs Supabase Edge Function (HF ZeroGPU Real-ESRGAN + optional GFPGAN/CodeFormer).
 *  - `auto`:  Tries cloud first; seamlessly falls back to offline UpscalerJS on
 *             sleep, queue/busy, rate limit, timeout, offline, or unconfigured backend.
 */
export async function upscaleImage(options: RunUpscaleOptions): Promise<UpscaleResult> {
  const { src, scale, faceRestore, settings, signal, skipCloudSignal, onProgress } = options;

  onProgress?.({
    phase: 'preparing',
    label: 'Preparing photo…',
    percent: 3,
  });

  if (settings.mode === 'local') {
    return runLocalUpscale({ src, scale, faceRestore, signal, onProgress });
  }

  // If user chose Auto and cloud isn't configured or browser is offline, go straight to local AI
  if (settings.mode === 'auto') {
    if (!isCloudConfigured(settings)) {
      const reason: FallbackReason = 'NOT_CONFIGURED';
      const msg = describeFallbackReason(reason);
      onProgress?.({
        phase: 'fallback-switching',
        label: 'Switching to on-device AI…',
        detail: msg,
        percent: 6,
        fallbackReason: reason,
      });
      return runLocalUpscale({
        src,
        scale,
        faceRestore,
        signal,
        onProgress,
        fellBackFromCloud: true,
        fallbackReason: reason,
        fallbackMessage: msg,
      });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const reason: FallbackReason = 'OFFLINE';
      const msg = describeFallbackReason(reason);
      onProgress?.({
        phase: 'fallback-switching',
        label: 'Offline mode active…',
        detail: msg,
        percent: 6,
        fallbackReason: reason,
      });
      return runLocalUpscale({
        src,
        scale,
        faceRestore,
        signal,
        onProgress,
        fellBackFromCloud: true,
        fallbackReason: reason,
        fallbackMessage: msg,
      });
    }
  }

  // Combine global cancel signal with the optional "Use Local Now" skip-cloud signal
  const cloudAbort = new AbortController();
  let userSkippedToLocal = false;
  const onMainAbort = () => cloudAbort.abort();
  const onSkipAbort = () => {
    userSkippedToLocal = true;
    cloudAbort.abort();
  };
  signal?.addEventListener('abort', onMainAbort, { once: true });
  skipCloudSignal?.addEventListener('abort', onSkipAbort, { once: true });

  try {
    return await runCloudUpscale({
      src,
      scale,
      faceRestore,
      settings,
      signal: cloudAbort.signal,
      onProgress,
    });
  } catch (err) {
    // If the user explicitly canceled the whole job, bubble it up.
    if (signal?.aborted) {
      throw err;
    }

    // If user chose Cloud Only mode (and didn't manually skip), surface the error.
    if (settings.mode === 'cloud' && !userSkippedToLocal) {
      throw err;
    }

    const reason: FallbackReason = userSkippedToLocal
      ? 'USER_SWITCHED'
      : err instanceof CloudFallbackError
        ? err.reason
        : 'UPSTREAM_ERROR';
    const message = describeFallbackReason(reason);

    onProgress?.({
      phase: 'fallback-switching',
      label: 'Switching to on-device AI…',
      detail: message,
      percent: 8,
      fallbackReason: reason,
    });

    // Give the UI a brief moment to display the smooth handoff state
    await new Promise((r) => window.setTimeout(r, 320));

    return runLocalUpscale({
      src,
      scale,
      faceRestore,
      signal,
      onProgress,
      fellBackFromCloud: true,
      fallbackReason: reason,
      fallbackMessage: message,
    });
  } finally {
    signal?.removeEventListener('abort', onMainAbort);
    skipCloudSignal?.removeEventListener('abort', onSkipAbort);
  }
}

export * from './types';
export * from './settings';
export * from './imageUtils';
export { isLocalModelCached, getLocalBackendLabel } from './localEngine';
