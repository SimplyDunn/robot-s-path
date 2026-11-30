/**
 * On-device board recognition. No network, no AI service.
 *
 * Idea: the physical game only has a handful of printed board sides, and each
 * one can only sit in a quadrant one way (its centre corner must touch the
 * middle). So instead of reading every wall from scratch, we measure a few
 * simple things on the straightened photo (coloured ink per square, dark or
 * light lines along each square edge) and ask which known sides explain them
 * best. Robots are then whatever colour is left over that the printed board
 * doesn't explain. Every answer comes with a "sure" flag so the app can ask the
 * player to check the parts it isn't confident about.
 */
import type { Position, RobotColor, Target, TileSide } from '../types';
import { ROBOT_COLORS } from '../types';
import { SLOTS, orientTile } from '../boardAssembly';
import type { RGBAImage } from './image';

type Colour = Exclude<RobotColor, 'black'>;
const COLOURS = ROBOT_COLORS as Colour[];
const HUE: Record<Colour, number> = { red: 0, yellow: 55, green: 135, blue: 220 };
const HUE_TOLERANCE = 38;

export interface CellFeatures {
  /** Share of the square's middle that is clearly this colour (0..1). */
  colour: Record<Colour, number>;
  /** Share of the square's middle that is very dark and colourless (the black robot, or shadow). */
  dark: number;
}

export interface BoardFeatures {
  cells: CellFeatures[][]; // [y][x]
  /** Edge "wallness" 0..1. v[y][x]: edge between (x,y) and (x+1,y). h[y][x]: between (x,y) and (x,y+1). */
  v: number[][];
  h: number[][];
}

export interface SlotReading {
  tile: TileSide;
  /** How well the chosen side explains this quadrant (about 2 is perfect, 0 is no match). */
  fit: number;
  /** Lead over the next best side for this quadrant. */
  margin: number;
  sure: boolean;
}

export interface RobotReading {
  color: Colour;
  position: Position | null;
  sure: boolean;
  /** Other likely squares, best first, to offer when unsure. */
  alternatives: Position[];
}

export interface TargetReading {
  /** 'any' for the wild (vortex) chip. */
  color: Colour | 'any';
  symbol: Target['symbol'];
  /** Where that symbol is printed on the board. */
  position: Position;
  sure: boolean;
}

export interface BoardReading {
  slots: SlotReading[];
  robots: RobotReading[];
  /** The optional black (silver) robot, when one is clearly on the board. */
  black: { position: Position; sure: boolean } | null;
  /** The target chip lying in the centre of the board, when there is one. */
  target: TargetReading | null;
  /** True when everything was read confidently and no confirmation is needed. */
  allSure: boolean;
}

