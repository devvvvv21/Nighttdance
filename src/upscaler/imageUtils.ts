import type { UpscaleScale } from './types';

export interface LoadedImage {
  img: HTMLImageElement;
  width: number;
  height: number;
}

export function loadImageElement(src: string): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve({
        img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    };
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

export function prepareCanvas(
  img: HTMLImageElement,
  naturalW: number,
  naturalH: number,
  maxEdge: number,
): { canvas: HTMLCanvasElement; width: number; height: number; resized: boolean } {
  const longest = Math.max(naturalW, naturalH);
  const ratio = longest > maxEdge ? maxEdge / longest : 1;
  const width = Math.max(16, Math.round(naturalW * ratio));
  const height = Math.max(16, Math.round(naturalH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return { canvas, width, height, resized: ratio < 0.999 };
}

export function getLocalMaxEdge(scale: UpscaleScale): number {
  // Keeps in-browser TensorFlow.js memory and latency safe on phones & laptops
  // while keeping crisp 2x-4x super-resolution output.
  if (scale === 2) return 768;
  if (scale === 3) return 540;
  return 420;
}

export function getCloudMaxEdge(scale: UpscaleScale): number {
  if (scale === 2) return 1280;
  if (scale === 3) return 1024;
  return 960;
}

export async function createGalleryPersistCopy(
  dataUrl: string,
  maxEdge = 1280,
  quality = 0.84,
): Promise<string> {
  try {
    const { img, width, height } = await loadImageElement(dataUrl);
    const { canvas } = prepareCanvas(img, width, height, maxEdge);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return dataUrl;
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function formatBytesApprox(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  const base64Len = idx >= 0 ? dataUrl.length - idx - 1 : dataUrl.length;
  const bytes = Math.max(0, Math.round((base64Len * 3) / 4));
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}
