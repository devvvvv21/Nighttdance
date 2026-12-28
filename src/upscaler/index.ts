import { runLocalUpscale } from './localEngine';
import { runOnnxUpscale } from './onnxEngine';
import type { UpscaleRequest, UpscaleResult } from './types';

/**
 * Picks the model automatically, so the user only chooses a scale:
 *  1. Real-ESRGAN general x4v3 (sharpest)
 *  2. ESRGAN Slim, bundled with the site, if (1) can't load or run
 */
export async function upscaleImage(options: UpscaleRequest): Promise<UpscaleResult> {
  const { src, scale, signal, onProgress } = options;

  onProgress?.({ phase: 'preparing', label: 'Preparing photo…', percent: 3 });

  try {
    return await runOnnxUpscale({ src, scale, signal, onProgress });
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn('Real-ESRGAN unavailable, using backup model', err);
    onProgress?.({ phase: 'fallback-switching', label: 'Using backup model…', percent: 8 });
    return runLocalUpscale({ src, scale, faceRestore: 'none', signal, onProgress });
  }
}

export * from './types';
export * from './imageUtils';
