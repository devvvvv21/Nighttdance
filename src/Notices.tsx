import { useEffect, useState } from 'react';
import { Globe, Smartphone } from 'lucide-react';
import sakura from './sakura.webp';

export type NoticeKind = 'pc' | 'android-not-phone' | 'browser' | null;

// Google app (GSA) and real Google Chrome pass. Chromium forks like Brave,
// Opera, Edge, Samsung Internet, Miui, Vivo, Oppo, UC, and in-app WebViews
// are blocked.
function isGoogleOrChrome(): boolean {
  const ua = navigator.userAgent;
  const brands: { brand: string }[] =
    (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];

  if (/GSA\//.test(ua)) return true;
  if (
    /SamsungBrowser|UCBrowser|UCWEB|OPR\/|Opera|Edg|EdgA|EdgiOS|Firefox|FxiOS|OPiOS|MiuiBrowser|HeyTapBrowser|OppoBrowser|VivoBrowser|Instagram|FBAN|FBAV|Line\/|Twitter|Snapchat|WhatsApp|Telegram|; wv\)/i.test(
      ua,
    )
  ) {
    return false;
  }
  // iOS Chrome uses CriOS/
  if (/iPhone|iPad|iPod/.test(ua)) return /CriOS\//.test(ua);
  if (brands.length > 0) return brands.some((b) => b.brand === 'Google Chrome');
  return /Chrome\//.test(ua) && !/Version\/\d/.test(ua);
}

function detectNotice(): NoticeKind {
  const ua = navigator.userAgent;
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPod/i.test(ua);
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isDesktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const vw = window.visualViewport?.width || window.innerWidth;
  const vh = window.visualViewport?.height || window.innerHeight;
  const shortestSide = Math.min(vw, vh);

  // Anything non-phone sized (tablets, foldables unfolded, laptops, desktops)
  const isLargeScreen = shortestSide >= 600 || vw >= 768;

  // Android device that is not a phone (Android tablet, big foldable, etc.)
  if (isAndroid && (isLargeScreen || !/Mobile/i.test(ua))) {
    return 'android-not-phone';
  }

  // PC, Mac, iPad, or any other big screen where phone layout cannot fit
  if (isIPad || (!isAndroid && !isIOS) || (isDesktopPointer && !isAndroid) || isLargeScreen) {
    return 'pc';
  }

  // Supported phone form factor, now verify Google or Chrome
  if (!isGoogleOrChrome()) {
    return 'browser';
  }

  return null;
}

export function useNoticeKind(): NoticeKind {
  const [kind, setKind] = useState<NoticeKind>(() => detectNotice());

  useEffect(() => {
    const update = () => setKind(detectNotice());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  return kind;
}

const COPY: Record<
  Exclude<NoticeKind, null>,
  { eyebrow: string; title: string; body: string; icon: 'phone' | 'browser' }
> = {
  pc: {
    eyebrow: 'ज़रा ठहर के…',
    title: 'Please open in Android',
    body: 'This little world is crafted for an Android phone screen. It cannot open properly on a PC or big screen.',
    icon: 'phone',
  },
  'android-not-phone': {
    eyebrow: 'ज़रा ठहर के…',
    title: 'Please open in Phone',
    body: 'This experience is made only for phone screens. Please open this link on your phone instead of a tablet or large screen.',
    icon: 'phone',
  },
  browser: {
    eyebrow: 'ज़रा ठहर के…',
    title: 'Please open in Google or Chrome',
    body: 'Other browsers can break the sky, sound, and phone view. Please open this link in the Google app or Chrome to enter.',
    icon: 'browser',
  },
};

// Lightweight CSS-only falling petals so the blocked screen shares the same soft aesthetic
const PETALS = [
  { left: '12%', size: 11, delay: '0s', duration: '11s', rotate: '25deg' },
  { left: '28%', size: 8, delay: '-4s', duration: '14s', rotate: '-18deg' },
  { left: '46%', size: 10, delay: '-7s', duration: '12.5s', rotate: '40deg' },
  { left: '66%', size: 9, delay: '-2s', duration: '13.5s', rotate: '-32deg' },
  { left: '84%', size: 12, delay: '-6s', duration: '10.5s', rotate: '15deg' },
  { left: '92%', size: 8, delay: '-9s', duration: '15s', rotate: '-25deg' },
];

export default function Notices({ kind }: { kind: Exclude<NoticeKind, null> }) {
  const copy = COPY[kind];
  const isAndroid = /Android/i.test(navigator.userAgent);
  const scheme = window.location.protocol === 'http:' ? 'http' : 'https';
  const chromeLink = `intent://${window.location.host}${window.location.pathname}${window.location.search}${window.location.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={copy.title}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden p-6 touch-none"
      style={{
        background:
          'linear-gradient(180deg, #dee0ed 0%, #ecebf0 20%, #f5e6e3 40%, #fbf5e9 60%, #fcf6ea 93%, #e7e0c4 100%)',
      }}
    >
      <style>{`
        @keyframes notice-petal {
          0% { transform: translate3d(0, -10vh, 0) rotate(0deg); opacity: 0; }
          12% { opacity: 0.72; }
          88% { opacity: 0.6; }
          100% { transform: translate3d(42px, 112vh, 0) rotate(260deg); opacity: 0; }
        }
      `}</style>

      {/* Soft sakura painting wash in the corner, matching the entry screen */}
      <img
        src={sakura}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-full w-auto max-w-none object-cover object-left-bottom opacity-45 [mask-image:linear-gradient(to_right,black_60%,transparent)]"
      />

      {/* Soft ambient petal drift */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {PETALS.map((p, i) => (
          <span
            key={i}
            className="absolute -top-6 rounded-tl-full rounded-br-full bg-[#f4a7bd]"
            style={{
              left: p.left,
              width: p.size,
              height: p.size * 1.4,
              animation: `notice-petal ${p.duration} linear ${p.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Frosted glass card matching PinGate aesthetics */}
      <div
        className="relative w-full max-w-sm rounded-[2.5rem] border border-white/80 px-7 py-9 text-center text-[#7a3350] shadow-[0_24px_70px_rgba(190,80,120,0.22)] backdrop-blur-md"
        style={{
          background: 'linear-gradient(155deg, rgba(255,255,255,0.68), rgba(255,183,208,0.24))',
        }}
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-white/90 bg-white/60 text-[#8a3f5c] shadow-[0_8px_24px_rgba(190,80,120,0.18)]">
          {copy.icon === 'phone' ? (
            <Smartphone size={26} strokeWidth={1.6} aria-hidden="true" />
          ) : (
            <Globe size={26} strokeWidth={1.6} aria-hidden="true" />
          )}
        </div>

        <p className="text-xs tracking-[0.18em] text-[#8a3f5c]/75">{copy.eyebrow}</p>
        <h1 className="mt-2 font-serif text-3xl font-normal leading-tight text-[#8a3f5c]">
          {copy.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#7a3350]/85">{copy.body}</p>

        {kind === 'browser' && isAndroid && (
          <a
            href={chromeLink}
            className="mt-6 inline-flex items-center justify-center rounded-full border border-white/80 bg-[#e8799f] px-6 py-2.5 text-sm font-medium text-white shadow-[0_8px_24px_rgba(232,121,159,0.4)] transition active:scale-95"
          >
            Open in Chrome
          </a>
        )}
      </div>
    </div>
  );
}
