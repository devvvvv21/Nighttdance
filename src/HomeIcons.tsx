import type { CSSProperties } from 'react';
import { Camera, Image as ImageIcon, Sparkles, Wallpaper } from 'lucide-react';
import sakuraLogo from './sakura-logo.webp';
import type { WallpaperId } from './wallpapers';

export type HomeAppId = 'music' | 'camera' | 'gallery' | 'wallpapers' | 'enhance';

type IconTheme = {
  tileStyle: CSSProperties;
  glyphColor: string;
  secondaryColor: string;
  glyphFilter?: string;
  sakuraFilter?: string;
  sakuraBg: string;
  sakuraTint?: string;
  innerSheen?: string;
  badgeRing?: string;
};

const ICON_THEMES: Record<WallpaperId, IconTheme> = {
  // Spider-Man: Bright crisp white bg with crimson red & deep navy streaks
  // -> Glossy porcelain tiles with vibrant crimson/navy duotone icons & crisp red-tinted shadow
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
    sakuraBg: '#ffffff',
    sakuraFilter: 'saturate(1.15) contrast(1.06)',
    sakuraTint:
      'linear-gradient(145deg, rgba(225,29,72,0.14) 0%, rgba(15,23,42,0.10) 100%)',
    innerSheen:
      'linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 46%)',
    badgeRing: 'inset 0 0 0 1.5px rgba(225, 29, 72, 0.22)',
  },

  // Dev: Pitch black bg with electric cyan grunge BELIEVE & smoky blue aura
  // -> Cyber-obsidian dark glass with glowing cyan rim & ice-cyan neon glyphs
  dev: {
    tileStyle: {
      background: 'linear-gradient(160deg, rgba(6, 20, 32, 0.9) 0%, rgba(2, 8, 16, 0.94) 100%)',
      border: '1px solid rgba(34, 211, 238, 0.58)',
      boxShadow:
        '0 8px 20px -4px rgba(0, 0, 0, 0.72), 0 0 14px -2px rgba(34, 211, 238, 0.34), inset 0 1px 0 rgba(165, 243, 252, 0.35), inset 0 -8px 16px rgba(34, 211, 238, 0.1)',
    },
    glyphColor: '#67e8f9',
    secondaryColor: '#06b6d4',
    glyphFilter: 'drop-shadow(0 0 5px rgba(34, 211, 238, 0.72))',
    sakuraBg: '#04101a',
    sakuraFilter: 'hue-rotate(155deg) saturate(1.15) brightness(1.06)',
    sakuraTint:
      'linear-gradient(160deg, rgba(34,211,238,0.22) 0%, rgba(2,12,24,0.4) 100%)',
    innerSheen:
      'linear-gradient(180deg, rgba(165,243,252,0.18) 0%, rgba(34,211,238,0) 48%)',
    badgeRing: 'inset 0 0 0 1px rgba(34, 211, 238, 0.4)',
  },

  // Virat Kohli: Moody stadium bokeh, ivory Test jersey, deep navy cap & gold crest
  // -> Heritage royal navy satin gradient with champagne gold rim & crisp ivory glyphs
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
    sakuraBg: '#0e1d3c',
    sakuraFilter: 'sepia(0.18) saturate(0.95) brightness(1.04)',
    sakuraTint:
      'linear-gradient(160deg, rgba(229,193,88,0.18) 0%, rgba(13,26,54,0.34) 100%)',
    innerSheen:
      'linear-gradient(180deg, rgba(255,250,235,0.16) 0%, rgba(255,255,255,0) 45%)',
    badgeRing: 'inset 0 0 0 1px rgba(229, 193, 88, 0.35)',
  },

  // Rohit Sharma: Dramatic B&W noir portrait with vertical light strip & white lettering
  // -> Matte brushed graphite-obsidian with sharp platinum hairline & pure white glyphs
  rohit: {
    tileStyle: {
      background: 'linear-gradient(155deg, #27272a 0%, #141416 48%, #09090b 100%)',
      border: '1px solid rgba(255, 255, 255, 0.34)',
      boxShadow:
        '0 10px 20px -4px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -6px 12px rgba(0, 0, 0, 0.45)',
    },
    glyphColor: '#fafafa',
    secondaryColor: '#a1a1aa',
    glyphFilter: 'drop-shadow(0 1px 4px rgba(255, 255, 255, 0.25))',
    sakuraBg: '#0c0c0e',
    sakuraFilter: 'grayscale(1) contrast(1.16) brightness(1.08)',
    sakuraTint:
      'linear-gradient(160deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.38) 100%)',
    innerSheen:
      'linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0) 44%)',
    badgeRing: 'inset 0 0 0 1px rgba(255, 255, 255, 0.22)',
  },

  // Cristiano Ronaldo: Deep charcoal-black bg, crimson CR7 crown/jersey, stark white 7
  // -> Crimson velvet & obsidian gradient with metallic ruby rim & stark white glyphs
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
    sakuraBg: '#1c0608',
    sakuraFilter: 'saturate(1.25) contrast(1.08) hue-rotate(-10deg)',
    sakuraTint:
      'linear-gradient(155deg, rgba(220,38,38,0.28) 0%, rgba(15,4,6,0.4) 100%)',
    innerSheen:
      'linear-gradient(180deg, rgba(255,220,220,0.16) 0%, rgba(220,38,38,0) 46%)',
    badgeRing: 'inset 0 0 0 1px rgba(248, 113, 113, 0.32)',
  },

  // Neymar: Soft monochrome stadium bokeh, black jersey with crisp white NEYMAR JR 10
  // -> Smoked frosted translucent glass with crisp white specular rim & bright white glyphs
  neymar: {
    tileStyle: {
      background: 'linear-gradient(155deg, rgba(255, 255, 255, 0.26) 0%, rgba(24, 24, 28, 0.42) 100%)',
      border: '1px solid rgba(255, 255, 255, 0.42)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      boxShadow:
        '0 8px 20px -4px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.08)',
    },
    glyphColor: '#ffffff',
    secondaryColor: '#e4e4e7',
    glyphFilter: 'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.38))',
    sakuraBg: 'rgba(18, 18, 22, 0.45)',
    sakuraFilter: 'grayscale(0.75) brightness(1.12) contrast(1.06)',
    sakuraTint:
      'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(24,24,28,0.18) 100%)',
    innerSheen:
      'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 48%)',
    badgeRing: 'inset 0 0 0 1px rgba(255, 255, 255, 0.28)',
  },
};

