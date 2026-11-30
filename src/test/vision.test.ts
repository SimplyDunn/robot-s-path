import { describe, it, expect } from 'vitest';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { assembleBoard } from '@/engine/boardAssembly';
import { rectify, type Corners } from '@/engine/vision/image';
import { readBoard } from '@/engine/vision/recognize';
import type { Robot, TileSide } from '@/engine/types';
import { renderPhoto } from './syntheticPhoto';

// Stand-ins for the "A" sides (not transcribed yet): same pieces, different layouts,
// so the reader has to tell two sides of each piece apart.
const FAKE_A: TileSide[] = DEFAULT_TILES.map((t, i) => {
  // Borrow another side's layout mirrored along its diagonal; the centre corner stays this piece's.
  const flip = (x: number, y: number) => ({ x: y, y: x });
  const side = { n: 'w', w: 'n', e: 's', s: 'e' } as const;
  const src = DEFAULT_TILES[(i + 1) % 4];
  return {
    ...t, id: `${i + 1}A`, name: `Side ${i + 1}A`,
    walls: src.walls.map(w => ({ ...flip(w.x, w.y), side: side[w.side] })),
    targets: src.targets.map(g => ({ ...g, ...flip(g.x, g.y) })),
  };
});
const ALL = [...DEFAULT_TILES, ...FAKE_A];

const robotsAt = (p: [number, number][]): Robot[] =>
  (['red', 'blue', 'green', 'yellow'] as const).map((color, i) => ({ color, position: { x: p[i][0], y: p[i][1] } }));

const jitter = (c: Corners, d: number): Corners => c.map((p, i) => ({ x: p.x + (i % 2 ? d : -d), y: p.y + (i < 2 ? d : -d) })) as Corners;

function scan(truth: TileSide[], robots: Robot[], opts: Parameters<typeof renderPhoto>[2] = {}, cornerError = 0) {
  const board = assembleBoard(truth);
  const { img, corners } = renderPhoto(board, robots, opts);
  return readBoard(rectify(img, jitter(corners, cornerError)), ALL)!;
}

describe('photo reading (no AI)', () => {
  it('identifies each quadrant and every robot on a clean angled photo', () => {
    const truth = [ALL[2], ALL[4], ALL[3], ALL[1]]; // 3B, 1A, 4B, 2B
    const robots = robotsAt([[2, 3], [12, 1], [5, 13], [10, 10]]);
    const r = scan(truth, robots);
    expect(r.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
    expect(r.slots.every(s => s.sure)).toBe(true);
    expect(r.robots.map(x => x.position)).toEqual(robots.map(x => x.position));
    expect(r.allSure).toBe(true);
  });

  it('copes with warm lighting, noise and corners placed a few pixels off', () => {
    const truth = [ALL[5], ALL[0], ALL[7], ALL[2]]; // 2A, 1B, 4A, 3B
    const robots = robotsAt([[0, 0], [15, 6], [6, 15], [13, 13]]);
    const r = scan(truth, robots, { warm: true, noise: 25, seed: 7 }, 8);
    expect(r.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
    expect(r.robots.map(x => x.position)).toEqual(robots.map(x => x.position));
  });

  it('finds a robot standing on its own colour symbol', () => {
    const truth = [DEFAULT_TILES[0], DEFAULT_TILES[1], DEFAULT_TILES[2], DEFAULT_TILES[3]];
    const board = assembleBoard(truth);
    const redTarget = board.targets.find(t => t.color === 'red')!;
    const robots = robotsAt([[redTarget.x, redTarget.y], [12, 2], [3, 12], [11, 14]]);
    const r = scan(truth, robots, { seed: 3 });
    expect(r.robots[0].position).toEqual({ x: redTarget.x, y: redTarget.y });
  });

  it('asks for help when a robot is missing from the photo', () => {
    const truth = [DEFAULT_TILES[3], DEFAULT_TILES[2], DEFAULT_TILES[1], DEFAULT_TILES[0]];
    const robots = robotsAt([[1, 1], [14, 3], [4, 11], [9, 12]]).slice(0, 3); // no yellow robot
    const r = scan(truth, robots, { seed: 5 });
    const yellow = r.robots.find(x => x.color === 'yellow')!;
    expect(yellow.sure).toBe(false);
    expect(r.allSure).toBe(false);
    expect(r.robots.filter(x => x.color !== 'yellow').every(x => x.sure)).toBe(true);
  });

  it('is unsure about a quadrant that matches no known side', () => {
    const blank: TileSide = { ...DEFAULT_TILES[0], id: 'X', pieceId: 'x', walls: [{ x: 3, y: 3, side: 'e' }], targets: [] };
    const truth = [blank, DEFAULT_TILES[1], DEFAULT_TILES[2], DEFAULT_TILES[3]];
    const r = scan(truth, robotsAt([[12, 1], [12, 3], [3, 12], [12, 12]]), { seed: 9 });
    expect(r.slots[0].sure).toBe(false);
    expect(r.slots.slice(1).map(s => s.tile.id)).toEqual(['2B', '3B', '4B']);
  });
});