const isCentre = (x: number, y: number) => (x === 7 || x === 8) && (y === 7 || y === 8);

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** White-balanced brightness and colour lookups for a straightened board image. */
function sampler(img: RGBAImage) {
  const d = img.data;
  // Grey-world white balance using the board itself (it is mostly plain squares).
  const chans: number[][] = [[], [], []];
  for (let i = 0; i < d.length; i += 4 * 7) for (let k = 0; k < 3; k++) chans[k].push(d[i + k]);
  const meds = chans.map(median);
  const ref = (meds[0] + meds[1] + meds[2]) / 3 || 1;
  const gain = meds.map(m => Math.min(3, Math.max(0.33, ref / (m || 1))));

  const W = img.width;
  const lumAt = (px: number, py: number) => {
    const o = (py * W + px) * 4;
    return 0.299 * d[o] * gain[0] + 0.587 * d[o + 1] * gain[1] + 0.114 * d[o + 2] * gain[2];
  };
  const colourAt = (px: number, py: number): Colour | null => {
    const o = (py * W + px) * 4;
    const r = d[o] * gain[0], g = d[o + 1] * gain[1], b = d[o + 2] * gain[2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
    if (max < 50 || c < 45 || c / max < 0.38) return null;
    let hue: number;
    if (max === r) hue = 60 * (((g - b) / c) % 6);
    else if (max === g) hue = 60 * ((b - r) / c + 2);
    else hue = 60 * ((r - g) / c + 4);
    if (hue < 0) hue += 360;
    let best: Colour | null = null, bestD = HUE_TOLERANCE;
    for (const col of COLOURS) {
      const dist = Math.min(Math.abs(hue - HUE[col]), 360 - Math.abs(hue - HUE[col]));
      if (dist < bestD) { bestD = dist; best = col; }
    }
    return best;
  };
  return { lumAt, colourAt };
}

/** Measure colour per square and line contrast per edge on a rectified (straightened) board image. */
export function extractFeatures(img: RGBAImage): BoardFeatures {
  const P = img.width / 16;
  const W = img.width;
  const { lumAt, colourAt } = sampler(img);

  const lo = Math.round(P * 0.18), hi = Math.round(P * 0.82);
  const interiorLum: number[] = [];
  const cells: CellFeatures[][] = [];
  const greys: number[][] = []; // brightness of the colourless pixels in each square
  for (let y = 0; y < 16; y++) {
    const row: CellFeatures[] = [];
    for (let x = 0; x < 16; x++) {
      const counts: Record<Colour, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
      const grey: number[] = [];
      let n = 0;
      for (let j = lo; j < hi; j++) for (let i = lo; i < hi; i++) {
        const px = Math.floor(x * P) + i, py = Math.floor(y * P) + j;
        const c = colourAt(px, py);
        if (c) counts[c]++;
        else {
          const l = lumAt(px, py);
          grey.push(l);
          if ((i + j) % 3 === 0) interiorLum.push(l);
        }
        n++;
      }
      const colour = { red: 0, blue: 0, green: 0, yellow: 0 } as Record<Colour, number>;
      for (const col of COLOURS) colour[col] = counts[col] / n;
      row.push({ colour, dark: n });
      greys.push(grey);
    }
    cells.push(row);
  }
  const bg = median(interiorLum);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = cells[y][x].dark;
    cells[y][x].dark = greys[y * 16 + x].filter(l => l < 0.3 * bg).length / n;
  }

  // Contrast of a thin strip centred on each edge, against the plain-square brightness.
  const half = Math.max(1, Math.round(P * 0.12));
  const along0 = Math.round(P * 0.2), along1 = Math.round(P * 0.8);
  const strip = (vertical: boolean, x: number, y: number) => {
    let sum = 0, n = 0;
    for (let a = along0; a < along1; a++) for (let t = -half; t < half; t++) {
      const px = vertical ? Math.round((x + 1) * P) + t : Math.floor(x * P) + a;
      const py = vertical ? Math.floor(y * P) + a : Math.round((y + 1) * P) + t;
      if (px < 0 || py < 0 || px >= W || py >= img.height) continue;
      sum += lumAt(px, py); n++;
    }
    return Math.abs(bg - sum / Math.max(1, n));
  };
  const rawV = Array.from({ length: 16 }, (_, y) => Array.from({ length: 15 }, (_, x) => strip(true, x, y)));
  const rawH = Array.from({ length: 15 }, (_, y) => Array.from({ length: 16 }, (_, x) => strip(false, x, y)));
  const all = [...rawV.flat(), ...rawH.flat()];
  const med = median(all);
  const mad = median(all.map(a => Math.abs(a - med)));
  const scale = Math.max(1.4826 * mad, 4);
  // A real wall stands far above the ordinary grid lines.
  const norm = (c: number) => Math.min(1, Math.max(0, (c - med) / scale / 6));
  return { cells, v: rawV.map(r => r.map(norm)), h: rawH.map(r => r.map(norm)) };
}

type EdgeKey = string;
const edgeOf = (x: number, y: number, side: 'n' | 'e' | 's' | 'w'): EdgeKey | null => {
  if (side === 'e') return x < 15 ? `v${x},${y}` : null;
  if (side === 'w') return x > 0 ? `v${x - 1},${y}` : null;
  if (side === 's') return y < 15 ? `h${x},${y}` : null;
  return y > 0 ? `h${x},${y - 1}` : null;
};
const edgeValue = (f: BoardFeatures, k: EdgeKey) => {
  const [x, y] = k.slice(1).split(',').map(Number);
  return k[0] === 'v' ? f.v[y][x] : f.h[y][x];
};

/** Edges fully inside a quadrant and not touching the centre block: the ones that tell sides apart. */
function quadrantEdges(slot: number): EdgeKey[] {
  const { ox, oy } = SLOTS[slot];
  const out: EdgeKey[] = [];
  for (let y = oy; y < oy + 8; y++) for (let x = ox; x < ox + 8; x++) {
    if (isCentre(x, y)) continue;
    if (x + 1 < ox + 8 && !isCentre(x + 1, y)) out.push(`v${x},${y}`);
    if (y + 1 < oy + 8 && !isCentre(x, y + 1)) out.push(`h${x},${y}`);
  }
  return out;
}

