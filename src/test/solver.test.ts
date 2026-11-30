import { describe, it, expect } from 'vitest';
import { solve, describeResult } from '@/engine/solver';
import { computeSlide, isGoalReached } from '@/engine/movement';
import { createSampleBoard } from '@/engine/sampleData';
import type { ActiveTarget, Robot } from '@/engine/types';

const rules = { includeBlackRobot: false, includeDiagonalBarriers: false, requireRicochet: true };

function replay(robots: Robot[], moves: ReturnType<typeof solve>['solution'], board = createSampleBoard()) {
  let cur = robots;
  for (const m of moves) {
    const i = cur.findIndex(r => r.color === m.robotColor);
    const to = computeSlide(board, cur, i, m.direction);
    expect(to).toEqual(m.to);
    cur = cur.map((r, j) => (j === i ? { ...r, position: to } : r));
  }
  return cur;
}

describe('solver', () => {
  const board = createSampleBoard();
  const robots: Robot[] = [
    { color: 'red', position: { x: 0, y: 0 } },
    { color: 'blue', position: { x: 15, y: 15 } },
    { color: 'green', position: { x: 0, y: 15 } },
    { color: 'yellow', position: { x: 15, y: 0 } },
  ];

  it('finds a short solution that really reaches the target', () => {
    const target: ActiveTarget = { position: { x: 15, y: 15 }, color: 'red', symbol: 'circle', type: 'colored' };
    const r = solve(board, robots.filter(x => x.color !== 'blue'), target, rules);
    expect(r.stopReason).toBe('solved');
    expect(r.solution.length).toBeGreaterThanOrEqual(2);
    const end = replay(robots.filter(x => x.color !== 'blue'), r.solution);
    expect(isGoalReached(end, target)).toBe(true);
  });

  it('requires at least two moves under the ricochet rule', () => {
    const target: ActiveTarget = { position: { x: 15, y: 0 }, color: 'red', symbol: 'circle', type: 'colored' };
    const solo: Robot[] = [{ color: 'red', position: { x: 0, y: 0 } }];
    expect(solve(board, solo, target, { ...rules, requireRicochet: false }).solution.length).toBe(1);
    expect(solve(board, solo, target, rules).solution.length).toBeGreaterThanOrEqual(2);
  });

  it('stops quickly and says so when the target is unreachable', () => {
    // Centre block cells cannot be entered.
    const target: ActiveTarget = { position: { x: 7, y: 7 }, color: 'red', symbol: 'circle', type: 'colored' };
    const r = solve(board, robots, target, rules);
    expect(r.stopReason).toBe('no-solution');
    expect(r.timeMs).toBeLessThan(100);
    expect(describeResult(r)).toMatch(/cannot be reached/);
  });

  it('respects the time limit', () => {
    const target: ActiveTarget = { position: { x: 3, y: 9 }, color: 'red', symbol: 'circle', type: 'colored' };
    // Zero time allowed: must still return straight away.
    const r = solve(board, robots, target, rules, { timeLimitMs: 0, maxDepth: 30 });
    expect(['solved', 'time-limit']).toContain(r.stopReason);
  });
});

describe('black robot', () => {
  const board = createSampleBoard();
  const five: Robot[] = [
    { color: 'red', position: { x: 0, y: 0 } },
    { color: 'blue', position: { x: 15, y: 15 } },
    { color: 'green', position: { x: 0, y: 15 } },
    { color: 'yellow', position: { x: 15, y: 0 } },
    { color: 'black', position: { x: 5, y: 0 } },
  ];
  const withBlack = { ...rules, includeBlackRobot: true };

  it('acts as a blocker that other robots can stop against', () => {
    // Red slides east along the top row and stops next to the black robot.
    const to = computeSlide(board, five, 0, 1);
    expect(to.y).toBe(0);
    expect(to.x).toBeLessThan(5);
  });

  it('never counts as the goal robot for a coloured target', () => {
    const target: ActiveTarget = { position: { x: 5, y: 0 }, color: 'red', symbol: 'circle', type: 'colored' };
    expect(isGoalReached(five, target)).toBe(false);
  });

  it('can win the wild target', () => {
    const vortex: ActiveTarget = { position: { x: 5, y: 0 }, color: 'any', symbol: 'vortex', type: 'vortex' };
    expect(isGoalReached(five, vortex)).toBe(true);
  });

  it('solver may move the black robot and use it on the wild target', () => {
    const blackOnly: Robot[] = [{ color: 'black', position: { x: 0, y: 0 } }];
    const vortex: ActiveTarget = { position: { x: 15, y: 15 }, color: 'any', symbol: 'vortex', type: 'vortex' };
    const r = solve(board, blackOnly, vortex, withBlack);
    expect(r.optimal).toBe(true);
    expect(r.solution.every(m => m.robotColor === 'black')).toBe(true);
    const end = replay(blackOnly, r.solution, board);
    expect(end[0].position).toEqual({ x: 15, y: 15 });
  });

  it('solves coloured targets with five robots and still gets the right robot there', () => {
    const target: ActiveTarget = { position: { x: 15, y: 15 }, color: 'red', symbol: 'circle', type: 'colored' };
    const blocked = five.map(r => (r.color === 'blue' ? { ...r, position: { x: 3, y: 3 } } : r));
    const r = solve(board, blocked, target, withBlack);
    expect(r.optimal).toBe(true);
    const end = replay(blocked, r.solution, board);
    expect(end.find(x => x.color === 'red')!.position).toEqual({ x: 15, y: 15 });
  });
});

describe('random setup', () => {
  it('never starts a robot on a target square, black robot included', async () => {
    const { randomizeRobotPositions } = await import('@/engine/sampleData');
    const board = createSampleBoard();
    for (let i = 0; i < 200; i++) {
      const robots = randomizeRobotPositions(board, true);
      expect(robots).toHaveLength(5);
      for (const r of robots) {
        expect(board.targets.some(t => t.x === r.position.x && t.y === r.position.y)).toBe(false);
      }
    }
  });
});
