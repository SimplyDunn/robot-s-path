/**
 * Find the board in a photo without help, so the player doesn't have to drag
 * the four corner dots. No network, no AI service.
 *
 * 1. Shrink the photo and mark where it is "busy": the board is a dense grid of
 *    lines, while a carpet, rug or table is plain once shrunk. The biggest busy
 *    blob is the board, and its four extreme points are a rough outline.
 * 2. Slide the four corners until a 16×16 grid sits on the dark gaps between
 *    squares, with the board's dark rim just outside it.
 * 3. Check each guess by actually reading the board with it: only a grid that
 *    really sits on the board makes the known sides fit.
 */
import { applyH, rectify, refineGrid, squareToQuad, type Corners, type GridWarp, type Point, type RGBAImage } from './image';
import { readBoard, type BoardReading } from './recognize';
import type { TileSide } from '../types';

interface Grey { w: number; h: number; lum: Float32Array; scale: number }

/** Box-averaged brightness map, at most `maxSide` pixels on its long side. */
function shrink(img: RGBAImage, maxSide: number): Grey {
  const k = Math.max(1, Math.ceil(Math.max(img.width, img.height) / maxSide));
  const w = Math.floor(img.width / k), h = Math.floor(img.height / k);
  const lum = new Float32Array(w * h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const o = ((y * k + j) * img.width + x * k + i) * 4;
      s += 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
    }
    lum[y * w + x] = s / (k * k);
  }
  return { w, h, lum, scale: k };
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) s += src[y * w + x + r];
      if (x - r - 1 >= 0) s -= src[y * w + x - r - 1];
      if (x >= 0) tmp[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) s += tmp[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * w + x];
      if (y >= 0) out[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
  return out;
}

/** Threshold that best splits the values into two groups (Otsu). */
function splitLevel(v: Float32Array): number {
  let max = 0;
  for (const a of v) if (a > max) max = a;
  if (max <= 0) return 0;
  const hist = new Array(64).fill(0);
  for (const a of v) hist[Math.min(63, Math.floor((a / max) * 64))]++;
  let sumAll = 0;
  hist.forEach((n, i) => { sumAll += n * i; });
  let best = 0, bestVar = -1, n0 = 0, sum0 = 0;
  for (let t = 0; t < 63; t++) {
    n0 += hist[t]; sum0 += hist[t] * t;
    const n1 = v.length - n0;
    if (!n0 || !n1) continue;
    const m0 = sum0 / n0, m1 = (sumAll - sum0) / n1;
    const between = n0 * n1 * (m0 - m1) ** 2;
    if (between > bestVar) { bestVar = between; best = t; }
  }
  return ((best + 1) / 64) * max;
}

/** Four extreme points of the biggest connected blob of `on` pixels, as a rough outline. */
function biggestBlobOutline(on: Uint8Array, w: number, h: number): Corners | null {
  const label = new Int32Array(w * h).fill(-1);
  let bestStart = -1, bestSize = 0;
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!on[s] || label[s] >= 0) continue;
    let size = 0;
    stack.push(s); label[s] = s;
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w;
      for (const q of [p - w, p + w, x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1]) {
        if (q >= 0 && q < w * h && on[q] && label[q] < 0) { label[q] = s; stack.push(q); }
      }
    }
    if (size > bestSize) { bestSize = size; bestStart = s; }
  }
  if (bestSize < 0.06 * w * h) return null;
  // Extremes along the diagonals suit a board held square to the camera; extremes along
  // the axes suit one turned like a diamond. Keep whichever outline is larger.
  const ext = (f: (x: number, y: number) => number) => {
    let best = -Infinity, at = { x: 0, y: 0 };
    for (let p = 0; p < w * h; p++) if (label[p] === bestStart) {
      const x = p % w, y = (p - x) / w, v = f(x, y);
      if (v > best) { best = v; at = { x: x + 0.5, y: y + 0.5 }; }
    }
    return at;
  };
  const square: Corners = [ext((x, y) => -x - y), ext((x, y) => x - y), ext((x, y) => x + y), ext((x, y) => y - x)];
  const diamond: Corners = [ext((_, y) => -y), ext(x => x), ext((_, y) => y), ext(x => -x)];
  const area = (c: Corners) => Math.abs(c.reduce((a, p, i) => a + p.x * c[(i + 1) % 4].y - c[(i + 1) % 4].x * p.y, 0)) / 2;
  return area(square) >= area(diamond) ? square : diamond;
}

