export type UpscaleScale = 2 | 3 | 4;

export type FaceRestoreMode = 'none' | 'gfpgan' | 'codeformer';

export type EngineKind = 'onnx-realesrgan' | 'local-upscalerjs';

export type FallbackReason =
  | 'NOT_CONFIGURED'
  | 'OFFLINE'
  | 'SPACE_SLEEPING'
  | 'GPU_BUSY'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'USER_SWITCHED'
  | 'BAD_RESPONSE'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR';

export interface UpscaleRequest {
  src: string;
  scale: UpscaleScale;
  faceRestore: FaceRestoreMode;
  signal?: AbortSignal;
  onProgress?: (progress: UpscaleProgress) => void;
}

export type ProgressPhase =
  | 'preparing'
  | 'cloud-connecting'
  | 'cloud-processing'
  | 'fallback-switching'
  | 'local-loading'
  | 'local-enhancing'
  | 'finalizing';

export interface UpscaleProgress {
  phase: ProgressPhase;
  label: string;
  detail?: string;
  percent?: number; // 0..100 when measurable
  elapsedMs?: number;
  etaSec?: number; // estimated seconds left
  timeoutMs?: number;
  canSkipToLocal?: boolean;
  fallbackReason?: FallbackReason;
}

export interface UpscaleResult {
  dataUrl: string;
  persistDataUrl: string; // lighter JPEG for safe localStorage gallery saving
  engine: EngineKind;
  engineLabel: string;
  modelLabel: string;
  backendDetail: string; // e.g. "ZeroGPU · HF Space" or "WebGL · Offline"
  scale: UpscaleScale;
  faceRestore: FaceRestoreMode;
  inputWidth: number;
  inputHeight: number;
  outputWidth: number;
  outputHeight: number;
  elapsedMs: number;
  fellBackFromCloud: boolean;
  fallbackReason?: FallbackReason;
  fallbackMessage?: string;
  inputResizedNote?: string;
}
