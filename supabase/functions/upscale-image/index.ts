// Lightweight Supabase Edge Function for free Real-ESRGAN (+ GFPGAN / CodeFormer)
// image upscaling via a Hugging Face ZeroGPU Gradio Space.
//
// Zero-cost architecture:
//   Client -> this Edge Function -> HF ZeroGPU Gradio Space (/gradio_api/upload + /gradio_api/call/*)
//   If the Space is sleeping, busy, rate-limited, or times out, this function returns
//   a structured 429/503/504 JSON error so the client seamlessly falls back to the
//   in-browser UpscalerJS (ESRGAN Slim) engine.
//
// Optional Supabase Secrets:
//   HF_TOKEN             - Free Hugging Face access token for better ZeroGPU quotas
//   HF_UPSCALE_SPACES    - Comma-separated Gradio Space URLs or owner/space IDs
//   HF_UPSCALE_SPACE     - Single override Space URL or owner/space ID
//   HF_FACE_RESTORE_DEFAULT - "none" | "gfpgan" | "codeformer" (default: "none")
//   UPSTREAM_TIMEOUT_MS  - Per-space timeout in ms (default: 22000)
//   ALLOWED_ORIGIN       - CORS Allow-Origin header (default: "*")

type FaceRestoreMode = 'none' | 'gfpgan' | 'codeformer';
type UpscaleScale = 2 | 3 | 4;

type ErrorReason =
  | 'INVALID_INPUT'
  | 'SPACE_SLEEPING'
  | 'GPU_BUSY'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'BAD_RESPONSE'
  | 'UPSTREAM_ERROR';

interface UpscaleRequestBody {
  image: string; // data URL or base64 string
  scale?: number;
  faceRestore?: FaceRestoreMode;
  fidelity?: number; // CodeFormer fidelity weight 0..1
  space?: string; // Optional override (restricted to safe hf.space hosts)
}

interface GradioParameter {
  label?: string;
  parameter_name?: string;
  parameter_has_default?: boolean;
  parameter_default?: unknown;
  type?: { type?: string };
  python_type?: { type?: string };
  component?: string;
}

interface GradioEndpointInfo {
  parameters?: GradioParameter[];
  returns?: unknown[];
}

interface GradioInfoResponse {
  named_endpoints?: Record<string, GradioEndpointInfo>;
}

const DEFAULT_SPACES = [
  // Multi-model Real-ESRGAN + GFPGAN / RestoreFormer++ / CodeFormer Gradio Space
  'https://avans06-image-face-upscale-restoration-gfpgan-restoreformer-codeformer-gpen.hf.space',
  // Fallback public Real-ESRGAN Spaces (users can override via HF_UPSCALE_SPACES)
  'https://ai-forever-real-esrgan.hf.space',
];

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB decoded limit
const DEFAULT_TIMEOUT_MS = 22_000;

function corsHeaders(req: Request): Record<string, string> {
  const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN') ?? '*';
  const reqOrigin = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin':
      allowedOrigin === '*' ? '*' : reqOrigin === allowedOrigin ? allowedOrigin : allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ip-token',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function jsonResponse(
  req: Request,
  status: number,
  body: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeSpaceUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;

  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      // Only allow HTTPS hf.space endpoints (or explicitly configured env hosts)
      return parsed.protocol === 'https:' ? parsed.origin : null;
    } catch {
      return null;
    }
  }

  // Convert "owner/space-name" -> "https://owner-space-name.hf.space"
  const match = trimmed.match(/^([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)$/);
  if (!match) return null;
  const slug = `${match[1]}-${match[2]}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  return `https://${slug}.hf.space`;
}

function isAllowedClientSpaceOverride(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('.hf.space');
  } catch {
    return false;
  }
}

function getCandidateSpaces(requestedSpace?: string): string[] {
  const envSingle = Deno.env.get('HF_UPSCALE_SPACE');
  const envList = Deno.env.get('HF_UPSCALE_SPACES');

  const rawList: string[] = [];
  if (requestedSpace) {
    const normalized = normalizeSpaceUrl(requestedSpace);
    if (normalized && isAllowedClientSpaceOverride(normalized)) {
      rawList.push(normalized);
    }
  }
  if (envSingle) rawList.push(envSingle);
  if (envList) rawList.push(...envList.split(','));
  if (rawList.length === 0) rawList.push(...DEFAULT_SPACES);

  const unique: string[] = [];
  for (const item of rawList) {
    const normalized = normalizeSpaceUrl(item);
    if (normalized && !unique.includes(normalized)) unique.push(normalized);
  }
  return unique;
}

