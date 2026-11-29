import { type Board, type TileSide, type Corner, type WallSegment, ROBOT_COLORS, TARGET_SYMBOLS, WALL_N, WALL_E, WALL_S, WALL_W } from './types';

const CW_CORNER: Record<Corner, Corner> = { tl: 'tr', tr: 'br', br: 'bl', bl: 'tl' };
const CW_SIDE: Record<WallSegment['side'], WallSegment['side']> = { n: 'e', e: 's', s: 'w', w: 'n' };

/** Rotate a tile 90° clockwise. */
export function rotateTileCW(t: TileSide): TileSide {
  const p = (x: number, y: number) => ({ x: 7 - y, y: x });
  return {
    ...t,
    recessedCorner: CW_CORNER[t.recessedCorner],
    walls: t.walls.map(w => ({ ...p(w.x, w.y), side: CW_SIDE[w.side] })),
    targets: t.targets.map(g => ({ ...g, ...p(g.x, g.y) })),
    barriers: t.barriers.map(b => ({ ...b, ...p(b.x, b.y), direction: b.direction === '/' ? '\\' : '/' })),
  };
}

export function orientTile(t: TileSide, corner: Corner): TileSide {
  let r = t;
  for (let i = 0; i < 4 && r.recessedCorner !== corner; i++) r = rotateTileCW(r);
  return r;
}

// Quadrant order: top-left, top-right, bottom-right, bottom-left
export const SLOTS: { corner: Corner; ox: number; oy: number }[] = [
  { corner: 'br', ox: 0, oy: 0 }, { corner: 'bl', ox: 8, oy: 0 },
  { corner: 'tl', ox: 8, oy: 8 }, { corner: 'tr', ox: 0, oy: 8 },
];
const BIT = { n: WALL_N, e: WALL_E, s: WALL_S, w: WALL_W };
const OPP = { n: WALL_S, e: WALL_W, s: WALL_N, w: WALL_E };
const D = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] } as const;

export function assembleBoard(quadrants: TileSide[]): Board {
  const cells = Array.from({ length: 16 }, () => Array(16).fill(0));
  const add = (x: number, y: number, s: WallSegment['side']) => {
    cells[y][x] |= BIT[s];
    const nx = x + D[s][0], ny = y + D[s][1];
    if (nx >= 0 && nx < 16 && ny >= 0 && ny < 16) cells[ny][nx] |= OPP[s];
  };
  for (let i = 0; i < 16; i++) { add(i, 0, 'n'); add(i, 15, 's'); add(0, i, 'w'); add(15, i, 'e'); }
  // Centre 2x2 block
  add(7, 7, 'n'); add(7, 7, 'w'); add(8, 7, 'n'); add(8, 7, 'e');
  add(7, 8, 's'); add(7, 8, 'w'); add(8, 8, 's'); add(8, 8, 'e');

  const board: Board = { cells, targets: [], barriers: [] };
  quadrants.forEach((tile, i) => {
    const { corner, ox, oy } = SLOTS[i];
    const t = orientTile(tile, corner);
    t.walls.forEach(w => add(w.x + ox, w.y + oy, w.side));
    t.targets.forEach(g => board.targets.push({ ...g, x: g.x + ox, y: g.y + oy }));
    t.barriers.forEach(b => board.barriers.push({ ...b, x: b.x + ox, y: b.y + oy }));
  });
  return board;
}

/** True when every colour has all four symbols and there is at least one vortex. */
export function hasFullTargetSet(tiles: TileSide[]): boolean {
  const all = tiles.flatMap(t => t.targets);
  if (!all.some(t => t.type === 'vortex')) return false;
  return ROBOT_COLORS.every(c => TARGET_SYMBOLS.every(s => all.some(t => t.color === c && t.symbol === s && t.type === 'colored')));
}

function shuffle<T>(a: T[], rng: () => number): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

/**
 * Pick 4 tile sides from distinct physical pieces (a piece's two sides can't
 * both be used), in random order, that together hold the full target set.
 * Returns null when no combination works.
 */
export function pickRandomQuadrants(available: TileSide[], rng: () => number = Math.random): TileSide[] | null {
  const byPiece = new Map<string, TileSide[]>();
  for (const t of available) {
    const k = t.pieceId ?? t.id;
    byPiece.set(k, [...(byPiece.get(k) ?? []), t]);
  }
  const pieces = shuffle([...byPiece.values()], rng).map(sides => shuffle(sides, rng));
  const pick: TileSide[] = [];
  const search = (start: number): boolean => {
    if (pick.length === 4) return hasFullTargetSet(pick);
    for (let i = start; i < pieces.length; i++) {
      for (const side of pieces[i]) {
        pick.push(side);
        if (search(i + 1)) return true;
        pick.pop();
      }
    }
    return false;
  };
  return search(0) ? shuffle(pick, rng) : null;
}
