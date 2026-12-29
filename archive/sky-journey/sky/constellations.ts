export interface Constellation {
  pts: Array<[number, number]>; // normalized viewport coords
  edges: Array<[number, number]>; // index pairs into pts
}

export const CONSTELLATIONS: Constellation[] = [
  {
    // "The Lantern" — a dipper-like shape, lower mid sky
    pts: [
      [0.36, 0.58],
      [0.42, 0.62],
      [0.48, 0.59],
      [0.52, 0.65],
      [0.47, 0.71],
      [0.4, 0.7],
      [0.37, 0.64],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 0],
    ],
  },
  {
    // "The Crown" — a W shape, top right
    pts: [
      [0.6, 0.16],
      [0.65, 0.22],
      [0.7, 0.17],
      [0.75, 0.23],
      [0.8, 0.18],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    // "The Arrow" — right side
    pts: [
      [0.84, 0.34],
      [0.89, 0.4],
      [0.93, 0.36],
      [0.88, 0.47],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
    ],
  },
];
