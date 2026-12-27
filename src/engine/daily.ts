import { DEFAULT_TILES } from './defaultTiles';
import { assembleBoard, pickRandomQuadrants } from './boardAssembly';
import { createSampleBoard, pickRandomTarget, randomizeRobotPositions } from './sampleData';
import type { SolveOptions } from './solver';
import type { ActiveTarget, Board, Move, Robot, RulesProfile, SolverResult } from './types';

/**
 * The daily challenge: one puzzle per calendar day, worked out on the device
 * from the date alone, so everyone gets the same one without a server.
 *
 * Anything that changes what a date produces (this file, the default tiles,
 * boardAssembly or the random pickers in sampleData) changes past and future
 * days, and players on different app versions would then see different boards.
 */

/** Fixed for everyone, whatever the player's own settings say. */
export const DAILY_RULES: RulesProfile = {
  includeBlackRobot: true,
  includeDiagonalBarriers: true,
  requireRicochet: false,
};

/** Shortest solution a daily puzzle may have. Shorter ones are over at a glance. */
export const DAILY_MIN_MOVES = 4;
/** Longest one. Keeps it fair to do by hand, and quick to check on a phone. */
export const DAILY_MAX_MOVES = 8;

const MAX_ATTEMPTS = 200;

export interface DailySetup {
  board: Board;
  robots: Robot[];
  target: ActiveTarget;
}

export interface DailyPuzzle extends DailySetup {
  /** The day, as YYYY-MM-DD. */
  day: string;
  /** A shortest solution. */
  solution: Move[];
}

/** The player's own calendar day as YYYY-MM-DD. */
export function dayKey(date: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Repeatable random numbers from a text seed (FNV-1a hash into mulberry32). */
export function seededRandom(seed: string): () => number {
  let a = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 0x01000193);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The nth setup to try for a day. Uses only the built-in sides, never the player's saved ones. */
export function dailyCandidate(day: string, attempt: number): DailySetup {
  const rng = seededRandom(`daily:${day}:${attempt}`);
  const quads = pickRandomQuadrants(DEFAULT_TILES, rng);
  const board = quads ? assembleBoard(quads) : createSampleBoard();
  const robots = randomizeRobotPositions(board, DAILY_RULES.includeBlackRobot, rng);
  return { board, robots, target: pickRandomTarget(board, robots, [], rng) };
}

type Solve = (
  board: Board, robots: Robot[], target: ActiveTarget, rules: RulesProfile, options: SolveOptions,
) => SolverResult | Promise<SolverResult>;

/** The day's puzzle: the first setup whose shortest solution is a sensible length. */
export async function findDailyPuzzle(day: string, solve: Solve): Promise<DailyPuzzle> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const setup = dailyCandidate(day, attempt);
    const result = await solve(setup.board, setup.robots, setup.target, DAILY_RULES, {
      maxDepth: DAILY_MAX_MOVES,
      timeLimitMs: 120_000,
    });
    if (result.optimal) {
      if (result.solution.length >= DAILY_MIN_MOVES) return { day, ...setup, solution: result.solution };
    } else if (result.stopReason !== 'depth-limit' && result.stopReason !== 'no-solution') {
      // Ran out of time or memory. Skipping this setup would give this device a
      // different puzzle from everyone else, so fail instead.
      throw new Error(`Daily puzzle check ended early: ${result.stopReason}`);
    }
  }
  throw new Error(`No daily puzzle found for ${day}`);
}
