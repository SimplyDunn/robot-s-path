import { describe, it, expect } from 'vitest';
import { solve } from '@/engine/solver';
import { assembleBoard } from '@/engine/boardAssembly';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { computeSlide, isGoalReached } from '@/engine/movement';
import { createRandomBoard, randomizeRobotPositions, pickRandomTarget } from '@/engine/sampleData';
import type { ActiveTarget, Board, Robot, RulesProfile, SolverResult } from '@/engine/types';

function expectValid(board: Board, robots: Robot[], target: ActiveTarget, r: SolverResult) {
  let cur = robots;
  for (const m of r.solution) {
    const i = cur.findIndex(x => x.color === m.robotColor);
    const to = computeSlide(board, cur, i, m.direction);
    expect(to).toEqual(m.to);
    cur = cur.map((x, j) => (j === i ? { ...x, position: to } : x));
  }
  expect(isGoalReached(cur, target)).toBe(true);
}

describe('deep search', () => {
  // A real game (sides 1A, 4B, 3B, 2B, read from a photo) whose shortest answer is 24 moves.
  const board = assembleBoard(['1A', '4B', '3B', '2B'].map(id => DEFAULT_TILES.find(t => t.id === id)!));
  const robots: Robot[] = [
    { color: 'red', position: { x: 14, y: 2 } }, { color: 'blue', position: { x: 13, y: 11 } },
    { color: 'green', position: { x: 1, y: 2 } }, { color: 'yellow', position: { x: 15, y: 0 } },
  ];
  const target: ActiveTarget = { position: { x: 3, y: 9 }, color: 'blue', symbol: 'triangle', type: 'colored' };
  const rules: RulesProfile = { includeBlackRobot: false, includeDiagonalBarriers: false, requireRicochet: true };

  it('solves a 24-move puzzle and proves nothing shorter exists', () => {
    const seen: number[] = [];
    const r = solve(board, robots, target, rules, { timeLimitMs: 120_000, onProgress: d => seen.push(d) });
    expect(r.stopReason).toBe('solved');
    expect(r.optimal).toBe(true);
    expect(r.solution).toHaveLength(24);
    expectValid(board, robots, target, r);
    expect(seen.slice(-1)[0]).toBe(23);
  }, 180_000);

  it('says how far it got when it runs out of time', () => {
    const r = solve(board, robots, target, rules, { timeLimitMs: 2500 });
    expect(r.stopReason).toBe('time-limit');
    expect(r.searchedDepth).toBeGreaterThanOrEqual(10);
    expect(r.solution).toHaveLength(0);
  });

  it('says so plainly when the puzzle is too big for the memory allowed', () => {
    const r = solve(board, robots, target, rules, { quickPhaseMs: 0, maxTableSlots: 1 << 20 });
    expect(r.stopReason).toBe('memory-limit');
    expect(r.optimal).toBe(false);
    expect(r.searchedDepth).toBeGreaterThan(5);
  });

  it('gives the same lengths as the quick search on random puzzles', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const real = Math.random;
    Math.random = rand;
    try {
      for (let i = 0; i < 40; i++) {
        const b = createRandomBoard();
        if (i % 4 === 3) b.barriers = [{ x: 3, y: 5, color: 'green', direction: '/' }, { x: 11, y: 10, color: 'red', direction: '\\' }];
        const black = i % 2 === 0;
        const rs = randomizeRobotPositions(b, black);
        const t = pickRandomTarget(b)! as ActiveTarget;
        const ru: RulesProfile = { includeBlackRobot: black, includeDiagonalBarriers: i % 4 === 3, requireRicochet: i % 3 === 0 };
        const quick = solve(b, rs, t, ru, { quickPhaseMs: 60_000, timeLimitMs: 60_000 });
        const deep = solve(b, rs, t, ru, { quickPhaseMs: 0, timeLimitMs: 60_000 });
        expect(deep.stopReason).toBe(quick.stopReason);
        expect(deep.solution.length).toBe(quick.solution.length);
        if (deep.solution.length) expectValid(b, rs, t, deep);
      }
    } finally {
      Math.random = real;
    }
  }, 180_000);
});