const COVER = 0.12; // colour share that counts as "clearly printed here"
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Score one tile side placed in one quadrant against the measured features. */
export function scoreSide(f: BoardFeatures, tile: TileSide, slot: number): number {
  const { corner, ox, oy } = SLOTS[slot];
  const t = orientTile(tile, corner);

  let targetFit = 0;
  for (const g of t.targets) {
    const c = f.cells[g.y + oy][g.x + ox].colour;
    if (g.type === 'vortex') {
      const kinds = COLOURS.filter(col => c[col] > 0.015).length;
      targetFit += clamp01(kinds / 3);
    } else {
      const col = g.color as Colour;
      const other = Math.max(...COLOURS.filter(o => o !== col).map(o => c[o]));
      targetFit += clamp01(c[col] / COVER) - 0.5 * clamp01(other / COVER);
    }
  }
  // A printed diagonal is a thin stroke, so it covers far less of its square than a symbol.
  for (const b of t.barriers) {
    const c = f.cells[b.y + oy][b.x + ox].colour;
    const col = b.color as Colour;
    const other = Math.max(...COLOURS.filter(o => o !== col).map(o => c[o]));
    targetFit += clamp01(c[col] / (COVER / 2)) - 0.5 * clamp01(other / COVER);
  }
  targetFit /= Math.max(1, t.targets.length + t.barriers.length);

  const predicted = new Set<EdgeKey>();
  for (const w of t.walls) {
    const k = edgeOf(w.x + ox, w.y + oy, w.side);
    if (k) predicted.add(k);
  }
  let onSum = 0, onN = 0, offSum = 0, offN = 0;
  for (const k of quadrantEdges(slot)) {
    const v = edgeValue(f, k);
    if (predicted.has(k)) { onSum += v; onN++; } else { offSum += v; offN++; }
  }
  const wallFit = (onN ? onSum / onN : 0) - (offN ? offSum / offN : 0);
  return targetFit + wallFit;
}

const FIT_SURE = 0.8;
const MARGIN_SURE = 0.3;

/** Pick the best known side for each quadrant (each physical piece used once). */
export function readQuadrants(f: BoardFeatures, tiles: TileSide[]): SlotReading[] | null {
  const scores = tiles.map(t => [0, 1, 2, 3].map(s => scoreSide(f, t, s)));
  let best: { total: number; pick: number[] } | null = null;
  const pick: number[] = [];
  const used = new Set<string>();
  const go = (slot: number, total: number) => {
    if (slot === 4) { if (!best || total > best.total) best = { total, pick: [...pick] }; return; }
    tiles.forEach((t, i) => {
      const piece = t.pieceId ?? t.id;
      if (used.has(piece)) return;
      used.add(piece); pick.push(i);
      go(slot + 1, total + scores[i][slot]);
      pick.pop(); used.delete(piece);
    });
  };
  go(0, 0);
  if (!best) return null;
  return (best as { pick: number[] }).pick.map((ti, slot) => {
    const fit = scores[ti][slot];
    const runnerUp = Math.max(-Infinity, ...scores.filter((_, i) => i !== ti).map(s => s[slot]));
    const margin = Number.isFinite(runnerUp) ? fit - runnerUp : fit;
    return { tile: tiles[ti], fit, margin, sure: fit >= FIT_SURE && margin >= MARGIN_SURE };
  });
}

/**
 * Find each robot: the square with the most of its colour beyond what the
 * printed board already explains. Tall robots photographed at an angle spill
 * into the square behind them (towards the top of the photo), so when two
 * stacked squares both light up we take the lower one, and flag it if close.
 */
