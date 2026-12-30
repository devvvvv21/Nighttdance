// One look for every button in the cafe: smoked espresso glass with a fine gold
// edge, and champagne gold for the main choice.
const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[0.06em] [font-family:'Jost',sans-serif] transition duration-300 active:scale-95";

export const CAFE_GLASS = `${BASE} border border-[#e6c58f]/45 bg-gradient-to-b from-[#3a281b]/80 to-[#1c120b]/80 text-[#f7e9d0] shadow-[0_10px_26px_rgba(14,8,4,0.42),inset_0_1px_0_rgba(255,236,200,0.18)] backdrop-blur-md hover:border-[#f0d3a0]/75`;

export const CAFE_GOLD = `${BASE} border border-[#fbeac4]/70 bg-gradient-to-b from-[#f3dcae] to-[#cfa565] text-[#3a2414] shadow-[0_10px_24px_rgba(60,36,14,0.38),inset_0_1px_0_rgba(255,250,235,0.75)] hover:brightness-105`;

/** A quiet choice inside a panel. */
export const CAFE_QUIET = `${BASE} border border-transparent text-[#f1dfc0]/85 hover:bg-white/10`;

/** The panel that holds a pair of choices. */
export const CAFE_TRAY =
  'rounded-full border border-[#e6c58f]/40 bg-gradient-to-b from-[#34241a]/85 to-[#180f09]/85 p-1.5 shadow-[0_14px_34px_rgba(12,6,3,0.5),inset_0_1px_0_rgba(255,236,200,0.14)] backdrop-blur-md';
