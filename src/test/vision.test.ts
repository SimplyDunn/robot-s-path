import { describe, it, expect } from 'vitest';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { assembleBoard } from '@/engine/boardAssembly';
import { rectify, type Corners } from '@/engine/vision/image';
import { readBoard } from '@/engine/vision/recognize';
import { findBoard } from '@/engine/vision/locate';
import type { Robot, TileSide } from '@/engine/types';
import { renderPhoto } from './syntheticPhoto';

const ALL = DEFAULT_TILES;
const sides = (...ids: string[]) => ids.map(id => ALL.find(t => t.id === id)!);

const robotsAt = (p: [number, number][]): Robot[] =>
  (['red', 'blue', 'green', 'yellow'] as const).map((color, i) => ({ color, position: { x: p[i][0], y: p[i][1] } }));

const jitter = (c: Corners, d: number): Corners => c.map((p, i) => ({ x: p.x + (i % 2 ? d : -d), y: p.y + (i < 2 ? d : -d) })) as Corners;

function scan(truth: TileSide[], robots: Robot[], opts: Parameters<typeof renderPhoto>[2] = {}, cornerError = 0) {
  const board = assembleBoard(truth);
  const { img, corners } = renderPhoto(board, robots, opts);
  const c = jitter(corners, cornerError);
  return readBoard(rectify(img, c), ALL, rectify(img, c, 48))!;
}

