/**
 * Primary upscaler: Real-ESRGAN general x4v3 (BSD-3), run fully on the visitor's
 * device with onnxruntime-web. WebGPU when available, WASM otherwise.
 * The runtime and model are downloaded once; no server processes the photo.
 */
import { createGalleryPersistCopy, loadImageElement, prepareCanvas } from './imageUtils';
import type { UpscaleRequest, UpscaleResult, UpscaleScale } from './types';

const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const MODEL_BASE =
  'https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/main/onnx/';
const LOAD_TIMEOUT_MS = 45_000;
const PAD = 8;

/* Minimal typing for the parts of onnxruntime-web we use (loaded from CDN). */
interface OrtTensor {
  data: Float32Array;
}
interface OrtSession {
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
}
interface Ort {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => OrtTensor;
  InferenceSession: {
    create(model: Uint8Array, options: { executionProviders: string[] }): Promise<OrtSession>;
  };
}
interface Engine {
  ort: Ort;
  session: OrtSession;
  gpu: boolean;
}

let enginePromise: Promise<Engine> | null = null;

async function fetchModel(file: string): Promise<Uint8Array> {
  const url = MODEL_BASE + file;
  let cache: Cache | null = null;
  try {
    cache = await caches.open('nighttdance-upscaler-v1');
    const hit = await cache.match(url);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
  } catch {
    cache = null; // private mode etc.
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Model download failed (${res.status})`);
  try {
    await cache?.put(url, res.clone());
  } catch {
    // storage full: keep going without caching
  }
  return new Uint8Array(await res.arrayBuffer());
}

async function createEngine(): Promise<Engine> {
  const ort = (await import(/* @vite-ignore */ `${ORT_BASE}ort.webgpu.min.mjs`)) as Ort;
  ort.env.wasm.wasmPaths = ORT_BASE;
  ort.env.wasm.numThreads = 1;

  const gpuApi = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (gpuApi) {
    try {
      if (await gpuApi.requestAdapter()) {
        const session = await ort.InferenceSession.create(await fetchModel('model_fp16.onnx'), {
          executionProviders: ['webgpu'],
        });
        return { ort, session, gpu: true };
      }
    } catch {
      // fall through to WASM
    }
  }
  const session = await ort.InferenceSession.create(await fetchModel('model.onnx'), {
    executionProviders: ['wasm'],
  });
  return { ort, session, gpu: false };
}

/** Rejects on cancel or after `ms`, so a stalled download can't hang the app. */
function guard<T>(work: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new DOMException('Aborted', 'AbortError'));
    if (signal?.aborted) return stop();
    const timer = window.setTimeout(() => reject(new Error('Model load timed out')), ms);
    signal?.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    });
  });
}

function getEngine(): Promise<Engine> {
  if (!enginePromise) {
    enginePromise = createEngine();
    enginePromise.catch(() => {
      enginePromise = null;
    });
  }
  return enginePromise;
}

function maxInputEdge(scale: UpscaleScale, gpu: boolean): number {
  if (!gpu) return 480;
  if (scale === 2) return 1024;
  if (scale === 3) return 800;
  return 640;
}

export async function runOnnxUpscale({
  src,
  scale,
  signal,
  onProgress,
}: Pick<UpscaleRequest, 'src' | 'scale' | 'signal' | 'onProgress'>): Promise<UpscaleResult> {
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);

  onProgress?.({
    phase: 'local-loading',
    label: 'Loading AI model…',
    detail: 'First time takes a little longer',
    percent: 6,
  });

  const { ort, session, gpu } = await guard(getEngine(), LOAD_TIMEOUT_MS, signal);

  const { img, width: naturalW, height: naturalH } = await loadImageElement(src);
  const prepared = prepareCanvas(img, naturalW, naturalH, maxInputEdge(scale, gpu));
  const { width: w, height: h } = prepared;
  const inputCtx = prepared.canvas.getContext('2d');
  if (!inputCtx) throw new Error('Canvas 2D context is unavailable.');
  const pixels = inputCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w * scale;
  out.height = h * scale;
  const outCtx = out.getContext('2d');
  const tileCanvas = document.createElement('canvas');
  const tileCtx = tileCanvas.getContext('2d');
  if (!outCtx || !tileCtx) throw new Error('Canvas 2D context is unavailable.');
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  // Fixed-size tiles (edge pixels repeated) keep memory flat and WebGPU shaders reusable.
  const core = gpu ? 96 : 64;
  const size = core + PAD * 2;
  const big = size * 4;
  tileCanvas.width = big;
  tileCanvas.height = big;
  const area = size * size;
  const total = Math.ceil(w / core) * Math.ceil(h / core);
  let done = 0;

  for (let ty = 0; ty < h; ty += core) {
    for (let tx = 0; tx < w; tx += core) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

      const input = new Float32Array(3 * area);
      for (let y = 0; y < size; y++) {
        const sy = Math.min(h - 1, Math.max(0, ty - PAD + y));
        for (let x = 0; x < size; x++) {
          const sx = Math.min(w - 1, Math.max(0, tx - PAD + x));
          const p = (sy * w + sx) * 4;
          const i = y * size + x;
          input[i] = pixels[p] / 255;
          input[area + i] = pixels[p + 1] / 255;
          input[2 * area + i] = pixels[p + 2] / 255;
        }
      }

      const { output } = await session.run({
        input: new ort.Tensor('float32', input, [1, 3, size, size]),
      });
      const data = output.data;
      const bigArea = big * big;
      const image = tileCtx.createImageData(big, big);
      for (let i = 0; i < bigArea; i++) {
        image.data[i * 4] = data[i] * 255; // Uint8ClampedArray clamps for us
        image.data[i * 4 + 1] = data[bigArea + i] * 255;
        image.data[i * 4 + 2] = data[2 * bigArea + i] * 255;
        image.data[i * 4 + 3] = 255;
      }
      tileCtx.putImageData(image, 0, 0);

      const cw = Math.min(core, w - tx);
      const ch = Math.min(core, h - ty);
      outCtx.drawImage(
        tileCanvas,
        PAD * 4,
        PAD * 4,
        cw * 4,
        ch * 4,
        tx * scale,
        ty * scale,
        cw * scale,
        ch * scale,
      );

      done++;
      onProgress?.({
        phase: 'local-enhancing',
        label: `Enhancing ${scale}×…`,
        detail: `${Math.round((done / total) * 100)}% done`,
        percent: Math.round(12 + (done / total) * 84),
        elapsedMs: elapsed(),
      });
      // let the screen repaint between tiles
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  onProgress?.({ phase: 'finalizing', label: 'Finishing up…', percent: 98 });
  const dataUrl = out.toDataURL('image/png');
  const persistDataUrl = await createGalleryPersistCopy(dataUrl);

  return {
    dataUrl,
    persistDataUrl,
    engine: 'onnx-realesrgan',
    engineLabel: 'On-Device · Real-ESRGAN',
    modelLabel: `Real-ESRGAN ${scale}×`,
    backendDetail: gpu ? 'WebGPU' : 'WASM',
    scale,
    faceRestore: 'none',
    inputWidth: w,
    inputHeight: h,
    outputWidth: out.width,
    outputHeight: out.height,
    elapsedMs: elapsed(),
    fellBackFromCloud: false,
    inputResizedNote: prepared.resized ? `Input capped to ${w}×${h}` : undefined,
  };
}