function lumAt(g: Grey, x: number, y: number): number {
  x = Math.min(Math.max(x - 0.5, 0), g.w - 1); y = Math.min(Math.max(y - 0.5, 0), g.h - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, g.w - 1), y1 = Math.min(y0 + 1, g.h - 1);
  const fx = x - x0, fy = y - y0;
  return (g.lum[y0 * g.w + x0] * (1 - fx) + g.lum[y0 * g.w + x1] * fx) * (1 - fy)
    + (g.lum[y1 * g.w + x0] * (1 - fx) + g.lum[y1 * g.w + x1] * fx) * fy;
}

/**
 * How well a 16×16 grid with these corners sits on the board: bright along the
 * middle of every row and column, dark along the gaps between them, and darker
 * still on the rim just outside the grid.
 */
function gridScore(g: Grey, c: Corners): number {
  const m = squareToQuad(c);
  let s = 0;
  const along = (line: number, sign: number) => {
    for (let t = 0.25; t < 16; t += 0.5) {
      if (Math.abs(t - 8) < 1.2 && Math.abs(line - 8) < 1.2) continue; // centre block
      let p = applyH(m, line / 16, t / 16); s += sign * lumAt(g, p.x, p.y);
      p = applyH(m, t / 16, line / 16); s += sign * lumAt(g, p.x, p.y);
    }
  };
  for (let k = 0; k <= 32; k++) along(k / 2, k % 2 ? 1 : -1);
  along(-0.13, -2); along(16.13, -2);
  return s;
}

/**
 * Move each side of a rough outline onto the board's dark rim. Along several
 * stretches of a side, look across it for the place where a bright band (the
 * outer row of squares) meets a dark one just outside (the rim); a thin gap
 * between two squares is a much weaker step than that. A straight line through
 * the stretches that agree gives the side, and the sides cross at the corners.
 */
function snapToRim(g: Grey, rough: Corners, reach: number): Corners {
  const cell = (Math.hypot(rough[1].x - rough[0].x, rough[1].y - rough[0].y) + Math.hypot(rough[3].x - rough[0].x, rough[3].y - rough[0].y)) / 32;
  const cx = rough.reduce((a, p) => a + p.x, 0) / 4, cy = rough.reduce((a, p) => a + p.y, 0) / 4;
  const lines = rough.map((a, i) => {
    const b = rough[(i + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    let nx = -uy, ny = ux; // towards the middle of the board
    if ((cx - a.x) * nx + (cy - a.y) * ny < 0) { nx = -nx; ny = -ny; }
    const STRETCHES = 12, STEP = 0.05;
    const pts: Point[] = [];
    for (let k = 0; k < STRETCHES; k++) {
      const t0 = 0.06 + (0.88 * k) / STRETCHES, t1 = 0.06 + (0.88 * (k + 1)) / STRETCHES;
      const profile: number[] = [];
      for (let o = -reach - 0.3; o <= reach + 0.7; o += STEP) {
        let sum = 0;
        for (let q = 0; q < 8; q++) {
          const t = (t0 + ((t1 - t0) * (q + 0.5)) / 8) * len;
          sum += lumAt(g, a.x + ux * t + nx * o * cell, a.y + uy * t + ny * o * cell);
        }
        profile.push(sum / 8);
      }
      const mean = (from: number, to: number) => {
        let sum = 0, n = 0;
        for (let i = Math.max(0, from); i <= Math.min(profile.length - 1, to); i++) { sum += profile[i]; n++; }
        return n ? sum / n : 0;
      };
      let bestO = 0, best = -Infinity;
      for (let i = Math.round(0.3 / STEP); i < profile.length - Math.round(0.7 / STEP); i++) {
        const step = mean(i + 3, i + 12) - mean(i - 4, i - 1); // squares inside minus rim outside
        if (step > best) { best = step; bestO = -reach - 0.3 + i * STEP; }
      }
      const tm = ((t0 + t1) / 2) * len;
      pts.push({ x: a.x + ux * tm + nx * bestO * cell, y: a.y + uy * tm + ny * bestO * cell });
    }
    // Straight line that the most stretches agree on (a robot, a hand or a wall next to
    // the rim throws some off). Between equally popular lines, the outer one is the rim.
    const tol = 0.12 * cell;
    let bestIn: Point[] = pts, bestCount = 0, bestOut = -Infinity;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const lx = pts[j].x - pts[i].x, ly = pts[j].y - pts[i].y, ll = Math.hypot(lx, ly) || 1;
      const inl = pts.filter(p => Math.abs((p.x - pts[i].x) * -ly + (p.y - pts[i].y) * lx) / ll < tol);
      const out = -inl.reduce((sum, p) => sum + (p.x - a.x) * nx + (p.y - a.y) * ny, 0) / inl.length;
      if (inl.length > bestCount || (inl.length === bestCount && out > bestOut)) { bestCount = inl.length; bestOut = out; bestIn = inl; }
    }
    const mx = bestIn.reduce((sum, p) => sum + p.x, 0) / bestIn.length, my = bestIn.reduce((sum, p) => sum + p.y, 0) / bestIn.length;
    let sxx = 0, sxy = 0, syy = 0;
    for (const p of bestIn) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); syy += (p.y - my) ** 2; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const line = { px: mx, py: my, dx: Math.cos(ang), dy: Math.sin(ang) };
    return line;
  });
  const cross = (l1: typeof lines[0], l2: typeof lines[0]): Point => {
    const den = l1.dx * l2.dy - l1.dy * l2.dx;
    const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / (den || 1e-9);
    return { x: l1.px + l1.dx * t, y: l1.py + l1.dy * t };
  };
  // Side i runs from corner i to corner i+1, so corner i is where side i-1 meets side i.
  return [0, 1, 2, 3].map(i => cross(lines[(i + 3) % 4], lines[i])) as Corners;
}

