import { useEffect, useState } from 'react';
import { Camera, Check, ChevronLeft, ChevronUp, Home, Image as ImageIcon, Lock, Sparkles, Wallpaper } from 'lucide-react';
import sakuraLogo from './sakura-logo.webp';
import {
  WALLPAPERS,
  setWallpaperId,
  useWallpaperId,
  type WallpaperCollection,
} from './wallpapers';

const unit = (n: number) => `calc(var(--p, 1cqw) * ${n})`;

type PreviewTab = 'lock' | 'home';

const MINI_APPS = [
  { id: 'music', label: 'Sakura' },
  { id: 'camera', label: 'Camera' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'wallpapers', label: 'Wallpaper' },
  { id: 'enhance', label: 'Enhance' },
] as const;

export default function WallpapersApp({
  open, // the phone is out
  powerOn, // false when the phone is switched off
  active, // Wallpapers is the open app
  home, // goes up each time the phone's back arrow is pressed
  time,
  dateLabel,
  onShown,
}: {
  open: boolean;
  powerOn: boolean;
  active: boolean;
  home: number;
  time: string;
  dateLabel: string;
  onShown: (shown: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  const [selected, setSelected] = useState<WallpaperCollection | null>(null);
  const [tab, setTab] = useState<PreviewTab>('lock');
  const [justApplied, setJustApplied] = useState(false);
  const activeId = useWallpaperId();
  const activeCollection = WALLPAPERS.find((w) => w.id === activeId) ?? WALLPAPERS[0];

  useEffect(() => onShown(shown), [shown, onShown]);

  useEffect(() => {
    setShown(active && powerOn);
    if (!active || !powerOn) {
      setSelected(null);
      setTab('lock');
      setJustApplied(false);
    }
  }, [active, powerOn]);

  // the phone's back arrow returns to the home screen
  useEffect(() => {
    setShown(false);
    setSelected(null);
    setTab('lock');
    setJustApplied(false);
  }, [home]);

  // putting the phone away closes the app
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => {
      setShown(false);
      setSelected(null);
      setTab('lock');
      setJustApplied(false);
    }, 500);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!justApplied) return;
    const id = window.setTimeout(() => setJustApplied(false), 1800);
    return () => window.clearTimeout(id);
  }, [justApplied]);

  if (!shown) return null;

  const isSelectedActive = selected ? selected.id === activeId : false;

  const handleApply = (collection: WallpaperCollection) => {
    setWallpaperId(collection.id);
    setJustApplied(true);
  };

  // Full-screen interactive Lock / Home preview for the chosen collection
  if (selected) {
    const slot = tab === 'lock' ? selected.lock : selected.home;
    const darkInk = tab === 'home' && slot.light;

    return (
      <div className="absolute inset-0 overflow-hidden bg-black text-white">
        <img
          src={slot.src}
          alt={`${selected.name} ${tab} screen wallpaper`}
          draggable={false}
          className="h-full w-full select-none object-cover transition-opacity duration-300"
          style={{ objectPosition: slot.position }}
        />
        {slot.scrim && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: slot.scrim }}
          />
        )}

        {/* Realistic live Lock Screen or Home Screen overlay preview */}
        {tab === 'lock' ? (
          <div className="pointer-events-none absolute inset-0 pt-[21%] text-center text-white">
            <p
              className="font-serif font-light leading-none [text-shadow:0_2px_18px_rgba(0,0,0,0.45)]"
              style={{ fontSize: unit(14.5) }}
            >
              {time}
            </p>
            <p
              className="[text-shadow:0_1px_8px_rgba(0,0,0,0.5)]"
              style={{ marginTop: unit(1.5), fontSize: unit(3.1) }}
            >
              {dateLabel}
            </p>
            <div
              className="absolute bottom-[19%] left-0 right-0 flex flex-col items-center opacity-90 [text-shadow:0_1px_8px_rgba(0,0,0,0.55)]"
              style={{ fontSize: unit(2.5) }}
            >
              <ChevronUp style={{ width: unit(5), height: unit(5) }} />
              Swipe up
            </div>
          </div>
        ) : (
          <div
            className="pointer-events-none absolute inset-x-[6.5%] top-[13.8%] grid grid-cols-4 opacity-95"
            style={{ columnGap: unit(3.8), rowGap: unit(4.2) }}
          >
            {MINI_APPS.map((app) => (
              <div key={app.id} className="flex flex-col items-center text-center">
                <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[26%] bg-black shadow-lg">
                  {app.id === 'music' ? (
                    <img
                      src={sakuraLogo}
                      alt=""
                      draggable={false}
                      className="h-full w-full select-none object-cover"
                    />
                  ) : app.id === 'camera' ? (
                    <Camera className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                  ) : app.id === 'gallery' ? (
                    <ImageIcon className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                  ) : app.id === 'wallpapers' ? (
                    <Wallpaper className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                  ) : (
                    <Sparkles className="h-[58%] w-[58%] text-[#ff8fb6]" strokeWidth={1.7} />
                  )}
                </span>
                <span
                  className={`block w-full truncate font-medium leading-tight ${
                    darkInk
                      ? 'text-neutral-900 [text-shadow:0_0_6px_rgba(255,255,255,0.92),0_1px_2px_rgba(255,255,255,0.9)]'
                      : 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.65)]'
                  }`}
                  style={{
                    fontFamily: "'Jost', sans-serif",
                    marginTop: unit(1.1),
                    fontSize: unit(2.45),
                  }}
                >
                  {app.label}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Top back button + Lock / Home toggle */}
        <div
          className="absolute inset-x-[4%] top-[5.8%] z-10 flex items-center justify-between"
          style={{ gap: unit(2) }}
        >
          <button
            type="button"
            aria-label="Back to collections"
            onClick={() => setSelected(null)}
            className={`flex items-center justify-center rounded-full backdrop-blur-md transition active:scale-90 ${
              darkInk
                ? 'border border-black/15 bg-white/60 text-neutral-900'
                : 'border border-white/25 bg-black/40 text-white'
            }`}
            style={{ width: unit(7.4), height: unit(7.4) }}
          >
            <ChevronLeft style={{ width: unit(4.4), height: unit(4.4) }} />
          </button>

          <div
            className={`flex items-center rounded-full p-[2px] backdrop-blur-md ${
              darkInk
                ? 'border border-black/15 bg-white/65'
                : 'border border-white/25 bg-black/40'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('lock')}
              className={`flex items-center rounded-full font-medium transition ${
                tab === 'lock'
                  ? darkInk
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white text-neutral-900'
                  : darkInk
                    ? 'text-neutral-800'
                    : 'text-white/85'
              }`}
              style={{
                padding: `${unit(0.95)} ${unit(2.6)}`,
                fontSize: unit(2.35),
                gap: unit(1),
              }}
            >
              <Lock style={{ width: unit(2.5), height: unit(2.5) }} />
              Lock
            </button>
            <button
              type="button"
              onClick={() => setTab('home')}
              className={`flex items-center rounded-full font-medium transition ${
                tab === 'home'
                  ? darkInk
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white text-neutral-900'
                  : darkInk
                    ? 'text-neutral-800'
                    : 'text-white/85'
              }`}
              style={{
                padding: `${unit(0.95)} ${unit(2.6)}`,
                fontSize: unit(2.35),
                gap: unit(1),
              }}
            >
              <Home style={{ width: unit(2.5), height: unit(2.5) }} />
              Home
            </button>
          </div>
          <span style={{ width: unit(7.4) }} aria-hidden="true" />
        </div>

        {/* Bottom action dock */}
        <div
          className="absolute inset-x-[4%] bottom-[7.2%] z-10 rounded-2xl border border-white/20 bg-black/55 backdrop-blur-xl"
          style={{ padding: `${unit(2.6)} ${unit(3)}` }}
        >
          <div className="flex items-center justify-between" style={{ gap: unit(2) }}>
            <div className="min-w-0 text-left">
              <div className="flex items-center" style={{ gap: unit(1.4) }}>
                <span
                  className="inline-block shrink-0 rounded-full"
                  style={{
                    width: unit(2),
                    height: unit(2),
                    backgroundColor: selected.accent,
                  }}
                />
                <p
                  className="truncate font-semibold text-white"
                  style={{ fontSize: unit(3.5) }}
                >
                  {selected.name}
                </p>
              </div>
              <p
                className="truncate text-white/65"
                style={{ fontSize: unit(2.25), marginTop: unit(0.4) }}
              >
                {selected.subtitle} · Lock & Home pair
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleApply(selected)}
              disabled={isSelectedActive}
              className={`flex shrink-0 items-center justify-center rounded-full font-medium transition active:scale-95 ${
                isSelectedActive
                  ? 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-200'
                  : 'bg-white text-neutral-950 shadow-lg hover:bg-white/90'
              }`}
              style={{
                padding: `${unit(1.8)} ${unit(3.6)}`,
                fontSize: unit(2.6),
                gap: unit(1.2),
              }}
            >
              {isSelectedActive && <Check style={{ width: unit(3), height: unit(3) }} />}
              {justApplied && isSelectedActive
                ? 'Applied'
                : isSelectedActive
                  ? 'Active'
                  : 'Set Pair'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 bg-[#0b0d14] text-left text-white">
      <div className="no-scrollbar h-full touch-pan-y overflow-y-auto overscroll-contain px-[4.5%] pb-[16%] pt-[12%]">
        <header style={{ marginBottom: unit(3.5) }}>
          <h2 className="font-semibold tracking-tight text-white" style={{ fontSize: unit(6) }}>
            Wallpapers
          </h2>
          <p className="text-white/55" style={{ fontSize: unit(2.6), marginTop: unit(0.4) }}>
            Pick a curated Lock &amp; Home pair
          </p>
        </header>

        {/* Active collection spotlight */}
        <button
          type="button"
          onClick={() => {
            setSelected(activeCollection);
            setTab('lock');
          }}
          className="group relative block w-full overflow-hidden rounded-2xl border border-white/15 bg-white/[0.06] text-left transition active:scale-[0.98]"
          style={{ padding: unit(2.4), marginBottom: unit(4.2) }}
        >
          <div className="flex items-center" style={{ gap: unit(2.6) }}>
            <div className="flex shrink-0" style={{ gap: unit(1.2) }}>
              <div
                className="relative overflow-hidden rounded-lg border border-white/15 bg-black"
                style={{ width: unit(12), aspectRatio: '9 / 17' }}
              >
                <img
                  src={activeCollection.lock.src}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                  style={{ objectPosition: activeCollection.lock.position }}
                />
                <span
                  className="absolute bottom-[4%] left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-1.5 py-[1px] font-medium text-white backdrop-blur-sm"
                  style={{ fontSize: unit(1.65) }}
                >
                  Lock
                </span>
              </div>
              <div
                className="relative overflow-hidden rounded-lg border border-white/15 bg-black"
                style={{ width: unit(12), aspectRatio: '9 / 17' }}
              >
                <img
                  src={activeCollection.home.src}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                  style={{ objectPosition: activeCollection.home.position }}
                />
                <span
                  className="absolute bottom-[4%] left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-1.5 py-[1px] font-medium text-white backdrop-blur-sm"
                  style={{ fontSize: unit(1.65) }}
                >
                  Home
                </span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <span
                className="inline-flex items-center rounded-full border border-emerald-400/35 bg-emerald-500/20 font-medium text-emerald-200"
                style={{ fontSize: unit(2), padding: `${unit(0.4)} ${unit(1.8)}`, gap: unit(0.8) }}
              >
                <Check style={{ width: unit(2.2), height: unit(2.2) }} />
                Current
              </span>
              <p
                className="font-semibold leading-tight text-white"
                style={{ fontSize: unit(3.75), marginTop: unit(1.1) }}
              >
                {activeCollection.name}
              </p>
              <p className="truncate text-white/55" style={{ fontSize: unit(2.3) }}>
                Tap to preview pair
              </p>
            </div>
          </div>
        </button>

        {/* All collections */}
        <h3
          className="font-medium uppercase tracking-[0.14em] text-white/45"
          style={{ fontSize: unit(2.15), marginBottom: unit(2.2) }}
        >
          Collections
        </h3>
        <div className="grid grid-cols-2" style={{ gap: unit(2.4) }}>
          {WALLPAPERS.map((collection) => {
            const isActive = collection.id === activeId;
            return (
              <button
                key={collection.id}
                type="button"
                onClick={() => {
                  setSelected(collection);
                  setTab('lock');
                }}
                className={`relative flex flex-col overflow-hidden rounded-2xl border text-left transition active:scale-[0.97] ${
                  isActive
                    ? 'border-white/50 bg-white/[0.11] shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
                    : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.08]'
                }`}
                style={{ padding: unit(1.4) }}
              >
                {/* Paired Lock + Home thumbnails */}
                <div className="relative grid grid-cols-2 overflow-hidden rounded-xl" style={{ gap: unit(0.6) }}>
                  <div className="relative overflow-hidden bg-black" style={{ aspectRatio: '9 / 17' }}>
                    <img
                      src={collection.lock.src}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={{ objectPosition: collection.lock.position }}
                    />
                    <span
                      className="absolute bottom-[5%] left-[6%] rounded bg-black/65 text-white/95"
                      style={{ fontSize: unit(1.5), padding: `1px ${unit(0.9)}` }}
                    >
                      L
                    </span>
                  </div>
                  <div className="relative overflow-hidden bg-black" style={{ aspectRatio: '9 / 17' }}>
                    <img
                      src={collection.home.src}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={{ objectPosition: collection.home.position }}
                    />
                    <span
                      className="absolute bottom-[5%] right-[6%] rounded bg-black/65 text-white/95"
                      style={{ fontSize: unit(1.5), padding: `1px ${unit(0.9)}` }}
                    >
                      H
                    </span>
                  </div>

                  {isActive && (
                    <span
                      className="absolute right-[6%] top-[6%] flex items-center justify-center rounded-full bg-white text-neutral-950 shadow-md"
                      style={{ width: unit(4.2), height: unit(4.2) }}
                      aria-label="Active wallpaper"
                    >
                      <Check strokeWidth={3} style={{ width: unit(2.5), height: unit(2.5) }} />
                    </span>
                  )}
                </div>

                <div style={{ padding: `${unit(1.5)} ${unit(0.6)} ${unit(0.5)}` }}>
                  <div className="flex items-start" style={{ gap: unit(1.1) }}>
                    <span
                      className="inline-block shrink-0 rounded-full"
                      style={{
                        width: unit(1.5),
                        height: unit(1.5),
                        marginTop: unit(0.9),
                        backgroundColor: collection.accent,
                      }}
                    />
                    <p
                      className="font-medium leading-tight text-white"
                      style={{ fontSize: unit(2.55) }}
                    >
                      {collection.name}
                    </p>
                  </div>
                  <p
                    className="truncate text-white/45"
                    style={{ fontSize: unit(1.95), marginTop: unit(0.35), paddingLeft: unit(2.6) }}
                  >
                    {collection.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
      {/* Soft top fade so scrolled cards tuck cleanly behind the camera cutout */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-[#0b0d14] via-[#0b0d14]/80 to-transparent"
        style={{ height: '7.5%' }}
      />
    </div>
  );
}
