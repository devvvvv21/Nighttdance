/**
 * The one enhancement job. It lives outside any screen, so it keeps running
 * while the user goes elsewhere in the phone or puts the phone down.
 */
import { useSyncExternalStore } from 'react';
import { upscaleImage } from './index';
import type { UpscaleResult, UpscaleScale } from './types';

export interface EnhanceJob {
  status: 'idle' | 'running' | 'done' | 'error';
  src: string;
  scale: UpscaleScale;
  percent: number;
  etaSec?: number;
  result?: UpscaleResult;
  error?: string;
  seen: boolean; // the finished picture has been looked at
}

const IDLE: EnhanceJob = { status: 'idle', src: '', scale: 2, percent: 0, seen: false };

let job = IDLE;
let abort: AbortController | null = null;
const listeners = new Set<() => void>();

function set(next: EnhanceJob) {
  job = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useEnhanceJob = () => useSyncExternalStore(subscribe, () => job);

export function cancelEnhance() {
  abort?.abort();
  abort = null;
  set(IDLE);
}

export function markEnhanceSeen() {
  if (job.status === 'done' && !job.seen) set({ ...job, seen: true });
}

export function startEnhance(src: string, scale: UpscaleScale) {
  abort?.abort();
  const controller = new AbortController();
  abort = controller;
  const base: EnhanceJob = { status: 'running', src, scale, percent: 0, seen: false };
  set(base);

  upscaleImage({
    src,
    scale,
    faceRestore: 'none',
    signal: controller.signal,
    onProgress: (p) => {
      if (controller.signal.aborted) return;
      // the backup model reports on its own 12..96 range
      const percent =
        p.percent === undefined ? job.percent : Math.max(0, Math.min(99, p.percent));
      set({ ...job, percent, etaSec: p.etaSec });
    },
  }).then(
    (result) => {
      if (!controller.signal.aborted) set({ ...base, status: 'done', percent: 100, result });
    },
    (err) => {
      if (controller.signal.aborted) return;
      const error = err instanceof Error ? err.message : 'Enhancement failed. Please try again.';
      set({ ...base, status: 'error', error });
    },
  );
}

/** "About 40s left", "About 2 min left", or a placeholder until it can be judged. */
export function etaText(etaSec?: number): string {
  if (etaSec === undefined) return 'Estimating time…';
  if (etaSec < 60) return `About ${Math.max(5, Math.ceil(etaSec / 5) * 5)}s left`;
  return `About ${Math.ceil(etaSec / 60)} min left`;
}