/** Slide each corner, in ever smaller steps, while the grid score improves. */
function settle(g: Grey, start: Corners): { corners: Corners; score: number } {
  const c = start.map(p => ({ ...p })) as Corners;
  const cell = Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y) / 16;
  let best = gridScore(g, c);
  for (const step of [0.3, 0.15, 0.08, 0.04, 0.02]) {
    for (let sweep = 0; sweep < 6; sweep++) {
      let improved = false;
      for (const p of c) for (const axis of ['x', 'y'] as const) for (const d of [step * cell, -step * cell]) {
        const old = p[axis];
        p[axis] = old + d;
        const s = gridScore(g, c);
        if (s > best + 1e-6) { best = s; improved = true; } else p[axis] = old;
      }
      if (!improved) break;
    }
  }
  return { corners: c, score: best };
}

/**
 * Best guesses for the board's four grid corners (photo pixels), most likely
 * first. Empty when nothing board-like is found. The caller should confirm a
 * guess by reading the board with it.
 */
export function locateBoard(img: RGBAImage): Corners[] {
  const g = shrink(img, 420);
  const { w, h, lum } = g;
  const busy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    busy[p] = Math.abs(lum[p + 1] - lum[p - 1]) + Math.abs(lum[p + w] - lum[p - w]);
  }
  const r = Math.max(3, Math.round(Math.min(w, h) / 36));
  const soft = boxBlur(busy, w, h, r);
  const level = splitLevel(soft);
  const outlines: Corners[] = [];
  for (const k of [1, 0.75, 1.3]) {
    const on = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) on[p] = soft[p] > level * k ? 1 : 0;
    const o = biggestBlobOutline(on, w, h);
    if (o) outlines.push(o);
  }
  const fits: { corners: Corners; score: number }[] = [];
  for (const o of outlines) {
    let c = o;
    for (const reach of [1.6, 1.6, 1, 0.5]) c = snapToRim(g, c, reach);
    if (c.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) continue;
    fits.push({ corners: c, score: gridScore(g, c) }, settle(g, c));
  }
  fits.sort((a, b) => b.score - a.score);
  // Drop near-duplicates, then scale back up to photo pixels.
  const out: Corners[] = [];
  for (const f of fits) {
    const same = (o: Corners) => o.every((p, i) => Math.hypot(p.x - f.corners[i].x, p.y - f.corners[i].y) < 2);
    if (!out.some(same)) out.push(f.corners);
  }
  return out.slice(0, 4).map(c => c.map((p: Point) => ({ x: p.x * g.scale, y: p.y * g.scale })) as Corners);
}

export interface FoundBoard {
  corners: Corners;
  warp: GridWarp;
  /** The board as read with these corners (without the sharper target-chip pass). */
  reading: BoardReading;
  /** True when every quadrant matched a known side with confidence, so the corners can be trusted. */
  sure: boolean;
}

/**
 * Find the board and prove it by reading it. Returns the guess whose quadrants
 * fit the known sides best, or null when nothing board-like was found.
 */
export function findBoard(img: RGBAImage, tiles: TileSide[]): FoundBoard | null {
  let best: (FoundBoard & { total: number }) | null = null;
  for (const corners of locateBoard(img)) {
    const warp = refineGrid(img, corners);
    const reading = readBoard(rectify(img, corners, 20, warp), tiles);
    if (!reading) continue;
    const total = reading.slots.reduce((sum, s) => sum + s.fit, 0);
    const sure = reading.slots.every(s => s.sure);
    if (!best || total > best.total) best = { corners, warp, reading, sure, total };
    if (sure && total > 4.4) break; // clearly right: no need to try the rest
  }
  return best;
}