export function readRobots(f: BoardFeatures, quadrants: TileSide[]): RobotReading[] {
  const printed = new Map<string, { color: string; vortex: boolean }>();
  const diagonals = new Set<string>();
  quadrants.forEach((tile, slot) => {
    const { corner, ox, oy } = SLOTS[slot];
    const t = orientTile(tile, corner);
    for (const g of t.targets) printed.set(`${g.x + ox},${g.y + oy}`, { color: g.color, vortex: g.type === 'vortex' });
    // Robots never stop on a diagonal, so its colour is never a robot.
    for (const b of t.barriers) diagonals.add(`${b.x + ox},${b.y + oy}`);
  });

  // How much colour a printed symbol (with no robot on it) normally shows in this photo.
  const level: Record<Colour, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (const col of COLOURS) {
    const seen = [...printed].filter(([, p]) => p.color === col).map(([k]) => {
      const [x, y] = k.split(',').map(Number);
      return f.cells[y][x].colour[col];
    });
    level[col] = median(seen);
  }
  const vortexLevel = 0.06;

  const evidence = (col: Colour, x: number, y: number) => {
    if (isCentre(x, y) || diagonals.has(`${x},${y}`)) return 0;
    const p = printed.get(`${x},${y}`);
    let e = f.cells[y][x].colour[col];
    if (p?.vortex) e -= vortexLevel;
    else if (p?.color === col) e -= level[col];
    return e;
  };

  const readings: RobotReading[] = COLOURS.map(col => {
    const ranked: { x: number; y: number; e: number }[] = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) ranked.push({ x, y, e: evidence(col, x, y) });
    ranked.sort((a, b) => b.e - a.e);
    const threshold = Math.max(0.1, 0.6 * level[col]);
    const top = ranked[0];
    if (!top || top.e < threshold) {
      return { color: col, position: null, sure: false, alternatives: ranked.slice(0, 3).filter(r => r.e > 0.04).map(({ x, y }) => ({ x, y })) };
    }
    let pick = top;
    let leanDoubt = false;
    const below = top.y < 15 ? ranked.find(r => r.x === top.x && r.y === top.y + 1)! : null;
    if (below && below.e >= 0.6 * top.e) { pick = below; leanDoubt = below.e < 0.8 * top.e; }
    const near = (r: { x: number; y: number }) => r.x === pick.x && Math.abs(r.y - pick.y) <= 1;
    const rival = ranked.find(r => !near(r));
    const rivalClose = !!rival && rival.e >= 0.6 * pick.e;
    const alternatives = ranked.filter(r => r !== pick && r.e > 0.04 && !(r.x === pick.x && r.y === pick.y - 1 && !leanDoubt))
      .slice(0, 3).map(({ x, y }) => ({ x, y }));
    return {
      color: col,
      position: { x: pick.x, y: pick.y },
      sure: pick.e >= 1.5 * threshold && !rivalClose && !leanDoubt,
      alternatives,
    };
  });

  // Two robots can't share a square.
  for (const a of readings) for (const b of readings) {
    if (a !== b && a.position && b.position && a.position.x === b.position.x && a.position.y === b.position.y) {
      a.sure = false; b.sure = false;
    }
  }
  return readings;
}

const BLACK_SEEN = 0.4;
const BLACK_SURE = 0.6;

/**
 * Find the optional black robot: a square whose middle is mostly very dark and
 * colourless. Printed squares, the vortex, diagonals and squares already
 * holding a coloured robot are ruled out, and like the others it leans into
 * the square above, so the lower of two stacked dark squares wins.
 */
export function readBlackRobot(f: BoardFeatures, quadrants: TileSide[], taken: Position[]): BoardReading['black'] {
  const skip = new Set<string>(taken.map(p => `${p.x},${p.y}`));
  quadrants.forEach((tile, slot) => {
    const { corner, ox, oy } = SLOTS[slot];
    const t = orientTile(tile, corner);
    for (const g of [...t.targets, ...t.barriers]) skip.add(`${g.x + ox},${g.y + oy}`);
  });
  const dark = (x: number, y: number) => (y > 15 || isCentre(x, y) || skip.has(`${x},${y}`) ? 0 : f.cells[y][x].dark);
  const ranked: { x: number; y: number; d: number }[] = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) ranked.push({ x, y, d: dark(x, y) });
  ranked.sort((a, b) => b.d - a.d);
  let pick = ranked[0];
  if (pick.d < BLACK_SEEN) return null;
  const below = dark(pick.x, pick.y + 1);
  if (below >= 0.6 * pick.d) pick = { x: pick.x, y: pick.y + 1, d: below };
  const rival = ranked.find(r => !(r.x === pick.x && Math.abs(r.y - pick.y) <= 1));
  return { position: { x: pick.x, y: pick.y }, sure: pick.d >= BLACK_SURE && (!rival || rival.d < 0.5 * pick.d) };
}

const RINGS = 6;
const RING_REACH = 0.42; // in squares: a printed symbol fits inside this radius

/**
 * A turn-proof description of one symbol: how much of each ring around the
 * middle of its coloured ink is that colour. The chip can lie at any angle, so
 * shapes are compared by rings, never by outline.
 */
