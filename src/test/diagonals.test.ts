import { describe, it, expect } from 'vitest';
import { computePath, computeSlide, isGoalReached } from '@/engine/movement';
import { solve } from '@/engine/solver';
import { EAST, NORTH, SOUTH, WEST, WALL_N, WALL_E, WALL_S, WALL_W } from '@/engine/types';
import type { ActiveTarget, Board, DiagonalBarrier, Robot } from '@/engine/types';

const rules = { includeBlackRobot: false, includeDiagonalBarriers: true, requireRicochet: false };

/** An empty 16x16 board with only the outer walls and the given diagonals. */
function openBoard(barriers: DiagonalBarrier[]): Board {
  const cells = Array.from({ length: 16 }, () => Array(16).fill(0));
  for (let i = 0; i < 16; i++) { cells[0][i] |= WALL_N; cells[15][i] |= WALL_S; cells[i][0] |= WALL_W; cells[i][15] |= WALL_E; }
  return { cells, targets: [], barriers };
}

describe('coloured diagonals', () => {
  const board = openBoard([{ x: 5, y: 3, color: 'green', direction: '/' }, { x: 10, y: 8, color: 'blue', direction: '\\' }]);
  const red = (x: number, y: number): Robot[] => [{ color: 'red', position: { x, y } }];

  it('turns a robot of another colour by 90 degrees and lets it keep sliding', () => {
    // "/" : heading east turns north, heading south turns west.
    expect(computeSlide(board, red(0, 3), 0, EAST)).toEqual({ x: 5, y: 0 });
    expect(computeSlide(board, red(5, 0), 0, SOUTH)).toEqual({ x: 0, y: 3 });
    expect(computeSlide(board, red(15, 3), 0, WEST)).toEqual({ x: 5, y: 15 });
    // "\\" : heading east turns south, heading north turns west.
    expect(computeSlide(board, red(0, 8), 0, EAST)).toEqual({ x: 10, y: 15 });
    expect(computeSlide(board, red(10, 15), 0, NORTH)).toEqual({ x: 0, y: 8 });
  });

  it('lets a robot of the same colour pass straight through', () => {
    expect(computeSlide(board, [{ color: 'green', position: { x: 0, y: 3 } }], 0, EAST)).toEqual({ x: 15, y: 3 });
  });

  it('reports the bend in the path so it can be drawn', () => {
    const path = computePath(board, red(3, 3), 0, EAST);
    expect(path.slice(0, 3)).toEqual([{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 5, y: 2 }]);
  });

  it('the solver uses a diagonal to reach a target in one move', () => {
    const target: ActiveTarget = { position: { x: 5, y: 0 }, color: 'red', symbol: 'circle', type: 'colored' };
    const r = solve(board, red(0, 3), target, rules);
    expect(r.stopReason).toBe('solved');
    expect(r.solution).toHaveLength(1);
    expect(r.solution[0]).toMatchObject({ robotColor: 'red', direction: EAST, to: { x: 5, y: 0 } });
  });

  it('solver answers replay correctly on a board with diagonals and several robots', () => {
    const robots: Robot[] = [
      { color: 'red', position: { x: 2, y: 12 } }, { color: 'blue', position: { x: 14, y: 2 } },
      { color: 'green', position: { x: 7, y: 5 } }, { color: 'yellow', position: { x: 12, y: 13 } },
    ];
    const target: ActiveTarget = { position: { x: 10, y: 15 }, color: 'yellow', symbol: 'circle', type: 'colored' };
    const r = solve(board, robots, target, rules);
    expect(r.stopReason).toBe('solved');
    let cur = robots;
    for (const m of r.solution) {
      const i = cur.findIndex(x => x.color === m.robotColor);
      const to = computeSlide(board, cur, i, m.direction);
      expect(to).toEqual(m.to);
      cur = cur.map((x, j) => (j === i ? { ...x, position: to } : x));
    }
    expect(isGoalReached(cur, target)).toBe(true);
  });
});
