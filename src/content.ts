// All on-screen text lives here — edit the strings freely.
export interface SkySection {
  id: string;
  start: number;
  end: number;
  hold?: boolean;
  y: number;
  align: 'left' | 'center' | 'right';
  tone: 'day' | 'warm' | 'night';
  eyebrow: string;
  title: string;
  body: string;
}

export const SECTIONS: SkySection[] = [
  {
    id: 'day',
    start: 0.0,
    end: 0.1,
    y: 0.5,
    align: 'center',
    tone: 'day',
    eyebrow: 'Chapter I · Daybreak',
    title: 'The Sky Remembers',
    body: 'Scroll slowly. Let the day drift past you, one soft breath at a time.',
  },
  {
    id: 'golden',
    start: 0.26,
    end: 0.4,
    y: 0.44,
    align: 'right',
    tone: 'warm',
    eyebrow: 'Chapter II · Golden Hour',
    title: 'The Moon Goes West',
    body: 'A pale companion slides across the blue, gathering amber light as the afternoon leans low.',
  },
  {
    id: 'twilight',
    start: 0.47,
    end: 0.59,
    y: 0.56,
    align: 'left',
    tone: 'warm',
    eyebrow: 'Chapter III · Twilight',
    title: 'Between Light and Dark',
    body: 'The horizon holds its last warm breath while the first faint stars dare to appear.',
  },
  {
    id: 'night',
    start: 0.67,
    end: 0.79,
    y: 0.45,
    align: 'right',
    tone: 'night',
    eyebrow: 'Chapter IV · Nightfall',
    title: 'A Softer Light Rises',
    body: 'The night unveils its own moon, silver and luminous, above a sky of deepened blue.',
  },
  {
    id: 'rain',
    start: 0.85,
    end: 2,
    hold: true,
    y: 0.5,
    align: 'center',
    tone: 'night',
    eyebrow: 'Chapter V · Rainfall',
    title: 'The Sky Lets Go',
    body: 'Gentle rain begins to fall, gathering the whole day into a quiet, shimmering hush.',
  },
];