function parseDataUrl(input: string): { bytes: Uint8Array; mimeType: string; ext: string } {
  const dataUrlMatch = input.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  const mimeType = dataUrlMatch ? dataUrlMatch[1].toLowerCase() : 'image/jpeg';
  const base64 = (dataUrlMatch ? dataUrlMatch[2] : input).replace(/\s+/g, '');

  const bin = atob(base64);
  if (bin.length === 0) throw new Error('Empty image payload.');
  if (bin.length > MAX_IMAGE_BYTES) throw new Error('Image exceeds 10 MB limit.');

  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  const ext =
    mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  return { bytes, mimeType, ext };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function buildAuthHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  const hfToken = Deno.env.get('HF_TOKEN');
  if (hfToken) headers['Authorization'] = `Bearer ${hfToken}`;
  const ipToken = req.headers.get('X-IP-Token');
  if (ipToken) headers['X-IP-Token'] = ipToken;
  return headers;
}

class SpaceError extends Error {
  reason: ErrorReason;
  status: number;
  constructor(reason: ErrorReason, message: string, status = 503) {
    super(message);
    this.reason = reason;
    this.status = status;
  }
}

function classifyHttpError(status: number, bodyText: string): SpaceError {
  const lower = bodyText.toLowerCase();
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return new SpaceError('RATE_LIMITED', 'Cloud GPU rate limit or ZeroGPU quota reached.', 429);
  }
  if (
    status === 503 ||
    lower.includes('sleeping') ||
    lower.includes('paused') ||
    lower.includes('building') ||
    lower.includes('loading')
  ) {
    return new SpaceError('SPACE_SLEEPING', 'Cloud GPU Space is sleeping or starting up.', 503);
  }
  if (lower.includes('queue') || lower.includes('busy') || lower.includes('capacity')) {
    return new SpaceError('GPU_BUSY', 'Cloud GPU queue is currently busy.', 503);
  }
  return new SpaceError('UPSTREAM_ERROR', `Upstream Space returned HTTP ${status}.`, 502);
}

function resolveFaceRestoreValue(mode: FaceRestoreMode, defaultValue: unknown): unknown {
  if (mode === 'none') {
    if (typeof defaultValue === 'string' && defaultValue.toLowerCase().includes('none')) {
      return defaultValue;
    }
    return 'None';
  }
  if (mode === 'codeformer') return 'CodeFormer';
  return 'GFPGANv1.4';
}

function resolveUpscaleModelValue(scale: UpscaleScale, defaultValue: unknown): unknown {
  if (typeof defaultValue === 'string') {
    if (scale === 2 && defaultValue.toLowerCase().includes('x4')) return 'RealESRGAN_x2plus';
    if (defaultValue.toLowerCase().includes('realesr')) {
      return scale === 2 ? 'RealESRGAN_x2plus' : 'RealESRGAN_x4plus';
    }
  }
  return scale === 2 ? 'RealESRGAN_x2plus' : 'RealESRGAN_x4plus';
}

