// All on-screen text lives here — edit the strings freely.
export interface SkySection {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  align: 'left' | 'center' | 'right';
  tone: 'day' | 'warm' | 'night';
}

export const SECTIONS: SkySection[] = [
  {
    id: 'day',
    eyebrow: 'Chapter I · Daybreak',
    title: 'The Sky Remembers',
    body: 'Scroll slowly. Let the day drift past you, one soft breath at a time.',
    align: 'center',
    tone: 'day',
  },
  {
    id: 'golden',
    eyebrow: 'Chapter II · Golden Hour',
    title: 'The Moon Goes West',
    body: 'A pale companion slides across the blue, gathering amber light as the afternoon leans low.',
    align: 'right',
    tone: 'warm',
  },
  {
    id: 'twilight',
    eyebrow: 'Chapter III · Twilight',
    title: 'Between Light and Dark',
    body: 'The horizon holds its last warm breath while the first faint stars dare to appear.',
    align: 'left',
    tone: 'warm',
  },
  {
    id: 'night',
    eyebrow: 'Chapter IV · Nightfall',
    title: 'A Softer Light Rises',
    body: 'The night unveils its own moon, silver and luminous, above a sky of deepened blue.',
    align: 'right',
    tone: 'night',
  },
  {
    id: 'rain',
    eyebrow: 'Chapter V · Rainfall',
    title: 'The Sky Lets Go',
    body: 'Gentle rain begins to fall, gathering the whole day into a quiet, shimmering hush.',
    align: 'center',
    tone: 'night',
  },
];
