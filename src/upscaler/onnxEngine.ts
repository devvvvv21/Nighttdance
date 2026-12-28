/**
 * Primary upscaler: Real-ESRGAN general x4v3 (BSD-3), run fully on the visitor's
 * device in background workers with onnxruntime-web. WebGPU when available, WASM otherwise.
 * The runtime and model are downloaded once; no server processes the photo.
 */
import { createGalleryPersistCopy, loadImageElement, prepareCanvas } from './imageUtils';
import type { UpscaleRequest, UpscaleResult, UpscaleScale } from './types';

const MODEL_BASE =
  'https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/main/onnx/';
const LOAD_TIMEOUT_MS = 60_000;
const PAD = 8;
const CORE = 96;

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

/** Sends one message to a worker and waits for its answer. Rejects on cancel. */
function ask<T>(worker: Worker, message: object, signal?: AbortSignal, ms?: number): Promise<T> {
  return new Promise((resolve, reject) => {
    let timer = 0;
    const finish = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      worker.onmessage = null;
      worker.onerror = null;
    };
    const fail = (err: Error) => {
      finish();
      reject(err);
    };
    const stop = () => fail(new DOMException('Aborted', 'AbortError'));
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
    if (ms) timer = window.setTimeout(() => fail(new Error('Model load timed out')), ms);
    worker.onmessage = (e) => {
      if (e.data.type === 'error') return fail(new Error(e.data.message));
      finish();
      resolve(e.data as T);
    };
    worker.onerror = (e) => fail(new Error(e.message || 'Worker failed'));
    worker.postMessage(message);
  });
}

async function startWorkers(count: number, gpu: boolean, signal?: AbortSignal): Promise<Worker[]> {
  const model = await fetchModel(gpu ? 'model_fp16.onnx' : 'model.onnx');
  const workers = Array.from(
    { length: count },
    () => new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' }),
  );
  try {
    await Promise.all(
      workers.map((w) => ask(w, { type: 'load', model, gpu }, signal, LOAD_TIMEOUT_MS)),
    );
  } catch (err) {
    workers.forEach((w) => w.terminate());
    throw err;
  }
  return workers;
}

/** One GPU worker if the phone allows it, otherwise several CPU workers in parallel. */
async function createPool(signal?: AbortSignal): Promise<{ workers: Worker[]; gpu: boolean }> {
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter(): Promise<unknown> };
    deviceMemory?: number;
  };
  try {
    if (await nav.gpu?.requestAdapter()) {
      return { workers: await startWorkers(1, true, signal), gpu: true };
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
  const cores = nav.hardwareConcurrency || 2;
  const count =
    (nav.deviceMemory ?? 4) <= 2 ? 1 : Math.min(4, Math.max(1, Math.floor(cores / 2)));
  return { workers: await startWorkers(count, false, signal), gpu: false };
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

  onProgress?.({ phase: 'local-loading', label: 'Loading AI model…', percent: 0 });

  const { workers, gpu } = await createPool(signal);
  try {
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

    // Equal tiles that fit the photo exactly, so no time is spent on empty edges.
    const coreW = Math.ceil(w / Math.ceil(w / CORE));
    const coreH = Math.ceil(h / Math.ceil(h / CORE));
    const sizeW = coreW + PAD * 2;
    const sizeH = coreH + PAD * 2;
    const area = sizeW * sizeH;
    tileCanvas.width = sizeW * 4;
    tileCanvas.height = sizeH * 4;

    const tiles: [number, number][] = [];
    for (let ty = 0; ty < h; ty += coreH) {
      for (let tx = 0; tx < w; tx += coreW) tiles.push([tx, ty]);
    }

    let next = 0;
    let done = 0;
    const loopStart = performance.now();
    onProgress?.({ phase: 'local-enhancing', label: `Enhancing ${scale}×…`, percent: 0 });

    const run = async (worker: Worker) => {
      while (next < tiles.length) {
        const [tx, ty] = tiles[next++];
        const input = new Float32Array(3 * area);
        for (let y = 0; y < sizeH; y++) {
          const sy = Math.min(h - 1, Math.max(0, ty - PAD + y));
          for (let x = 0; x < sizeW; x++) {
            const sx = Math.min(w - 1, Math.max(0, tx - PAD + x));
            const p = (sy * w + sx) * 4;
            const i = y * sizeW + x;
            input[i] = pixels[p] / 255;
            input[area + i] = pixels[p + 1] / 255;
            input[2 * area + i] = pixels[p + 2] / 255;
          }
        }

        const { data } = await ask<{ data: Float32Array }>(
          worker,
          { type: 'tile', input, width: sizeW, height: sizeH },
          signal,
        );
        const bigArea = area * 16;
        const image = tileCtx.createImageData(sizeW * 4, sizeH * 4);
        for (let i = 0; i < bigArea; i++) {
          image.data[i * 4] = data[i] * 255; // Uint8ClampedArray clamps for us
          image.data[i * 4 + 1] = data[bigArea + i] * 255;
          image.data[i * 4 + 2] = data[2 * bigArea + i] * 255;
          image.data[i * 4 + 3] = 255;
        }
        tileCtx.putImageData(image, 0, 0);

        const cw = Math.min(coreW, w - tx);
        const ch = Math.min(coreH, h - ty);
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
        const perTile = (performance.now() - loopStart) / done;
        onProgress?.({
          phase: 'local-enhancing',
          label: `Enhancing ${scale}×…`,
          // 100% is reported only once the finished picture exists
          percent: Math.min(99, Math.floor((done / tiles.length) * 100)),
          // wait for every worker to report once before guessing the time
          etaSec:
            done >= Math.min(workers.length, tiles.length - 1)
              ? Math.ceil((perTile * (tiles.length - done)) / 1000) + 2
              : undefined,
          elapsedMs: elapsed(),
        });
      }
    };
    await Promise.all(workers.map(run));

    const dataUrl = out.toDataURL('image/png');
    const persistDataUrl = await createGalleryPersistCopy(dataUrl);

    return {
      dataUrl,
      persistDataUrl,
      engine: 'onnx-realesrgan',
      engineLabel: 'On-Device · Real-ESRGAN',
      modelLabel: `Real-ESRGAN ${scale}×`,
      backendDetail: gpu ? 'WebGPU' : `WASM ×${workers.length}`,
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
  } finally {
    workers.forEach((w) => w.terminate()); // frees memory, and stops work on cancel
  }
}
