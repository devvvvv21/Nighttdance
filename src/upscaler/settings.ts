import type { EngineMode, UpscalerSettings } from './types';

const STORAGE_KEY = 'nighttdance-upscaler-settings';

const ENV_CLOUD_URL = (import.meta.env.VITE_SUPABASE_UPSCALE_URL ?? '').trim();
const ENV_CLOUD_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const DEFAULT_SETTINGS: UpscalerSettings = {
  mode: 'auto',
  cloudTimeoutMs: 20_000,
  cloudUrl: ENV_CLOUD_URL,
  cloudAnonKey: ENV_CLOUD_ANON_KEY,
};

export function loadUpscalerSettings(): UpscalerSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UpscalerSettings>;
    const mode: EngineMode =
      parsed.mode === 'cloud' || parsed.mode === 'local' || parsed.mode === 'auto'
        ? parsed.mode
        : 'auto';
    const timeout =
      typeof parsed.cloudTimeoutMs === 'number' &&
      parsed.cloudTimeoutMs >= 5_000 &&
      parsed.cloudTimeoutMs <= 45_000
        ? parsed.cloudTimeoutMs
        : DEFAULT_SETTINGS.cloudTimeoutMs;
    return {
      mode,
      cloudTimeoutMs: timeout,
      cloudUrl:
        typeof parsed.cloudUrl === 'string' && parsed.cloudUrl.trim()
          ? parsed.cloudUrl.trim()
          : ENV_CLOUD_URL,
      cloudAnonKey:
        typeof parsed.cloudAnonKey === 'string' && parsed.cloudAnonKey.trim()
          ? parsed.cloudAnonKey.trim()
          : ENV_CLOUD_ANON_KEY,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveUpscalerSettings(next: UpscalerSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues for settings
  }
}

export function isCloudConfigured(settings: UpscalerSettings): boolean {
  const url = settings.cloudUrl.trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function hasEnvCloudUrl(): boolean {
  return Boolean(ENV_CLOUD_URL);
}