function buildGradioPayload(
  info: GradioInfoResponse | null,
  fileData: { path: string; url: string; orig_name: string; mime_type: string },
  scale: UpscaleScale,
  faceRestore: FaceRestoreMode,
  fidelity: number,
): { endpoint: string; data: unknown[]; modelLabel: string } {
  const endpoints = info?.named_endpoints ?? {};
  const names = Object.keys(endpoints);

  // Pick the most likely upscaling/inference endpoint from the Space's schema
  const endpoint =
    names.find((n) => /upscal|enhance|restor|infer|predict|run/i.test(n)) ??
    names[0] ??
    '/predict';
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const params = endpoints[endpoint]?.parameters ?? [];

  const filePayload = {
    path: fileData.path,
    url: fileData.url,
    orig_name: fileData.orig_name,
    mime_type: fileData.mime_type,
    meta: { _type: 'gradio.FileData' },
  };

  if (params.length === 0) {
    return {
      endpoint: cleanEndpoint,
      data: [filePayload],
      modelLabel: 'Real-ESRGAN',
    };
  }

  let imageAssigned = false;
  const data = params.map((param) => {
    const key = `${param.parameter_name ?? ''} ${param.label ?? ''}`.toLowerCase();
    const component = (param.component ?? '').toLowerCase();
    const typeStr = `${param.type?.type ?? ''} ${param.python_type?.type ?? ''}`.toLowerCase();

    if (!imageAssigned && (component.includes('image') || typeStr.includes('filedata') || key.includes('image') || key.includes('input'))) {
      imageAssigned = true;
      return filePayload;
    }
    if (key.includes('face') && (key.includes('model') || key.includes('version') || key.includes('restor'))) {
      return resolveFaceRestoreValue(faceRestore, param.parameter_default);
    }
    if (key.includes('upscale') && (key.includes('model') || key.includes('version'))) {
      return resolveUpscaleModelValue(scale, param.parameter_default);
    }
    if (key.includes('rescal') || key.includes('scale') || key.includes('factor')) {
      return scale;
    }
    if (key.includes('fidelity') || key.includes('weight') || key.includes('codeformer')) {
      return fidelity;
    }
    if (key.includes('png')) {
      return true;
    }
    if (param.parameter_has_default) {
      return param.parameter_default;
    }
    return null;
  });

  if (!imageAssigned) data[0] = filePayload;

  const modelLabel =
    faceRestore === 'codeformer'
      ? `Real-ESRGAN ${scale}× + CodeFormer`
      : faceRestore === 'gfpgan'
        ? `Real-ESRGAN ${scale}× + GFPGAN`
        : `Real-ESRGAN ${scale}×`;

  return { endpoint: cleanEndpoint, data, modelLabel };
}

function extractOutputImageUrl(resultData: unknown[], baseUrl: string): string | null {
  for (const item of resultData) {
    if (!item) continue;
    if (typeof item === 'string') {
      if (item.startsWith('data:image/') || item.startsWith('https://')) return item;
      if (item.startsWith('/')) return `${baseUrl}${item}`;
    }
    if (typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      if (typeof obj.url === 'string' && obj.url.startsWith('http')) return obj.url;
      if (typeof obj.path === 'string') {
        if (obj.path.startsWith('http')) return obj.path;
        return `${baseUrl}/gradio_api/file=${encodeURIComponent(obj.path)}`;
      }
      // Handle ImageSlider tuples or nested arrays
      if (Array.isArray(obj.value)) {
        const nested = extractOutputImageUrl(obj.value, baseUrl);
        if (nested) return nested;
      }
    }
    if (Array.isArray(item)) {
      const nested = extractOutputImageUrl(item, baseUrl);
      if (nested) return nested;
    }
  }
  return null;
}

async function parseGradioSse(response: Response): Promise<unknown[]> {
  const reader = response.body?.getReader();
  if (!reader) throw new SpaceError('BAD_RESPONSE', 'Missing SSE stream body.', 502);

  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentEvent = '';
        continue;
      }
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
        continue;
      }
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();

      if (currentEvent === 'error') {
        const lower = payload.toLowerCase();
        if (lower.includes('quota') || lower.includes('rate')) {
          throw new SpaceError('RATE_LIMITED', payload || 'ZeroGPU quota exceeded.', 429);
        }
        if (lower.includes('queue') || lower.includes('busy')) {
          throw new SpaceError('GPU_BUSY', payload || 'ZeroGPU queue is busy.', 503);
        }
        throw new SpaceError('UPSTREAM_ERROR', payload || 'Gradio inference error.', 502);
      }

      if (currentEvent === 'complete') {
        try {
          const parsed = JSON.parse(payload);
          if (Array.isArray(parsed)) return parsed;
          return [parsed];
        } catch {
          throw new SpaceError('BAD_RESPONSE', 'Failed to parse Gradio complete event.', 502);
        }
      }
    }
  }

  throw new SpaceError('BAD_RESPONSE', 'Gradio stream ended before completion.', 502);
}

