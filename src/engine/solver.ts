import {
  type Board, type Robot, type ActiveTarget, type Move, type SolverResult,
  type Direction, type RulesProfile, DIRECTIONS,
} from './types';
import { computeSlide, isGoalReached } from './movement';

function encodeState(robots: Robot[]): string {
  return robots.map(r => `${r.position.x},${r.position.y}`).join('|');
}

function hasDirectionChange(moves: Move[]): boolean {
  if (moves.length < 2) return false;
  const targetColor = moves[moves.length - 1].robotColor;
  const targetMoves = moves.filter(m => m.robotColor === targetColor);
  if (targetMoves.length >= 2) return true;
  // Other robots moved before the target robot reached the goal = ricochet pattern
  return moves.length >= 2;
}

export function solve(
  board: Board,
  robots: Robot[],
  target: ActiveTarget,
  rules: RulesProfile,
  maxSearchDepth = 20,
): SolverResult {
  const startTime = performance.now();
  let nodesExplored = 0;
  const cacheHits = 0;

  for (let depthLimit = 1; depthLimit <= maxSearchDepth; depthLimit++) {
    const visited = new Map<string, number>();

    const result = dfs(
      board, robots, target, rules,
      0, depthLimit, [], visited,
    );
    nodesExplored += visited.size;

    if (result) {
      return {
        solution: result,
        nodesExplored,
        cacheHits,
        timeMs: performance.now() - startTime,
        optimal: true,
      };
    }
  }

  return {
    solution: [],
    nodesExplored,
    cacheHits,
    timeMs: performance.now() - startTime,
    optimal: false,
  };
}

function dfs(
  board: Board,
  robots: Robot[],
  target: ActiveTarget,
  rules: RulesProfile,
  depth: number,
  maxDepth: number,
  moves: Move[],
  visited: Map<string, number>,
): Move[] | null {
  if (isGoalReached(robots, target)) {
    if (!rules.requireRicochet || hasDirectionChange(moves)) {
      return moves;
    }
  }

  if (depth >= maxDepth) return null;

  const stateKey = encodeState(robots);
  const prevDepth = visited.get(stateKey);
  if (prevDepth !== undefined && prevDepth <= depth) return null;
  visited.set(stateKey, depth);

  for (let ri = 0; ri < robots.length; ri++) {
    for (const dir of DIRECTIONS) {
      const newPos = computeSlide(board, robots, ri, dir);
      if (newPos.x === robots[ri].position.x && newPos.y === robots[ri].position.y) continue;

      const move: Move = {
        robotColor: robots[ri].color,
        direction: dir as Direction,
        from: { ...robots[ri].position },
        to: newPos,
      };

      const newRobots = robots.map((r, i) =>
        i === ri ? { ...r, position: { ...newPos } } : { ...r, position: { ...r.position } }
      );

      const result = dfs(
        board, newRobots, target, rules,
        depth + 1, maxDepth, [...moves, move], visited,
      );
      if (result) return result;
    }
  }

  return null;
}

export function solveAsync(
  board: Board,
  robots: Robot[],
  target: ActiveTarget,
  rules: RulesProfile,
): Promise<SolverResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(solve(board, robots, target, rules));
    }, 0);
  });
}