describe('photo reading (no AI)', () => {
  it('identifies each quadrant and every robot on a clean angled photo', () => {
    const truth = sides('3B', '1C', '4B', '2A');
    const robots = robotsAt([[2, 3], [12, 1], [5, 13], [10, 10]]);
    const r = scan(truth, robots);
    expect(r.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
    expect(r.slots.every(s => s.sure)).toBe(true);
    expect(r.robots.map(x => x.position)).toEqual(robots.map(x => x.position));
    expect(r.black).toBeNull();
    expect(r.allSure).toBe(true);
  });

  it('reads sides with coloured diagonals and tells the two faces of a piece apart', () => {
    const truth = sides('1D', '3D', '2C', '4C');
    const robots = robotsAt([[1, 1], [12, 1], [13, 12], [2, 10]]);
    const r = scan(truth, robots, { seed: 11 });
    expect(r.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
    expect(r.slots.every(s => s.sure)).toBe(true);
    expect(r.robots.map(x => x.position)).toEqual(robots.map(x => x.position));
    expect(r.allSure).toBe(true);
  });

  it('finds the black robot when there is one', () => {
    const truth = sides('1B', '3A', '2C', '4C');
    const robots: Robot[] = [...robotsAt([[13, 3], [5, 7], [8, 4], [2, 14]]), { color: 'black', position: { x: 11, y: 7 } }];
    const r = scan(truth, robots, { seed: 13 });
    expect(r.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
    expect(r.robots.map(x => x.position)).toEqual(robots.slice(0, 4).map(x => x.position));
    expect(r.black).toEqual({ position: { x: 11, y: 7 }, sure: true });
  });

  it('copes with warm lighting, noise and corners placed a few pixels off', () => {
    const truth = sides('2A', '1B', '4A', '3C');
    const robots = robotsAt([[0, 0], [15, 6], [6, 15], [13, 13]]);
    const r = scan(truth, robots, { warm: true, noise: 25, seed: 7 }, 8);
    expect(r.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
    expect(r.robots.map(x => x.position)).toEqual(robots.map(x => x.position));
  });

  it('finds a robot standing on its own colour symbol', () => {
    const truth = sides('1B', '2B', '3B', '4B');
    const board = assembleBoard(truth);
    const redTarget = board.targets.find(t => t.color === 'red')!;
    const robots = robotsAt([[redTarget.x, redTarget.y], [12, 2], [3, 12], [11, 14]]);
    const r = scan(truth, robots, { seed: 3 });
    expect(r.robots[0].position).toEqual({ x: redTarget.x, y: redTarget.y });
  });

  it('reads the target chip in the centre, whichever way it is turned', () => {
    const truth = sides('1A', '2D', '3C', '4D');
    const robots = robotsAt([[1, 1], [12, 1], [13, 12], [2, 10]]);
    const board = assembleBoard(truth);
    const chips = [['red', 'circle'], ['green', 'triangle'], ['blue', 'square'], ['yellow', 'diamond'], ['red', 'square'], ['blue', 'diamond']];
    chips.forEach(([color, symbol], i) => {
      const r = scan(truth, robots, { seed: 20 + i, chip: { color, symbol, angle: 0.7 * i + 0.3 } });
      const printed = board.targets.find(t => t.color === color && t.symbol === symbol)!;
      expect(r.target, `${color} ${symbol}`).toMatchObject({ color, symbol, position: { x: printed.x, y: printed.y } });
    });
    const wild = scan(truth, robots, { seed: 31, chip: { color: 'black', symbol: 'vortex' } });
    expect(wild.target).toMatchObject({ color: 'any', symbol: 'vortex' });
  });

  it('finds the board by itself, with no corners given', () => {
    const truth = sides('1D', '3D', '2C', '4C');
    const robots = robotsAt([[1, 1], [12, 1], [13, 12], [2, 10]]);
    const shots: Parameters<typeof renderPhoto>[2][] = [
      { seed: 51 },
      { seed: 52, warm: true, noise: 20 },
      { seed: 53, width: 1000, height: 1300, corners: [{ x: 210, y: 330 }, { x: 800, y: 260 }, { x: 900, y: 930 }, { x: 150, y: 960 }] },
    ];
    for (const opts of shots) {
      const { img, corners } = renderPhoto(assembleBoard(truth), robots, opts);
      const found = findBoard(img, ALL)!;
      expect(found.sure).toBe(true);
      const cell = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y) / 16;
      found.corners.forEach((p, i) => expect(Math.hypot(p.x - corners[i].x, p.y - corners[i].y) / cell).toBeLessThan(0.5));
      expect(found.reading.slots.map(s => s.tile.id)).toEqual(truth.map(t => t.id));
      expect(found.reading.robots.map(x => x.position)).toEqual(robots.map(x => x.position));
    }
  });

  it('does not claim to have found a board in a photo without one', () => {
    const { img } = renderPhoto(assembleBoard(sides('1B', '2B', '3B', '4B')), [], { seed: 54, corners: [{ x: 2000, y: 2000 }, { x: 2100, y: 2000 }, { x: 2100, y: 2100 }, { x: 2000, y: 2100 }] });
    expect(findBoard(img, ALL)?.sure ?? false).toBe(false);
  });

  it('reads no target when the centre is empty', () => {
    const r = scan(sides('1A', '2D', '3C', '4D'), robotsAt([[1, 1], [12, 1], [13, 12], [8, 9]]), { seed: 40 });
    expect(r.target).toBeNull();
  });

  it('asks for help when a robot is missing from the photo', () => {
    const truth = sides('4B', '3B', '2B', '1B');
    const robots = robotsAt([[1, 1], [14, 3], [4, 11], [9, 12]]).slice(0, 3); // no yellow robot
    const r = scan(truth, robots, { seed: 5 });
    const yellow = r.robots.find(x => x.color === 'yellow')!;
    expect(yellow.sure).toBe(false);
    expect(r.allSure).toBe(false);
    expect(r.robots.filter(x => x.color !== 'yellow').every(x => x.sure)).toBe(true);
  });

  it('is unsure about a quadrant that matches no known side', () => {
    const blank: TileSide = { ...DEFAULT_TILES[0], id: 'X', pieceId: 'x', walls: [{ x: 3, y: 3, side: 'e' }], targets: [] };
    const truth = [blank, ...sides('2B', '3B', '4B')];
    const r = scan(truth, robotsAt([[12, 1], [12, 3], [3, 12], [12, 12]]), { seed: 9 });
    expect(r.slots[0].sure).toBe(false);
    expect(r.slots.slice(1).map(s => s.tile.id)).toEqual(['2B', '3B', '4B']);
  });
});
