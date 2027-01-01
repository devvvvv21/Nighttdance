// Turns any phrase into pen strokes laid out in a box, each with its own moment
// in time, so it can be written out the way a finger would write it.
import { SCRIPT_GLYPHS } from './scriptFont';

type Point = { x: number; y: number };
type Stroke = { points: Point[]; lengths: number[]; length: number; start: number; end: number; dot: boolean };
export type Box = { x: number; y: number; w: number; h: number };

export type Handwriting = {
  strokes: Stroke[];
  lineWidth: number;
  /** The lowest point of the last line: where a drop of water gathers. */
  dripFrom: Point;
};

const LINE_HEIGHT = 0.98; // in ems
const ASCENT = 0.72;
const DESCENT = 0.2;
const SPACE = 0.3;
const SLOPE = -0.035; // lines climb very slightly, as they do by hand

const glassScript: typeof SCRIPT_GLYPHS = {
  T: [520, '345,640 301,482 206,190 178,32 202,7|10,591 108,638 380,657 618,698'],
  i: [212, '0,77 105,271 143,310 80,114 92,18 210,80|196,503 207,528'],
  m: [670, '0,80 144,346 82,21 195,244 309,341 331,266 263,15 397,266 515,323 502,222 463,53 512,5 669,85'],
  e: [370, '0,80 211,195 243,293 200,327 107,272 51,129 89,16 213,5 365,92'],
  G: [650, '585,478 602,613 497,679 278,589 100,350 63,104 172,-2 375,86 550,317 321,261 560,327 472,-67 385,-178 305,-136 399,4 650,91'],
  o: [395, '0,80 102,270 244,348 287,292 197,340 75,235 58,89 116,6 251,53 316,231 271,316 272,180 394,142'],
  s: [340, '0,86 147,282 208,382 178,319 247,153 206,23 96,-5 44,60 155,18 338,85'],
  O: [635, '473,614 350,670 149,508 58,237 106,51 223,-7 409,76 553,309 568,555 487,638 365,575 301,415'],
  n: [476, '0,80 137,319 71,3 212,242 340,329 341,206 294,63 326,12 472,96'],
  '.': [178, '57,15 69,41 58,21'],
};
const glyphOf = (ch: string) => glassScript[ch] ?? SCRIPT_GLYPHS[ch] ?? SCRIPT_GLYPHS['-'];

const wordWidth = (word: string) => Array.from(word).reduce((sum, ch) => sum + glyphOf(ch)[0] / 1000, 0);

const lineWidthOf = (words: string[]) =>
  words.reduce((sum, word) => sum + wordWidth(word), 0) + SPACE * (words.length - 1);

/** Splits the words over the number of lines that lets them be written largest. */
function breakLines(words: string[], box: Box) {
  let best = { size: 0, lines: [words] };
  const tryLines = (lines: string[][]) => {
    const widest = Math.max(...lines.map(lineWidthOf));
    const tall = ASCENT + DESCENT + LINE_HEIGHT * (lines.length - 1);
    const size = Math.min(box.w / widest, box.h / tall);
    if (size > best.size) best = { size, lines };
  };
  const limits = new Set<number>();
  for (let from = 0; from < words.length; from++) {
    for (let to = from + 1; to <= words.length; to++) limits.add(lineWidthOf(words.slice(from, to)));
  }
  for (const limit of limits) {
    const lines: string[][] = [[]];
    for (const word of words) {
      const line = lines[lines.length - 1];
      if (line.length && lineWidthOf([...line, word]) > limit + 1e-6) lines.push([word]);
      else line.push(word);
    }
    tryLines(lines);
  }
  return best;
}

/** Rounds the corners of a traced letter into one flowing curve. */
function smooth(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const out: Point[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 1; k <= 5; k++) {
      const t = k / 5;
      const spline = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push({ x: spline(p0.x, p1.x, p2.x, p3.x), y: spline(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

export function createHandwriting(text: string, box: Box, durationMs: number): Handwriting {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const { size, lines } = breakLines(words, box);
  const height = (ASCENT + DESCENT + LINE_HEIGHT * (lines.length - 1)) * size;
  const top = box.y + (box.h - height) / 2;

  const strokes: Stroke[] = [];
  let letter = 0;
  let clock = 0;
  let pen: Point | null = null;
  let dripFrom = { x: box.x + box.w / 2, y: box.y + box.h / 2 };

  lines.forEach((line, row) => {
    const width = lineWidthOf(line) * size;
    const left = box.x + (box.w - width) / 2;
    const baseline = top + (ASCENT + LINE_HEIGHT * row) * size;
    let cursor = left;
    let lowest = -Infinity;

    line.forEach((word) => {
      for (const ch of word) {
        const [advance, path] = glyphOf(ch);
        letter += 1;
        // no two letters of a real hand are quite alike
        const wobble = Math.sin(letter * 12.9898) * 0.5;
        const scale = (size / 1000) * (1 + wobble * 0.05);
        const lift = Math.cos(letter * 7.233) * size * 0.012;

        for (const raw of path ? path.split('|') : []) {
          const points = smooth(
            raw.split(' ').map((pair) => {
              const [px, py] = pair.split(',').map(Number);
              const x = cursor + px * scale;
              return { x, y: baseline - py * scale + lift + (x - left - width / 2) * SLOPE };
            }),
          );
          const lengths = [0];
          for (let i = 1; i < points.length; i++) {
            lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
          }
          const length = lengths[lengths.length - 1];
          const dot = length < size * 0.16;

          // the finger lifts and travels, then draws; long strokes run faster
          const hop: number = pen ? Math.hypot(points[0].x - pen.x, points[0].y - pen.y) / size : 0;
          clock += pen && hop > 0.09 ? 0.075 + hop * 0.2 : 0;
          const start = clock;
          clock += Math.max(0.05, Math.pow(length / size, 0.72) * 0.42);
          strokes.push({ points, lengths, length, start, end: clock, dot });
          pen = points[points.length - 1];

          if (row === lines.length - 1 && !dot) {
            for (const p of points) {
              if (p.y > lowest) {
                lowest = p.y;
                dripFrom = p;
              }
            }
          }
        }
        cursor += (advance / 1000) * size;
      }
      cursor += SPACE * size;
    });
  });

  const pace = clock > 0 ? durationMs / clock : 0;
  for (const stroke of strokes) {
    stroke.start *= pace;
    stroke.end *= pace;
  }
  return { strokes, lineWidth: size * 0.075, dripFrom };
}

/** Adds to `path` everything the finger has written `ms` after it first touched the glass. */
export function traceHandwriting(path: Path2D, writing: Handwriting, ms: number) {
  for (const { points, lengths, length, start, end } of writing.strokes) {
    if (ms <= start) break;
    const u = Math.min(1, (ms - start) / (end - start));
    // a finger sets off and comes to rest gently
    const reach = length * (u * 0.45 + u * u * (3 - 2 * u) * 0.55);
    path.moveTo(points[0].x, points[0].y);
    path.lineTo(points[0].x + 0.01, points[0].y);
    for (let i = 1; i < points.length; i++) {
      if (lengths[i] <= reach) {
        path.lineTo(points[i].x, points[i].y);
        continue;
      }
      const part = (reach - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
      path.lineTo(
        points[i - 1].x + (points[i].x - points[i - 1].x) * part,
        points[i - 1].y + (points[i].y - points[i - 1].y) * part,
      );
      break;
    }
  }
}
