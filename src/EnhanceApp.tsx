import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  Cloud,
  Cpu,
  Download,
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { addPhoto, usePhotos, type Photo } from './photos';
import sakuraSample from './sakura.webp';
import {
  downloadDataUrl,
  formatBytesApprox,
  isCloudConfigured,
  loadImageElement,
  loadUpscalerSettings,
  prepareCanvas,
  readFileAsDataUrl,
  saveUpscalerSettings,
  upscaleImage,
  type EngineMode,
  type FaceRestoreMode,
  type UpscaleProgress,
  type UpscaleResult,
  type UpscaleScale,
  type UpscalerSettings,
} from './upscaler';

const unit = (n: number) => `calc(var(--p, 1cqw) * ${n})`;

function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  zoomed,
}: {
  beforeSrc: string;
  afterSrc: string;
  zoomed: boolean;
}) {
  const [split, setSplit] = useState(50);
  const dragging = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const updateSplit = (clientX: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(0, Math.min(100, pct)));
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSplit(e.clientX);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    e.stopPropagation();
    updateSplit(e.clientX);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={boxRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className="relative h-full w-full cursor-ew-resize touch-none select-none overflow-hidden rounded-2xl bg-black"
    >
      {/* Enhanced (After) base layer */}
      <img
        src={afterSrc}
        alt="Enhanced result"
        draggable={false}
        className="pointer-events-none h-full w-full object-contain transition-transform duration-300"
        style={zoomed ? { transform: 'scale(2)', transformOrigin: 'center center' } : undefined}
      />

      {/* Original (Before) clipped left layer */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      >
        <img
          src={beforeSrc}
          alt="Original photo"
          draggable={false}
          className="h-full w-full object-contain transition-transform duration-300"
          style={zoomed ? { transform: 'scale(2)', transformOrigin: 'center center' } : undefined}
        />
      </div>

      {/* Labels */}
      <span
        className="pointer-events-none absolute left-[3%] top-[3%] rounded-full bg-black/60 font-medium text-white/90 backdrop-blur-md"
        style={{ fontSize: unit(1.9), padding: `${unit(0.45)} ${unit(1.6)}` }}
      >
        Before
      </span>
      <span
        className="pointer-events-none absolute right-[3%] top-[3%] rounded-full bg-black/60 font-medium text-[#ffb4cf] backdrop-blur-md"
        style={{ fontSize: unit(1.9), padding: `${unit(0.45)} ${unit(1.6)}` }}
      >
        After
      </span>

      {/* Divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white/90 shadow-[0_0_8px_rgba(0,0,0,0.85)]"
        style={{ left: `${split}%` }}
      >
        <span
          className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-black/75 text-white shadow-lg backdrop-blur-md"
          style={{ width: unit(5.6), height: unit(5.6) }}
        >
          <svg viewBox="0 0 16 16" className="h-[52%] w-[52%]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 4.5 2.5 8l3 3.5" />
            <path d="M10.5 4.5 13.5 8l-3 3.5" />
          </svg>
        </span>
      </div>
    </div>
  );
}

export default function EnhanceApp({
  open,
  powerOn,
  active,
  home,
  incomingSrc,
  onClearIncoming,
  onOpenCamera,
  onShown,
}: {
  open: boolean;
  powerOn: boolean;
  active: boolean;
  home: number;
  incomingSrc?: string;
  onClearIncoming?: () => void;
  onOpenCamera?: () => void;
  onShown: (shown: boolean) => void;
}) {
  const photos = usePhotos();
  const [shown, setShown] = useState(false);

  const [selectedSrc, setSelectedSrc] = useState('');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [scale, setScale] = useState<UpscaleScale>(2);
  const [faceRestore, setFaceRestore] = useState<FaceRestoreMode>('none');

  const [settings, setSettings] = useState<UpscalerSettings>(() => loadUpscalerSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState('');
  const [draftKey, setDraftKey] = useState('');

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<UpscaleProgress | null>(null);
  const [result, setResult] = useState<UpscaleResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  const jobAbortRef = useRef<AbortController | null>(null);
  const skipCloudRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => onShown(shown), [shown, onShown]);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    setShown(active && powerOn);
    if (!active || !powerOn) {
      jobAbortRef.current?.abort();
      setBusy(false);
      setSettingsOpen(false);
    }
  }, [active, powerOn]);

  // Accept photo handed off directly from GalleryApp's "Enhance" button
  useEffect(() => {
    if (!incomingSrc || !active || !powerOn) return;
    setSelectedSrc(incomingSrc);
    setResult(null);
    setError(null);
    setSaved(false);
    setZoomed(false);
    onClearIncoming?.();
  }, [incomingSrc, active, powerOn, onClearIncoming]);

  // Phone back arrow returns to home screen
  useEffect(() => {
    jobAbortRef.current?.abort();
    setShown(false);
    setBusy(false);
    setSettingsOpen(false);
    setZoomed(false);
  }, [home]);

  // Putting phone away closes app cleanly
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => {
      jobAbortRef.current?.abort();
      setShown(false);
      setBusy(false);
      setSettingsOpen(false);
    }, 500);
    return () => window.clearTimeout(id);
  }, [open]);

  // Measure selected photo dimensions
  useEffect(() => {
    if (!selectedSrc) {
      setSourceDims(null);
      return;
    }
    let cancelled = false;
    loadImageElement(selectedSrc)
      .then(({ width, height }) => {
        if (!cancelled) setSourceDims({ w: width, h: height });
      })
      .catch(() => {
        if (!cancelled) setSourceDims(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSrc]);

  if (!shown) return null;

  const cloudReady = isCloudConfigured(settings);

  const pickPhoto = (src: string) => {
    jobAbortRef.current?.abort();
    setSelectedSrc(src);
    setResult(null);
    setError(null);
    setSaved(false);
    setZoomed(false);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      pickPhoto(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open image.');
    }
  };

  // Creates a small, soft sample from the bundled sakura backdrop so anyone can
  // test true neural-network upscaling immediately even before taking a photo.
  const loadDemoSample = async () => {
    try {
      const { img, width, height } = await loadImageElement(sakuraSample);
      const sample = prepareCanvas(img, width, height, 220);
      pickPhoto(sample.canvas.toDataURL('image/jpeg', 0.72));
    } catch {
      pickPhoto(sakuraSample);
    }
  };

  const startEnhance = async (overrideMode?: EngineMode) => {
    if (!selectedSrc || busy) return;
    jobAbortRef.current?.abort();
    const jobAbort = new AbortController();
    const skipCloud = new AbortController();
    jobAbortRef.current = jobAbort;
    skipCloudRef.current = skipCloud;

    const effectiveSettings: UpscalerSettings = overrideMode
      ? { ...settings, mode: overrideMode }
      : settings;

    setBusy(true);
    setError(null);
    setSaved(false);
    setZoomed(false);
    setProgress({ phase: 'preparing', label: 'Preparing photo…', percent: 2 });

    try {
      const nextResult = await upscaleImage({
        src: selectedSrc,
        scale,
        faceRestore,
        settings: effectiveSettings,
        signal: jobAbort.signal,
        skipCloudSignal: skipCloud.signal,
        onProgress: (p) => setProgress(p),
      });
      if (!jobAbort.signal.aborted) {
        setResult(nextResult);
      }
    } catch (err) {
      if (jobAbort.signal.aborted) return;
      setError(
        err instanceof Error ? err.message : 'Enhancement failed. Try switching to offline AI.',
      );
    } finally {
      if (jobAbortRef.current === jobAbort) {
        setBusy(false);
        setProgress(null);
        jobAbortRef.current = null;
        skipCloudRef.current = null;
      }
    }
  };

  const handleSaveToGallery = () => {
    if (!result || saved) return;
    addPhoto(
      result.dataUrl,
      {
        enhanced: true,
        engineLabel: result.engineLabel,
        scale: result.scale,
        width: result.outputWidth,
        height: result.outputHeight,
      },
      result.persistDataUrl,
    );
    setSaved(true);
  };

  const handleDownload = () => {
    if (!result) return;
    const tag = result.engine === 'cloud-zerogpu' ? 'realesrgan' : 'esrgan-slim';
    downloadDataUrl(result.dataUrl, `nighttdance-${tag}-${result.scale}x.png`);
  };

  const openSettings = () => {
    setDraftUrl(settings.cloudUrl);
    setDraftKey(settings.cloudAnonKey);
    setSettingsOpen(true);
  };

  const updateSettings = (patch: Partial<UpscalerSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveUpscalerSettings(next);
      return next;
    });
  };

  const saveCloudEndpoint = () => {
    updateSettings({
      cloudUrl: draftUrl.trim(),
      cloudAnonKey: draftKey.trim(),
    });
    setSettingsOpen(false);
  };

  const statusTone = !online
    ? 'border-amber-400/30 bg-amber-500/15 text-amber-200'
    : settings.mode === 'local'
      ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
      : cloudReady
        ? 'border-sky-400/30 bg-sky-500/15 text-sky-200'
        : 'border-white/15 bg-white/10 text-white/75';

  const statusText = !online
    ? 'Offline AI'
    : settings.mode === 'local'
      ? 'On-Device AI'
      : cloudReady
        ? settings.mode === 'cloud'
          ? 'Cloud Only'
          : 'Auto · Cloud+AI'
        : 'Auto · On-Device';

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-[#0b0d14] text-left text-white">
      <style>{`
        @keyframes enhanceScan {
          0% { transform: translateY(-100%); opacity: 0; }
          15%, 85% { opacity: 1; }
          100% { transform: translateY(420%); opacity: 0; }
        }
      `}</style>

      {/* Hidden device gallery picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Top header bar */}
      <div
        className="flex shrink-0 items-center justify-between px-[4.2%]"
        style={{ paddingTop: '11.2%', paddingBottom: unit(2.2) }}
      >
        <div className="flex min-w-0 items-center" style={{ gap: unit(1.8) }}>
          {selectedSrc ? (
            <button
              type="button"
              aria-label="Back to photo picker"
              onClick={() => {
                jobAbortRef.current?.abort();
                setBusy(false);
                setSelectedSrc('');
                setResult(null);
                setError(null);
                setZoomed(false);
              }}
              className="flex shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition active:scale-90"
              style={{ width: unit(6.6), height: unit(6.6) }}
            >
              <ChevronLeft style={{ width: unit(3.8), height: unit(3.8) }} />
            </button>
          ) : null}
          <div className="min-w-0">
            <h2
              className="truncate font-semibold leading-none tracking-tight text-white"
              style={{ fontSize: unit(selectedSrc ? 4.4 : 5.6) }}
            >
              Enhance
            </h2>
            <p
              className="truncate text-white/50"
              style={{ fontSize: unit(2.15), marginTop: unit(0.55) }}
            >
              {selectedSrc
                ? sourceDims
                  ? `${sourceDims.w}×${sourceDims.h} px`
                  : 'Ready to upscale'
                : 'Pick from Gallery'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center" style={{ gap: unit(1.3) }}>
          <button
            type="button"
            onClick={openSettings}
            className={`flex items-center rounded-full border font-medium transition active:scale-95 ${statusTone}`}
            style={{
              fontSize: unit(1.9),
              padding: `${unit(0.85)} ${unit(1.9)}`,
              gap: unit(0.9),
            }}
            aria-label="Engine settings"
          >
            {!online ? (
              <WifiOff style={{ width: unit(2.2), height: unit(2.2) }} />
            ) : settings.mode === 'local' || !cloudReady ? (
              <Cpu style={{ width: unit(2.2), height: unit(2.2) }} />
            ) : (
              <Cloud style={{ width: unit(2.2), height: unit(2.2) }} />
            )}
            {statusText}
          </button>
          <button
            type="button"
            onClick={openSettings}
            aria-label="Open upscaler settings"
            className="flex items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-white/85 transition active:scale-90"
            style={{ width: unit(6.4), height: unit(6.4) }}
          >
            <SlidersHorizontal style={{ width: unit(3), height: unit(3) }} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      {!selectedSrc ? (
        /* -------- GALLERY PICKER VIEW -------- */
        <div className="no-scrollbar flex-1 touch-pan-y overflow-y-auto overscroll-contain px-[4.2%] pb-[16%]">
          <div
            className="flex items-center justify-between"
            style={{ marginBottom: unit(2.6), marginTop: unit(1) }}
          >
            <span
              className="font-medium uppercase tracking-[0.14em] text-white/45"
              style={{ fontSize: unit(2.05) }}
            >
              Gallery ({photos.length})
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center rounded-full border border-white/20 bg-white/10 font-medium text-white transition active:scale-95"
              style={{
                fontSize: unit(2.2),
                padding: `${unit(1)} ${unit(2.4)}`,
                gap: unit(1.1),
              }}
            >
              <ImagePlus style={{ width: unit(2.6), height: unit(2.6) }} />
              Import
            </button>
          </div>

          {photos.length > 0 ? (
            <div className="grid grid-cols-3" style={{ gap: unit(1.2) }}>
              {photos.map((p: Photo, idx: number) => (
                <button
                  key={`${p.at}-${idx}`}
                  type="button"
                  aria-label="Select gallery picture to enhance"
                  onClick={() => pickPhoto(p.src)}
                  className="group relative block w-full overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] p-0 transition active:scale-95"
                  style={{ paddingBottom: '133.33%' }}
                >
                  <img
                    src={p.src}
                    alt=""
                    draggable={false}
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                  {p.enhanced && (
                    <span
                      className="absolute bottom-[5%] left-[6%] flex items-center rounded-full bg-black/70 font-medium text-[#ff9ec0] backdrop-blur-sm"
                      style={{
                        fontSize: unit(1.55),
                        padding: `${unit(0.2)} ${unit(1.1)}`,
                        gap: unit(0.45),
                      }}
                    >
                      <Sparkles style={{ width: unit(1.7), height: unit(1.7) }} />
                      {p.scale ? `${p.scale}×` : 'AI'}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div
              className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-center"
              style={{ padding: `${unit(7)} ${unit(4)}`, marginTop: unit(2) }}
            >
              <span
                className="flex items-center justify-center rounded-2xl bg-[#ff8fb6]/15 text-[#ff8fb6]"
                style={{ width: unit(11), height: unit(11), marginBottom: unit(2.6) }}
              >
                <Sparkles style={{ width: unit(5.6), height: unit(5.6) }} />
              </span>
              <p className="font-medium text-white" style={{ fontSize: unit(3.3) }}>
                No Gallery photos yet
              </p>
              <p
                className="text-white/50"
                style={{ fontSize: unit(2.35), marginTop: unit(1), maxWidth: '88%' }}
              >
                Import a photo, snap one with Camera, or test with a built-in low-res sample.
              </p>
              <div
                className="flex flex-wrap items-center justify-center"
                style={{ gap: unit(1.6), marginTop: unit(3.5) }}
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center rounded-full bg-white font-medium text-neutral-950 transition active:scale-95"
                  style={{ fontSize: unit(2.3), padding: `${unit(1.4)} ${unit(3)}`, gap: unit(1) }}
                >
                  <ImagePlus style={{ width: unit(2.7), height: unit(2.7) }} />
                  Import Photo
                </button>
                {onOpenCamera && (
                  <button
                    type="button"
                    onClick={onOpenCamera}
                    className="flex items-center rounded-full border border-white/20 bg-white/10 font-medium text-white transition active:scale-95"
                    style={{ fontSize: unit(2.3), padding: `${unit(1.4)} ${unit(3)}`, gap: unit(1) }}
                  >
                    <Camera style={{ width: unit(2.7), height: unit(2.7) }} />
                    Camera
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={loadDemoSample}
                className="text-[#ff9ec0] underline decoration-[#ff9ec0]/40 underline-offset-4 transition active:opacity-70"
                style={{ fontSize: unit(2.2), marginTop: unit(3) }}
              >
                Try with low-res sample photo
              </button>
            </div>
          )}

          {photos.length > 0 && (
            <button
              type="button"
              onClick={loadDemoSample}
              className="mt-[4%] flex w-full items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] text-white/60 transition active:scale-[0.98]"
              style={{ fontSize: unit(2.15), padding: `${unit(1.8)} ${unit(2)}`, gap: unit(1.1) }}
            >
              <Sparkles style={{ width: unit(2.5), height: unit(2.5) }} className="text-[#ff8fb6]" />
              Or test with low-res sample
            </button>
          )}
        </div>
      ) : (
        /* -------- STUDIO ENHANCE & COMPARE VIEW -------- */
        <div className="flex flex-1 flex-col overflow-hidden px-[4.2%] pb-[13.5%]">
          {/* Preview / Compare Stage */}
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/10 bg-black">
            {result ? (
              <BeforeAfterSlider
                beforeSrc={selectedSrc}
                afterSrc={result.dataUrl}
                zoomed={zoomed}
              />
            ) : (
              <img
                src={selectedSrc}
                alt="Selected photo"
                draggable={false}
                className="h-full w-full select-none object-contain"
              />
            )}

            {/* Zoom button after enhancement */}
            {result && !busy && (
              <button
                type="button"
                aria-label={zoomed ? 'Reset zoom' : 'Zoom in 2x'}
                onClick={() => setZoomed((z) => !z)}
                className="absolute bottom-[3%] right-[3%] z-10 flex items-center rounded-full border border-white/25 bg-black/65 text-white backdrop-blur-md transition active:scale-90"
                style={{ fontSize: unit(1.95), padding: `${unit(0.85)} ${unit(1.9)}`, gap: unit(0.8) }}
              >
                {zoomed ? (
                  <ZoomOut style={{ width: unit(2.5), height: unit(2.5) }} />
                ) : (
                  <ZoomIn style={{ width: unit(2.5), height: unit(2.5) }} />
                )}
                {zoomed ? '1×' : '2×'}
              </button>
            )}

            {/* Live processing overlay with scanning bar & skip-to-local action */}
            {busy && progress && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/65 backdrop-blur-[3px]">
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[18%] bg-gradient-to-b from-transparent via-[#ff8fb6]/30 to-transparent"
                  style={{ animation: 'enhanceScan 2.2s linear infinite' }}
                />
                <div
                  className="relative z-10 w-[82%] rounded-2xl border border-white/15 bg-[#0e111a]/90 text-center shadow-2xl backdrop-blur-xl"
                  style={{ padding: `${unit(3.2)} ${unit(3)}` }}
                >
                  <p className="font-medium text-white" style={{ fontSize: unit(2.85) }}>
                    {progress.label}
                  </p>
                  {progress.detail && (
                    <p
                      className="text-white/55"
                      style={{ fontSize: unit(2.05), marginTop: unit(0.7) }}
                    >
                      {progress.detail}
                    </p>
                  )}

                  {/* Progress bar */}
                  <div
                    className="w-full overflow-hidden rounded-full bg-white/15"
                    style={{ height: unit(1.05), marginTop: unit(2.4) }}
                  >
                    <div
                      className="h-full rounded-full bg-[#ff8fb6] transition-all duration-200"
                      style={{ width: `${Math.max(4, progress.percent ?? 8)}%` }}
                    />
                  </div>

                  <div
                    className="flex items-center justify-between text-white/50"
                    style={{ fontSize: unit(1.9), marginTop: unit(1.1) }}
                  >
                    <span>
                      {progress.elapsedMs
                        ? `${(progress.elapsedMs / 1000).toFixed(1)}s${progress.timeoutMs ? ` / ${Math.round(progress.timeoutMs / 1000)}s` : ''}`
                        : ''}
                    </span>
                    <span>{Math.round(progress.percent ?? 0)}%</span>
                  </div>

                  <div
                    className="flex items-center justify-center"
                    style={{ gap: unit(1.6), marginTop: unit(2.3) }}
                  >
                    {progress.canSkipToLocal && (
                      <button
                        type="button"
                        onClick={() => skipCloudRef.current?.abort()}
                        className="rounded-full border border-white/25 bg-white/10 font-medium text-white transition active:scale-95"
                        style={{ fontSize: unit(2.05), padding: `${unit(0.9)} ${unit(2.2)}` }}
                      >
                        Use Offline AI
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => jobAbortRef.current?.abort()}
                      className="font-medium text-white/55 transition active:opacity-70"
                      style={{ fontSize: unit(2.05), padding: `${unit(0.9)} ${unit(1.6)}` }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Result Telemetry / Fallback Info */}
          {result && !busy && (
            <div style={{ marginTop: unit(1.8) }}>
              <div className="flex items-center justify-between" style={{ gap: unit(1.5) }}>
                <span
                  className={`inline-flex items-center truncate rounded-full border font-medium ${
                    result.engine === 'cloud-zerogpu'
                      ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                      : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  }`}
                  style={{
                    fontSize: unit(1.9),
                    padding: `${unit(0.5)} ${unit(1.8)}`,
                    gap: unit(0.8),
                  }}
                >
                  {result.engine === 'cloud-zerogpu' ? (
                    <Cloud style={{ width: unit(2.1), height: unit(2.1) }} />
                  ) : (
                    <Cpu style={{ width: unit(2.1), height: unit(2.1) }} />
                  )}
                  {result.modelLabel}
                </span>
                <span className="shrink-0 text-white/55" style={{ fontSize: unit(1.95) }}>
                  {result.inputWidth}×{result.inputHeight} → {result.outputWidth}×{result.outputHeight} · {(result.elapsedMs / 1000).toFixed(1)}s
                </span>
              </div>
              {result.fellBackFromCloud && result.fallbackMessage && (
                <p
                  className="truncate text-white/50"
                  style={{ fontSize: unit(1.85), marginTop: unit(0.8) }}
                >
                  {result.fallbackMessage}
                </p>
              )}
            </div>
          )}

          {/* Error banner (only in Cloud Only mode or decode failures) */}
          {error && !busy && (
            <div
              className="flex items-center justify-between rounded-xl border border-rose-400/30 bg-rose-500/15"
              style={{ marginTop: unit(1.8), padding: `${unit(1.6)} ${unit(2.2)}`, gap: unit(1.5) }}
            >
              <p className="min-w-0 text-rose-100" style={{ fontSize: unit(2.05) }}>
                {error}
              </p>
              <button
                type="button"
                onClick={() => startEnhance('local')}
                className="shrink-0 rounded-full bg-white font-medium text-neutral-950 transition active:scale-95"
                style={{ fontSize: unit(2), padding: `${unit(0.8)} ${unit(2)}` }}
              >
                Use Offline AI
              </button>
            </div>
          )}

          {/* Bottom Controls Dock */}
          <div
            className="shrink-0 rounded-2xl border border-white/12 bg-white/[0.06] backdrop-blur-xl"
            style={{ marginTop: unit(1.8), padding: `${unit(2.1)} ${unit(2.4)}` }}
          >
            {!result ? (
              <>
                <div className="flex items-center justify-between" style={{ gap: unit(2) }}>
                  {/* Scale selector */}
                  <div
                    className="flex items-center rounded-full bg-black/45 p-[2px]"
                    style={{ gap: unit(0.4) }}
                  >
                    {([2, 3, 4] as UpscaleScale[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={busy}
                        onClick={() => setScale(s)}
                        className={`rounded-full font-semibold transition ${
                          scale === s ? 'bg-white text-neutral-950' : 'text-white/65'
                        }`}
                        style={{
                          fontSize: unit(2.2),
                          padding: `${unit(0.95)} ${unit(2.5)}`,
                        }}
                      >
                        {s}×
                      </button>
                    ))}
                  </div>

                  {/* Face restoration (used on Cloud ZeroGPU) */}
                  <div className="flex min-w-0 items-center" style={{ gap: unit(0.8) }}>
                    {(
                      [
                        { id: 'none', label: 'Natural' },
                        { id: 'gfpgan', label: 'GFPGAN' },
                        { id: 'codeformer', label: 'Faces' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={busy}
                        onClick={() => setFaceRestore(opt.id)}
                        className={`rounded-full border font-medium transition ${
                          faceRestore === opt.id
                            ? 'border-[#ff8fb6]/70 bg-[#ff8fb6]/20 text-[#ffb4cf]'
                            : 'border-white/12 bg-white/[0.04] text-white/60'
                        }`}
                        style={{
                          fontSize: unit(1.85),
                          padding: `${unit(0.8)} ${unit(1.6)}`,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => startEnhance()}
                  className="flex w-full items-center justify-center rounded-full bg-white font-semibold text-neutral-950 shadow-lg transition active:scale-[0.98] disabled:opacity-50"
                  style={{
                    marginTop: unit(2),
                    padding: `${unit(2.1)} ${unit(3)}`,
                    fontSize: unit(2.75),
                    gap: unit(1.3),
                  }}
                >
                  <Sparkles style={{ width: unit(3.1), height: unit(3.1) }} />
                  Enhance {scale}×
                </button>
              </>
            ) : (
              <div className="flex items-center" style={{ gap: unit(1.5) }}>
                <button
                  type="button"
                  onClick={handleSaveToGallery}
                  disabled={saved}
                  className={`flex flex-1 items-center justify-center rounded-full font-semibold transition active:scale-[0.98] ${
                    saved
                      ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'bg-white text-neutral-950 shadow-lg'
                  }`}
                  style={{
                    padding: `${unit(2)} ${unit(2.4)}`,
                    fontSize: unit(2.5),
                    gap: unit(1.1),
                  }}
                >
                  {saved ? (
                    <Check style={{ width: unit(2.8), height: unit(2.8) }} />
                  ) : (
                    <Sparkles style={{ width: unit(2.7), height: unit(2.7) }} />
                  )}
                  {saved ? 'Saved to Gallery' : 'Save to Gallery'}
                </button>

                <button
                  type="button"
                  aria-label="Download PNG"
                  title={`Download (${formatBytesApprox(result.dataUrl)})`}
                  onClick={handleDownload}
                  className="flex shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition active:scale-90"
                  style={{ width: unit(7.8), height: unit(7.8) }}
                >
                  <Download style={{ width: unit(3.2), height: unit(3.2) }} />
                </button>

                <button
                  type="button"
                  aria-label="Adjust and re-enhance"
                  onClick={() => {
                    setResult(null);
                    setSaved(false);
                    setZoomed(false);
                  }}
                  className="flex shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition active:scale-90"
                  style={{ width: unit(7.8), height: unit(7.8) }}
                >
                  <RotateCcw style={{ width: unit(3.1), height: unit(3.1) }} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-up Engine Settings Sheet */}
      {settingsOpen && (
        <div
          className="absolute inset-0 z-30 flex items-end bg-black/60 backdrop-blur-[2px]"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-white/15 bg-[#121622] px-[5%] pb-[13%] pt-[4%]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between" style={{ marginBottom: unit(2.8) }}>
              <div>
                <h3 className="font-semibold text-white" style={{ fontSize: unit(3.6) }}>
                  Upscaler Engine
                </h3>
                <p className="text-white/50" style={{ fontSize: unit(2.05) }}>
                  Zero-cost Cloud GPU + Offline AI backup
                </p>
              </div>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => setSettingsOpen(false)}
                className="flex items-center justify-center rounded-full bg-white/10 text-white/80"
                style={{ width: unit(6.2), height: unit(6.2) }}
              >
                <X style={{ width: unit(3.2), height: unit(3.2) }} />
              </button>
            </div>

            {/* Engine Mode */}
            <p className="uppercase tracking-[0.12em] text-white/45" style={{ fontSize: unit(1.85), marginBottom: unit(1.2) }}>
              Mode
            </p>
            <div className="grid grid-cols-3 rounded-xl bg-black/40 p-1" style={{ gap: unit(0.8), marginBottom: unit(2.6) }}>
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'cloud', label: 'Cloud GPU' },
                  { id: 'local', label: 'Offline AI' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ mode: m.id })}
                  className={`rounded-lg font-medium transition ${
                    settings.mode === m.id ? 'bg-white text-neutral-950' : 'text-white/65'
                  }`}
                  style={{ fontSize: unit(2.15), padding: `${unit(1.1)} 0` }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Timeout */}
            <p className="uppercase tracking-[0.12em] text-white/45" style={{ fontSize: unit(1.85), marginBottom: unit(1.2) }}>
              Cloud Timeout Fallback
            </p>
            <div className="grid grid-cols-3 rounded-xl bg-black/40 p-1" style={{ gap: unit(0.8), marginBottom: unit(2.6) }}>
              {[10_000, 20_000, 30_000].map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => updateSettings({ cloudTimeoutMs: ms })}
                  className={`rounded-lg font-medium transition ${
                    settings.cloudTimeoutMs === ms ? 'bg-white text-neutral-950' : 'text-white/65'
                  }`}
                  style={{ fontSize: unit(2.15), padding: `${unit(1.05)} 0` }}
                >
                  {ms / 1000}s
                </button>
              ))}
            </div>

            {/* Optional Supabase Edge Function URL */}
            <p className="uppercase tracking-[0.12em] text-white/45" style={{ fontSize: unit(1.85), marginBottom: unit(1.1) }}>
              Supabase Edge Function URL (optional)
            </p>
            <input
              type="url"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="https://xyz.supabase.co/functions/v1/upscale-image"
              className="w-full rounded-xl border border-white/15 bg-black/45 text-white placeholder:text-white/30 focus:border-[#ff8fb6]/70 focus:outline-none"
              style={{ fontSize: unit(2.05), padding: `${unit(1.4)} ${unit(2)}`, marginBottom: unit(1.6) }}
            />
            <input
              type="password"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="Anon key (only if verify_jwt is on)"
              className="w-full rounded-xl border border-white/15 bg-black/45 text-white placeholder:text-white/30 focus:border-[#ff8fb6]/70 focus:outline-none"
              style={{ fontSize: unit(2.05), padding: `${unit(1.4)} ${unit(2)}`, marginBottom: unit(2.4) }}
            />

            <button
              type="button"
              onClick={saveCloudEndpoint}
              className="w-full rounded-full bg-white font-semibold text-neutral-950 transition active:scale-[0.98]"
              style={{ fontSize: unit(2.45), padding: `${unit(1.8)} 0` }}
            >
              Save Settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
