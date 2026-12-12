import { describe, it, expect } from 'vitest';
import { createSampleBoard, pickRandomTarget } from '@/engine/sampleData';
import { isGoalReached } from '@/engine/movement';
import { solve } from '@/engine/solver';
import { loadRules } from '@/engine/persistence';
import type { Robot } from '@/engine/types';

describe('target picking', () => {
  it('never flips a target its robot is already sitting on (zero-move round)', () => {
    const board = createSampleBoard();
    const coloured = board.targets.filter(t => t.type === 'colored');
    for (const t of coloured) {
      const robots: Robot[] = [{ color: t.color as Robot['color'], position: { x: t.x, y: t.y } }];
      for (let i = 0; i < 50; i++) {
        expect(isGoalReached(robots, pickRandomTarget(board, robots))).toBe(false);
      }
    }
  });

  it('skips targets already found this game', () => {
    const board = createSampleBoard();
    const keep = board.targets[0];
    const found = board.targets.slice(1).map(t => `${t.x},${t.y}`);
    for (let i = 0; i < 20; i++) {
      expect(pickRandomTarget(board, [], found).position).toEqual({ x: keep.x, y: keep.y });
    }
  });

  it('the app rules count a one-move solve as best', () => {
    const board = createSampleBoard();
    const t = board.targets.find(t => t.type === 'colored')!;
    const rules = loadRules();
    expect(rules.requireRicochet).toBe(false);
    const robots: Robot[] = [{ color: t.color as Robot['color'], position: { x: t.x, y: t.y } }];
    const target = { position: { x: t.x, y: t.y }, color: t.color as 'red', symbol: t.symbol, type: t.type };
    // Move the robot one slide away by sliding it off the target and check the solver comes back in 1
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = t.x + dx, y = t.y + dy;
      if (x < 0 || y < 0 || x > 15 || y > 15) continue;
      robots[0].position = { x, y };
      const res = solve(board, robots, target, rules);
      if (res.solution.length === 1) return;
    }
    throw new Error('no one-move setup found next to the target');
  });
});
