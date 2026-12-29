import type { CSSProperties } from 'react';
import { Camera, Image as ImageIcon, Sparkles, Wallpaper } from 'lucide-react';
import sakuraLogo from './sakura-logo.webp';
import { getAssetUrl } from './preloadRegistry';
import type { WallpaperId } from './wallpapers';

export type HomeAppId = 'music' | 'camera' | 'gallery' | 'wallpapers' | 'enhance';

type IconTheme = {
  tileStyle: CSSProperties;
  glyphColor: string;
  secondaryColor: string;
  glyphFilter?: string;
  innerSheen?: string;
};

// Small Spider-Man suit-blue corner web overlay drawn crisply in the top-left corner
function SpiderWebCorner() {
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-10 h-[48%] w-[48%]"
      style={{ filter: 'drop-shadow(0 0 1.5px rgba(29, 78, 216, 0.35))' }}
    >
      {/* Radial spokes from the top-left corner */}
      <path
        d="M0 0 L42 6 M0 0 L34 22 M0 0 L22 34 M0 0 L6 42"
        stroke="#2563eb"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.92"
      />
      {/* Inner curved web ring */}
      <path
        d="M14 2 Q11.5 5 11 7.2 Q8 8.8 7.2 11 Q4.5 11.5 2 14"
        stroke="#1d4ed8"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Middle curved web ring */}
      <path
        d="M27 3.8 Q22.5 9.2 21 13.5 Q16.5 16.5 13.5 21 Q9.2 22.5 3.8 27"
        stroke="#2563eb"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.88"
      />
      {/* Outer curved web ring */}
      <path
        d="M39.5 5.6 Q33.2 13.4 31 20 Q24.8 24.8 20 31 Q13.4 33.2 5.6 39.5"
        stroke="#1d4ed8"
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.82"
      />
    </svg>
  );
}

const ICON_THEMES: Record<WallpaperId, IconTheme> = {
  // Spider-Man: Crisp white porcelain tiles with crimson glyphs + blue web in top-left of every app
  spiderman: {
    tileStyle: {
      background: 'linear-gradient(150deg, #ffffff 0%, #f1f5f9 100%)',
      border: '1px solid rgba(15, 23, 42, 0.14)',
      boxShadow:
        '0 8px 18px -4px rgba(15, 23, 42, 0.22), 0 3px 8px -2px rgba(225, 29, 72, 0.2), inset 0 1px 0 rgba(255,255,255,0.95)',
    },
    glyphColor: '#e11d48',
    secondaryColor: '#0f172a',
    glyphFilter: 'drop-shadow(0 1px 1px rgba(225, 29, 72, 0.18))',
    innerSheen:
      'linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 46%)',
  },

  // Dev: Deeper solid black obsidian tiles (less glassy) with crisp glowing cyan rim & neon cyan glyphs
  dev: {
    tileStyle: {
      background: 'linear-gradient(160deg, #060a0f 0%, #010203 100%)',
      border: '1px solid rgba(34, 211, 238, 0.56)',
      boxShadow:
        '0 10px 22px -4px rgba(0, 0, 0, 0.88), 0 0 12px -3px rgba(34, 211, 238, 0.3), inset 0 1px 0 rgba(165, 243, 252, 0.16)',
    },
    glyphColor: '#67e8f9',
    secondaryColor: '#06b6d4',
    glyphFilter: 'drop-shadow(0 0 5px rgba(34, 211, 238, 0.72))',
    innerSheen:
      'linear-gradient(180deg, rgba(165,243,252,0.05) 0%, rgba(34,211,238,0) 36%)',
  },

  // Virat Kohli: Heritage royal navy satin gradient with champagne gold rim & crisp ivory glyphs
  virat: {
    tileStyle: {
      background: 'linear-gradient(155deg, #172e5a 0%, #0d1a36 62%, #091227 100%)',
      border: '1px solid rgba(229, 193, 88, 0.52)',
      boxShadow:
        '0 8px 18px -4px rgba(4, 10, 24, 0.68), 0 0 10px -3px rgba(229, 193, 88, 0.22), inset 0 1px 0 rgba(255, 245, 214, 0.28)',
    },
    glyphColor: '#f8f4e8',
    secondaryColor: '#e5c158',
    glyphFilter: 'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.45))',
    innerSheen:
      'linear-gradient(180deg, rgba(255,250,235,0.16) 0%, rgba(255,255,255,0) 45%)',
  },

  // Rohit Sharma: Dark matte obsidian background kept as-is, paired with vivid blue icon glyphs
  rohit: {
    tileStyle: {
      background: 'linear-gradient(155deg, #27272a 0%, #141416 48%, #09090b 100%)',
      border: '1px solid rgba(255, 255, 255, 0.34)',
      boxShadow:
        '0 10px 20px -4px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -6px 12px rgba(0, 0, 0, 0.45)',
    },
    glyphColor: '#4d9cff',
    secondaryColor: '#3b82f6',
    glyphFilter: 'drop-shadow(0 0 5px rgba(59, 130, 246, 0.52))',
    innerSheen:
      'linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 44%)',
  },

  // Cristiano Ronaldo: Crimson velvet & obsidian gradient with metallic ruby rim & stark white glyphs
  ronaldo: {
    tileStyle: {
      background: 'linear-gradient(155deg, #7f1d1d 0%, #3b0a0e 50%, #160507 100%)',
      border: '1px solid rgba(248, 113, 113, 0.5)',
      boxShadow:
        '0 8px 20px -4px rgba(0, 0, 0, 0.74), 0 0 14px -3px rgba(220, 38, 38, 0.36), inset 0 1px 0 rgba(254, 202, 202, 0.28)',
    },
    glyphColor: '#fff5f5',
    secondaryColor: '#f87171',
    glyphFilter: 'drop-shadow(0 1px 5px rgba(220, 38, 38, 0.55))',
    innerSheen:
      'linear-gradient(180deg, rgba(255,220,220,0.16) 0%, rgba(220,38,38,0) 46%)',
  },

  // Neymar: Vibrant Brazil yellow background with iconic royal blue glyphs
  neymar: {
    tileStyle: {
      background: 'linear-gradient(155deg, #fde047 0%, #facc15 55%, #eab308 100%)',
      border: '1px solid rgba(29, 78, 216, 0.28)',
      boxShadow:
        '0 8px 20px -4px rgba(0, 0, 0, 0.48), 0 2px 10px -2px rgba(250, 204, 21, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
    },
    glyphColor: '#1d4ed8',
    secondaryColor: '#1e3a8a',
    glyphFilter: 'drop-shadow(0 1px 2px rgba(29, 78, 216, 0.22))',
    innerSheen:
      'linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0) 46%)',
  },
};

