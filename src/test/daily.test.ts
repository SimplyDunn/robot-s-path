import { describe, it, expect, beforeEach } from 'vitest';
import { DAILY_MAX_MOVES, DAILY_MIN_MOVES, dailyCandidate, dayKey, findDailyPuzzle } from '@/engine/daily';
import { applyMove, isGoalReached } from '@/engine/movement';
import { loadDailyResult, saveDailyResult, saveTileLibrary } from '@/engine/persistence';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { solve } from '@/engine/solver';

describe('daily challenge', () => {
  beforeEach(() => localStorage.clear());

  it('gives the same puzzle for the same day, whatever the player has saved', async () => {
    const first = await findDailyPuzzle('2027-01-01', solve);
    localStorage.setItem('rr_settings', JSON.stringify({ includeBlackRobot: false }));
    saveTileLibrary([{ ...DEFAULT_TILES[0], id: 'mine', pieceId: 'mine' }]);
    const second = await findDailyPuzzle('2027-01-01', solve);
    expect(second).toEqual(first);
  });

  // If this fails, players on different app versions would see different boards
  // on the same day. Only update it when that is intended.
  it('keeps producing the known puzzle for a fixed day', async () => {
    const p = await findDailyPuzzle('2027-01-01', solve);
    expect({ robots: p.robots, target: p.target, moves: p.solution.length }).toMatchInlineSnapshot(`
      {
        "moves": 5,
        "robots": [
          {
            "color": "red",
            "position": {
              "x": 4,
              "y": 8,
            },
          },
          {
            "color": "blue",
            "position": {
              "x": 14,
              "y": 14,
            },
          },
          {
            "color": "green",
            "position": {
              "x": 15,
              "y": 14,
            },
          },
          {
            "color": "yellow",
            "position": {
              "x": 15,
              "y": 3,
            },
          },
          {
            "color": "black",
            "position": {
              "x": 11,
              "y": 0,
            },
          },
        ],
        "target": {
          "color": "red",
          "position": {
            "x": 5,
            "y": 14,
          },
          "symbol": "diamond",
          "type": "colored",
        },
      }
    `);
  });

  it('gives different puzzles on different days', () => {
    const seen = new Set(Array.from({ length: 31 }, (_, i) =>
      JSON.stringify(dailyCandidate(dayKey(new Date(2027, 0, i + 1)), 0))));
    expect(seen.size).toBe(31);
  });

  it('is always solvable in a sensible number of moves', async () => {
    for (let i = 1; i <= 60; i++) {
      const p = await findDailyPuzzle(dayKey(new Date(2027, 0, i)), solve);
      expect(p.robots).toHaveLength(5);
      expect(isGoalReached(p.robots, p.target)).toBe(false);
      expect(p.solution.length).toBeGreaterThanOrEqual(DAILY_MIN_MOVES);
      expect(p.solution.length).toBeLessThanOrEqual(DAILY_MAX_MOVES);
      let robots = p.robots;
      for (const m of p.solution) {
        robots = applyMove(p.board, robots, robots.findIndex(r => r.color === m.robotColor), m.direction).newRobots;
      }
      expect(isGoalReached(robots, p.target)).toBe(true);
    }
  }, 60_000);

  it('fails rather than swapping in another puzzle when a check is cut short', async () => {
    await expect(findDailyPuzzle('2027-01-01', () => ({
      solution: [], nodesExplored: 0, cacheHits: 0, timeMs: 0, optimal: false, stopReason: 'time-limit',
    }))).rejects.toThrow('time-limit');
  });

  it("uses the player's local calendar day", () => {
    expect(dayKey(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
    expect(dayKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });

  it('remembers each day separately and survives broken storage', () => {
    saveDailyResult('2027-01-01', { best: 6, revealed: false });
    saveDailyResult('2027-01-02', { best: null, revealed: true });
    expect(loadDailyResult('2027-01-01')).toEqual({ best: 6, revealed: false });
    expect(loadDailyResult('2027-01-02')).toEqual({ best: null, revealed: true });
    expect(loadDailyResult('2027-01-03')).toEqual({ best: null, revealed: false });
    localStorage.setItem('rr_daily', '{oops');
    expect(loadDailyResult('2027-01-01')).toEqual({ best: null, revealed: false });
  });
});