async function callGradioSpace(
  baseUrl: string,
  req: Request,
  imageBytes: Uint8Array,
  mimeType: string,
  ext: string,
  scale: UpscaleScale,
  faceRestore: FaceRestoreMode,
  fidelity: number,
  timeoutMs: number,
): Promise<{ image: string; mimeType: string; space: string; model: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const authHeaders = buildAuthHeaders(req);

  try {
    // 1. Inspect the Space schema (fast check — also detects sleeping Spaces immediately)
    let apiPrefix = '/gradio_api';
    let info: GradioInfoResponse | null = null;

    const infoRes = await fetch(`${baseUrl}/gradio_api/info`, {
      headers: authHeaders,
      signal: controller.signal,
    });
    if (infoRes.ok) {
      info = (await infoRes.json()) as GradioInfoResponse;
    } else if (infoRes.status === 404) {
      // Older Gradio 3/4 Space fallback
      apiPrefix = '';
      const legacyRes = await fetch(`${baseUrl}/info`, {
        headers: authHeaders,
        signal: controller.signal,
      });
      if (legacyRes.ok) {
        info = (await legacyRes.json()) as GradioInfoResponse;
      }
    } else {
      throw classifyHttpError(infoRes.status, await infoRes.text());
    }

    // 2. Upload input image as multipart FormData
    const form = new FormData();
    const blob = new Blob([imageBytes], { type: mimeType });
    const origName = `input.${ext}`;
    form.append('files', blob, origName);

    const uploadRes = await fetch(`${baseUrl}${apiPrefix}/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: form,
      signal: controller.signal,
    });
    if (!uploadRes.ok) {
      throw classifyHttpError(uploadRes.status, await uploadRes.text());
    }
    const uploadedPaths = (await uploadRes.json()) as string[];
    const remotePath = Array.isArray(uploadedPaths) ? uploadedPaths[0] : null;
    if (!remotePath) {
      throw new SpaceError('BAD_RESPONSE', 'Space upload did not return a file path.', 502);
    }

    const fileData = {
      path: remotePath,
      url: `${baseUrl}${apiPrefix}/file=${encodeURIComponent(remotePath)}`,
      orig_name: origName,
      mime_type: mimeType,
    };

    // 3. Submit job to queue
    const { endpoint, data, modelLabel } = buildGradioPayload(
      info,
      fileData,
      scale,
      faceRestore,
      fidelity,
    );

    const submitRes = await fetch(`${baseUrl}${apiPrefix}/call/${endpoint}`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data }),
      signal: controller.signal,
    });
    if (!submitRes.ok) {
      throw classifyHttpError(submitRes.status, await submitRes.text());
    }

    const submitJson = (await submitRes.json()) as { event_id?: string };
    if (!submitJson.event_id) {
      throw new SpaceError('BAD_RESPONSE', 'Gradio Space did not return an event_id.', 502);
    }

    // 4. Stream SSE result until complete / error / abort timeout
    const streamRes = await fetch(`${baseUrl}${apiPrefix}/call/${endpoint}/${submitJson.event_id}`, {
      headers: {
        ...authHeaders,
        Accept: 'text/event-stream',
      },
      signal: controller.signal,
    });
    if (!streamRes.ok) {
      throw classifyHttpError(streamRes.status, await streamRes.text());
    }

    const resultData = await parseGradioSse(streamRes);
    const outUrl = extractOutputImageUrl(resultData, baseUrl);
    if (!outUrl) {
      throw new SpaceError('BAD_RESPONSE', 'No upscaled image URL returned by Space.', 502);
    }

    if (outUrl.startsWith('data:image/')) {
      const match = outUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      return {
        image: outUrl,
        mimeType: match?.[1] ?? 'image/png',
        space: baseUrl,
        model: modelLabel,
      };
    }

    // 5. Fetch generated image and encode to base64 data URL so client can draw/compare with zero CORS issues
    const outRes = await fetch(outUrl, {
      headers: authHeaders,
      signal: controller.signal,
    });
    if (!outRes.ok) {
      throw classifyHttpError(outRes.status, 'Failed to download upscaled output image.');
    }
    const outMime = outRes.headers.get('content-type')?.split(';')[0] ?? 'image/png';
    const outBuffer = await outRes.arrayBuffer();
    const outDataUrl = `data:${outMime};base64,${arrayBufferToBase64(outBuffer)}`;

    return {
      image: outDataUrl,
      mimeType: outMime,
      space: baseUrl,
      model: modelLabel,
    };
  } catch (err) {
    if (err instanceof SpaceError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SpaceError('TIMEOUT', `Cloud GPU timed out after ${timeoutMs}ms.`, 504);
    }
    throw new SpaceError(
      'UPSTREAM_ERROR',
      err instanceof Error ? err.message : 'Unexpected upstream error.',
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  // Lightweight health check so the phone app can probe configuration status
  if (req.method === 'GET') {
    return jsonResponse(req, 200, {
      ok: true,
      engine: 'cloud-zerogpu',
      spaces: getCandidateSpaces(),
      hasToken: Boolean(Deno.env.get('HF_TOKEN')),
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, 405, {
      error: 'Method not allowed. Use POST.',
      reason: 'INVALID_INPUT',
      fallbackRecommended: false,
    });
  }

  const startedAt = Date.now();
  let body: UpscaleRequestBody;
  try {
    body = (await req.json()) as UpscaleRequestBody;
  } catch {
    return jsonResponse(req, 400, {
      error: 'Invalid JSON request body.',
      reason: 'INVALID_INPUT',
      fallbackRecommended: false,
    });
  }

  if (!body?.image || typeof body.image !== 'string') {
    return jsonResponse(req, 400, {
      error: 'Missing `image` base64 or data URL.',
      reason: 'INVALID_INPUT',
      fallbackRecommended: false,
    });
  }

  const scale: UpscaleScale =
    body.scale === 2 || body.scale === 3 || body.scale === 4 ? body.scale : 2;
  const defaultFace =
    (Deno.env.get('HF_FACE_RESTORE_DEFAULT') as FaceRestoreMode | undefined) ?? 'none';
  const faceRestore: FaceRestoreMode =
    body.faceRestore === 'gfpgan' || body.faceRestore === 'codeformer' || body.faceRestore === 'none'
      ? body.faceRestore
      : defaultFace;
  const fidelity =
    typeof body.fidelity === 'number' && Number.isFinite(body.fidelity)
      ? Math.min(1, Math.max(0, body.fidelity))
      : 0.7;

  let parsedImage: { bytes: Uint8Array; mimeType: string; ext: string };
  try {
    parsedImage = parseDataUrl(body.image);
  } catch (err) {
    return jsonResponse(req, 400, {
      error: err instanceof Error ? err.message : 'Invalid image payload.',
      reason: 'INVALID_INPUT',
      fallbackRecommended: false,
    });
  }

  const envTimeout = Number(Deno.env.get('UPSTREAM_TIMEOUT_MS'));
  const timeoutMs =
    Number.isFinite(envTimeout) && envTimeout >= 3000 && envTimeout <= 60000
      ? envTimeout
      : DEFAULT_TIMEOUT_MS;

  const spaces = getCandidateSpaces(body.space);
  const perSpaceTimeout = Math.max(8_000, Math.floor(timeoutMs / Math.max(1, spaces.length)));
  let lastError: SpaceError = new SpaceError('SPACE_SLEEPING', 'No cloud GPU Spaces available.', 503);

  for (const spaceUrl of spaces) {
    try {
      const result = await callGradioSpace(
        spaceUrl,
        req,
        parsedImage.bytes,
        parsedImage.mimeType,
        parsedImage.ext,
        scale,
        faceRestore,
        fidelity,
        perSpaceTimeout,
      );

      return jsonResponse(req, 200, {
        image: result.image,
        mimeType: result.mimeType,
        engine: 'cloud-zerogpu',
        space: result.space,
        model: result.model,
        scale,
        faceRestore,
        elapsedMs: Date.now() - startedAt,
      });
    } catch (err) {
      lastError =
        err instanceof SpaceError
          ? err
          : new SpaceError('UPSTREAM_ERROR', 'Cloud GPU request failed.', 502);
    }
  }

  return jsonResponse(req, lastError.status, {
    error: lastError.message,
    reason: lastError.reason,
    fallbackRecommended: true,
    elapsedMs: Date.now() - startedAt,
  });
});