// Small crisp corner accent dot/mark tailored to each theme so every set feels handcrafted
function ThemeAccent({ themeId, theme }: { themeId: WallpaperId; theme: IconTheme }) {
  if (themeId === 'spiderman') {
    return (
      <>
        <SpiderWebCorner />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-[14%] -top-[14%] h-[42%] w-[42%] rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, #e11d48 0%, transparent 70%)' }}
        />
      </>
    );
  }
  if (themeId === 'dev') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[22%] bottom-[6%] h-[1.5px] rounded-full opacity-80"
        style={{
          background: 'linear-gradient(90deg, transparent, #22d3ee, transparent)',
          boxShadow: '0 0 6px #22d3ee',
        }}
      />
    );
  }
  if (themeId === 'virat') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-[11%] top-[11%] h-[9%] w-[9%] rounded-full opacity-90"
        style={{ backgroundColor: theme.secondaryColor, boxShadow: '0 0 4px rgba(229,193,88,0.6)' }}
      />
    );
  }
  if (themeId === 'ronaldo') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[26%] top-[6%] h-[1.5px] rounded-full opacity-70"
        style={{ background: 'linear-gradient(90deg, transparent, #fca5a5, transparent)' }}
      />
    );
  }
  if (themeId === 'rohit') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-[18%] left-[8%] w-[1px] rounded-full opacity-35"
        style={{ background: 'linear-gradient(180deg, transparent, #60a5fa, transparent)' }}
      />
    );
  }
  return null;
}

export function ThemedAppIcon({
  appId,
  themeId,
}: {
  appId: HomeAppId;
  themeId: WallpaperId;
}) {
  const theme = ICON_THEMES[themeId] ?? ICON_THEMES.spiderman;

  // Sakura keeps its exact original pink look in every theme;
  // only Spider-Man adds the small blue web over the top-left corner.
  if (appId === 'music') {
    return (
      <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[26%] bg-black shadow-lg">
        <img
          src={getAssetUrl(sakuraLogo)}
          alt=""
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
        {themeId === 'spiderman' && <SpiderWebCorner />}
      </span>
    );
  }

  const iconStyle: CSSProperties = {
    color: theme.glyphColor,
    filter: theme.glyphFilter,
  };

  return (
    <span
      className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[26%]"
      style={theme.tileStyle}
    >
      {theme.innerSheen && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: theme.innerSheen }}
        />
      )}
      <ThemeAccent themeId={themeId} theme={theme} />
      {appId === 'camera' ? (
        <Camera className="relative h-[54%] w-[54%]" strokeWidth={1.85} style={iconStyle} />
      ) : appId === 'gallery' ? (
        <ImageIcon className="relative h-[54%] w-[54%]" strokeWidth={1.85} style={iconStyle} />
      ) : appId === 'wallpapers' ? (
        <Wallpaper className="relative h-[54%] w-[54%]" strokeWidth={1.85} style={iconStyle} />
      ) : (
        <Sparkles className="relative h-[54%] w-[54%]" strokeWidth={1.85} style={iconStyle} />
      )}
    </span>
  );
}