function ringProfile(img: RGBAImage, colourAt: (x: number, y: number) => Colour | null, cx: number, cy: number, reach: number, col: Colour) {
  const P = img.width / 16;
  const x0 = Math.max(0, Math.floor((cx - reach) * P)), x1 = Math.min(img.width, Math.ceil((cx + reach) * P));
  const y0 = Math.max(0, Math.floor((cy - reach) * P)), y1 = Math.min(img.height, Math.ceil((cy + reach) * P));
  let sx = 0, sy = 0, n = 0;
  const hits: number[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (Math.hypot(x + 0.5 - cx * P, y + 0.5 - cy * P) > reach * P) continue;
    if (colourAt(x, y) === col) { sx += x + 0.5; sy += y + 0.5; n++; hits.push(x, y); }
  }
  if (!n) return null;
  const mx = sx / n, my = sy / n;
  const ink = new Array(RINGS).fill(0);
  for (let i = 0; i < hits.length; i += 2) {
    const r = Math.hypot(hits[i] + 0.5 - mx, hits[i + 1] + 0.5 - my) / (RING_REACH * P);
    if (r < 1) ink[Math.floor(r * RINGS)]++;
  }
  // Ring k covers an area that grows with k; turn counts into the share of each ring.
  const unit = Math.PI * (RING_REACH * P / RINGS) ** 2;
  return { amount: n / (P * P), rings: ink.map((v, k) => Math.min(1, v / (unit * (2 * k + 1)))) };
}

/**
 * Read the target chip placed on the centre block. Its colour is whatever
 * colour fills the middle; its symbol is found by comparing it with the four
 * symbols of that colour printed on this same board in this same photo, so
 * lighting and print differences cancel out. Works best on a sharper image
 * than the rest of the read needs.
 */
export function readTargetChip(img: RGBAImage, quadrants: TileSide[]): TargetReading | null {
  const { colourAt } = sampler(img);
  const P = img.width / 16;
  const targets = quadrants.flatMap((tile, slot) => {
    const { corner, ox, oy } = SLOTS[slot];
    return orientTile(tile, corner).targets.map(g => ({ ...g, x: g.x + ox, y: g.y + oy }));
  });

  // What colours sit in the middle of the centre block?
  const REACH = 0.6;
  const counts: Record<Colour, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (let y = Math.floor((8 - REACH) * P); y < (8 + REACH) * P; y++) for (let x = Math.floor((8 - REACH) * P); x < (8 + REACH) * P; x++) {
    if (Math.hypot(x + 0.5 - 8 * P, y + 0.5 - 8 * P) > REACH * P) continue;
    const c = colourAt(x, y);
    if (c) counts[c]++;
  }
  const share = (c: Colour) => counts[c] / (P * P);
  const ranked = [...COLOURS].sort((a, b) => counts[b] - counts[a]);
  const col = ranked[0];
  if (share(col) < 0.04) return null;

  // The wild chip is a swirl of several colours.
  const vortex = targets.find(g => g.type === 'vortex');
  if (vortex && COLOURS.filter(c => share(c) > 0.03).length >= 3) {
    return { color: 'any', symbol: 'vortex', position: { x: vortex.x, y: vortex.y }, sure: true };
  }

  const chip = ringProfile(img, colourAt, 8, 8, REACH, col);
  if (!chip) return null;
  const scored = targets.filter(g => g.type === 'colored' && g.color === col).flatMap(g => {
    const printed = ringProfile(img, colourAt, g.x + 0.5, g.y + 0.5, 0.5, col);
    if (!printed) return [];
    const gap = printed.rings.reduce((sum, v, k) => sum + Math.abs(v - chip.rings[k]), 0) / RINGS;
    return [{ g, gap, amount: printed.amount }];
  }).sort((a, b) => a.gap - b.gap);
  if (!scored.length) return null;
  // Much less ink than any printed symbol of that colour is a stray mark, not a chip.
  if (chip.amount < 0.4 * Math.min(...scored.map(s => s.amount))) return null;
  const [best, next] = scored;
  return {
    color: col, symbol: best.g.symbol, position: { x: best.g.x, y: best.g.y },
    sure: scored.length === 4 && best.gap < 0.15 && next.gap > 1.5 * best.gap + 0.03 && share(ranked[1]) < 0.3 * share(col),
  };
}

/**
 * Full read of a rectified board photo. `detail` is the same photo straightened
 * at a higher resolution; when given, it is used for the small target chip.
 */
export function readBoard(img: RGBAImage, tiles: TileSide[], detail: RGBAImage = img): BoardReading | null {
  const f = extractFeatures(img);
  const slots = readQuadrants(f, tiles);
  if (!slots) return null;
  const robots = readRobots(f, slots.map(s => s.tile));
  const black = readBlackRobot(f, slots.map(s => s.tile), robots.flatMap(r => (r.position ? [r.position] : [])));
  const target = readTargetChip(detail, slots.map(s => s.tile));
  return { slots, robots, black, target, allSure: slots.every(s => s.sure) && robots.every(r => r.sure) && (!black || black.sure) && (!target || target.sure) };
}
