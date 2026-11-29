import type { Corner, Robot, RobotColor, TileSide } from './types';
import { orientTile } from './boardAssembly';

export interface ScanTarget { x: number; y: number; color: string; symbol: string }
export interface ScanResult { targets: ScanTarget[]; robots: { x: number; y: number; color: RobotColor }[] }

const SLOTS: { corner: Corner; ox: number; oy: number }[] = [
  { corner: 'br', ox: 0, oy: 0 }, { corner: 'bl', ox: 8, oy: 0 },
  { corner: 'tl', ox: 8, oy: 8 }, { corner: 'tr', ox: 0, oy: 8 },
];
const norm = (s: string) => (s === 'star' ? 'diamond' : s);

/** How well a tile side, placed in a slot, explains the targets seen in that quadrant. */
export function scoreTile(tile: TileSide, slot: number, seen: ScanTarget[]): number {
  const { corner, ox, oy } = SLOTS[slot];
  const t = orientTile(tile, corner);
  const local = seen.filter(s => s.x >= ox && s.x < ox + 8 && s.y >= oy && s.y < oy + 8);
  let score = 0;
  for (const g of t.targets) {
    let best = 0;
    for (const s of local) {
      const d = Math.abs(s.x - ox - g.x) + Math.abs(s.y - oy - g.y);
      const vortex = g.type === 'vortex' && (s.symbol === 'vortex' || s.color === 'multi');
      const colorOk = vortex || s.color === g.color;
      const symOk = vortex || norm(s.symbol) === g.symbol;
      const pts = (colorOk ? 2 : 0) + (symOk ? 1 : 0);
      const v = d === 0 ? pts + 2 : d === 1 ? pts : d === 2 ? pts / 2 : 0;
      if (v > best) best = v;
    }
    score += best;
  }
  return score;
}

/** Pick the best side for each quadrant, using each physical piece once. */
export function matchQuadrants(tiles: TileSide[], scan: ScanResult): TileSide[] | null {
  const scores = tiles.map(t => [0, 1, 2, 3].map(i => scoreTile(t, i, scan.targets)));
  let best: { s: number; pick: number[] } | null = null;
  const pick: number[] = [];
  const used = new Set<string>();
  const go = (slot: number, total: number) => {
    if (slot === 4) { if (!best || total > best.s) best = { s: total, pick: [...pick] }; return; }
    tiles.forEach((t, i) => {
      const piece = t.pieceId ?? t.id;
      if (used.has(piece)) return;
      used.add(piece); pick.push(i);
      go(slot + 1, total + scores[i][slot]);
      pick.pop(); used.delete(piece);
    });
  };
  go(0, 0);
  return best ? (best as { pick: number[] }).pick.map(i => tiles[i]) : null;
}

export function scanRobots(scan: ScanResult, fallback: Robot[]): Robot[] {
  return fallback.map(r => {
    const s = scan.robots.find(x => x.color === r.color && x.x >= 0 && x.x < 16 && x.y >= 0 && x.y < 16);
    return s ? { ...r, position: { x: s.x, y: s.y } } : r;
  });
}