// Small crisp corner accent dot/mark tailored to each theme so every set feels handcrafted
function ThemeAccent({ themeId, theme }: { themeId: WallpaperId; theme: IconTheme }) {
  if (themeId === 'spiderman') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-[14%] -top-[14%] h-[42%] w-[42%] rounded-full opacity-20"
        style={{ background: 'radial-gradient(circle, #e11d48 0%, transparent 70%)' }}
      />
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
        className="pointer-events-none absolute inset-y-[18%] left-[8%] w-[1px] rounded-full opacity-30"
        style={{ background: 'linear-gradient(180deg, transparent, #ffffff, transparent)' }}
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

  if (appId === 'music') {
    return (
      <span
        className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[26%]"
        style={{
          ...theme.tileStyle,
          background: theme.sakuraBg,
        }}
      >
        <img
          src={sakuraLogo}
          alt=""
          draggable={false}
          className="h-full w-full select-none object-cover"
          style={{ filter: theme.sakuraFilter }}
        />
        {theme.sakuraTint && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: theme.sakuraTint }}
          />
        )}
        {theme.innerSheen && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: theme.innerSheen }}
          />
        )}
        {theme.badgeRing && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[26%]"
            style={{ boxShadow: theme.badgeRing }}
          />
        )}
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
