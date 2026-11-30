// Draws a fake "photo" of a physical board for tests: plain squares, dark walls,
// coloured printed symbols and diagonals, robots that lean into the square behind them,
// shot at an angle on a table with uneven light and sensor noise.
import type { Board, Robot } from '@/engine/types';
import { WALL_N, WALL_E, WALL_S, WALL_W } from '@/engine/types';
import { type Corners, type RGBAImage, invert3, applyH, squareToQuad } from '@/engine/vision/image';

const INK: Record<string, [number, number, number]> = {
  red: [200, 45, 40], green: [40, 150, 65], blue: [40, 75, 190], yellow: [225, 190, 35],
};
const ROBOT: Record<string, [number, number, number]> = {
  red: [215, 30, 30], green: [30, 170, 60], blue: [30, 70, 210], yellow: [240, 200, 20], black: [28, 28, 30],
};

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** A target chip lying on the centre block, turned by `angle` radians. */
export interface Chip { color: string; symbol: string; angle?: number }

function inSymbol(symbol: string, dx: number, dy: number): boolean {
  return symbol === 'circle' ? Math.hypot(dx, dy) < 0.26
    : symbol === 'square' ? Math.max(Math.abs(dx), Math.abs(dy)) < 0.22
    // Like the printed star: a white middle, so it is not just the square turned 45 degrees.
    : symbol === 'diamond' ? Math.abs(dx) + Math.abs(dy) < 0.3 && Math.hypot(dx, dy) > 0.09
    : dy < 0.18 && dy > -0.25 && Math.abs(dx) < (dy + 0.25) * 0.6;
}

export function boardColour(board: Board, robots: Robot[], bx: number, by: number, chip?: Chip): [number, number, number] {
  const x = Math.min(15, Math.floor(bx)), y = Math.min(15, Math.floor(by));
  const fx = bx - x, fy = by - y;
  // Robots first (they sit on top). Base in its square, head leaning up into the one behind.
  for (const r of robots) {
    const cx = r.position.x + 0.5, cy = r.position.y + 0.5;
    if (Math.hypot(bx - cx, by - cy) < 0.33 || Math.hypot(bx - cx, by - (cy - 0.55)) < 0.24) {
      const shade = 0.85 + 0.15 * (cx - bx);
      return ROBOT[r.color].map(v => v * shade) as [number, number, number];
    }
  }
  if (chip && Math.hypot(bx - 8, by - 8) < 0.45) {
    const a = chip.angle ?? 0, ux = bx - 8, uy = by - 8;
    const dx = ux * Math.cos(a) + uy * Math.sin(a), dy = -ux * Math.sin(a) + uy * Math.cos(a);
    if (chip.symbol === 'vortex') {
      if (Math.hypot(dx, dy) < 0.3) return INK[['red', 'green', 'blue', 'yellow'][Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 4) % 4]];
    } else if (inSymbol(chip.symbol, dx, dy)) return INK[chip.color];
    return Math.hypot(ux, uy) > 0.38 ? [20, 20, 22] : [225, 222, 215];
  }
  if ((x === 7 || x === 8) && (y === 7 || y === 8)) return [45, 45, 48];
  const w = board.cells[y][x];
  const T = 0.1;
  if ((w & WALL_E && fx > 1 - T) || (w & WALL_W && fx < T) || (w & WALL_N && fy < T) || (w & WALL_S && fy > 1 - T)) return [35, 30, 28];
  const diag = board.barriers.find(b => b.x === x && b.y === y);
  if (diag && Math.abs(diag.direction === '/' ? fx + fy - 1 : fx - fy) < 0.14) return INK[diag.color];
  const t = board.targets.find(g => g.x === x && g.y === y);
  if (t) {
    const dx = fx - 0.5, dy = fy - 0.5;
    if (t.type === 'vortex') {
      if (Math.hypot(dx, dy) < 0.3) {
        const k = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 4) % 4;
        return INK[['red', 'green', 'blue', 'yellow'][k]];
      }
    } else {
      if (inSymbol(t.symbol, dx, dy)) return INK[t.color];
    }
  }
  if (fx < 0.03 || fx > 0.97 || fy < 0.03 || fy > 0.97) return [168, 162, 150];
  return [206, 199, 182];
}

export interface PhotoOptions { width?: number; height?: number; corners?: Corners; seed?: number; noise?: number; warm?: boolean; chip?: Chip }

export function renderPhoto(board: Board, robots: Robot[], opts: PhotoOptions = {}): { img: RGBAImage; corners: Corners } {
  const W = opts.width ?? 900, H = opts.height ?? 900;
  const corners: Corners = opts.corners ?? [{ x: 150, y: 110 }, { x: 760, y: 130 }, { x: 830, y: 820 }, { x: 70, y: 790 }];
  const toBoard = invert3(squareToQuad(corners));
  const rand = rng(opts.seed ?? 1);
  const noise = opts.noise ?? 12;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = applyH(toBoard, i + 0.5, j + 0.5);
    let c: [number, number, number] = [70, 74, 68];
    if (p.x >= 0 && p.x < 1 && p.y >= 0 && p.y < 1) c = boardColour(board, robots, p.x * 16, p.y * 16, opts.chip);
    const light = 0.75 + 0.35 * (i / W) - 0.1 * (j / H);
    const o = (j * W + i) * 4;
    const warm = opts.warm ? [1.12, 1.0, 0.8] : [1, 1, 1];
    for (let k = 0; k < 3; k++) data[o + k] = c[k] * light * warm[k] + (rand() - 0.5) * 2 * noise;
    data[o + 3] = 255;
  }
  return { img: { width: W, height: H, data }, corners };
}
