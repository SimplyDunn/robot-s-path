import {
  type Board, type Robot, type ActiveTarget, type Move, type SolverResult,
  type Direction, type RulesProfile,
  NORTH, EAST, SOUTH, WEST, WALL_N, WALL_E, WALL_S, WALL_W,
} from './types';

/**
 * Ricochet Robots solver.
 *
 * Iterative-deepening A* (IDA*) over the robots' positions:
 *  - A lower bound ("how many straight moves would the target robot need if it
 *    could stop anywhere") prunes almost every branch that cannot finish in time.
 *  - A transposition table skips positions already reached in as few moves.
 *  - Non-target robots are interchangeable for that table, which shrinks it a lot.
 *  - Hard time and depth limits, so it always returns (with `stopReason` saying why).
 *
 * It finds the fewest-moves solution when one exists within the limits.
 */

export interface SolveOptions {
  /** Longest solution (in moves) to look for. */
  maxDepth?: number;
  /** Give up after this many milliseconds. */
  timeLimitMs?: number;
}

export const DEFAULT_MAX_DEPTH = 20;
export const DEFAULT_TIME_LIMIT_MS = 15_000;

const SIZE = 16;
const CELLS = SIZE * SIZE;
const DIRS: Direction[] = [NORTH, EAST, SOUTH, WEST];
const STEP = [-SIZE, 1, SIZE, -1];
const UNREACHABLE = 255;
/** Cap on remembered positions, to keep memory sane on phones. */
const MAX_TABLE_SIZE = 2_500_000;

class TimeUp extends Error {}

/** canStep[pos*4+dir] = 1 if a robot can move one cell from pos in dir (walls only). */
function buildStepTable(board: Board): Uint8Array {
  const exitWall = [WALL_N, WALL_E, WALL_S, WALL_W];
  const entryWall = [WALL_S, WALL_W, WALL_N, WALL_E];
  const t = new Uint8Array(CELLS * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const p = y * SIZE + x;
      for (let d = 0; d < 4; d++) {
        if (board.cells[y][x] & exitWall[d]) continue;
        const nx = x + (d === EAST ? 1 : d === WEST ? -1 : 0);
        const ny = y + (d === SOUTH ? 1 : d === NORTH ? -1 : 0);
        if (nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE) continue;
        if (board.cells[ny][nx] & entryWall[d]) continue;
        t[p * 4 + d] = 1;
      }
    }
  }
  return t;
}

/**
 * Fewest straight moves from each cell to the goal if a robot could stop
 * anywhere. Never more than the real number, so it is a safe lower bound.
 */
function buildDistanceTable(canStep: Uint8Array, goal: number): Uint8Array {
  const dist = new Uint8Array(CELLS).fill(UNREACHABLE);
  dist[goal] = 0;
  let frontier = [goal];
  let d = 0;
  while (frontier.length) {
    const next: number[] = [];
    for (const c of frontier) {
      for (let dir = 0; dir < 4; dir++) {
        let p = c;
        while (canStep[p * 4 + dir]) {
          p += STEP[dir];
          if (dist[p] === UNREACHABLE) {
            dist[p] = d + 1;
            next.push(p);
          }
        }
      }
    }
    frontier = next;
    d++;
  }
  return dist;
}

/** Heading after a diagonal: index [0] is "/" and [1] is "\\", by incoming direction N, E, S, W. */
const TURN = [[1, 0, 3, 2], [3, 2, 1, 0]];

/**
 * turnAt[pos] for one robot: 0 = no turn, 1 = "/" and 2 = "\\". Diagonals of the
 * robot's own colour are left out because it passes straight through them.
 */
function buildTurnTable(board: Board, color: string): Uint8Array {
  const t = new Uint8Array(CELLS);
  for (const b of board.barriers ?? []) {
    if (b.color !== color) t[b.y * SIZE + b.x] = b.direction === '/' ? 1 : 2;
  }
  return t;
}

/**
 * Same lower bound as buildDistanceTable, for a board with diagonals: follow
 * each push along its bends, and count every square on the way as reachable
 * in one move.
 */
function buildBentDistanceTable(canStep: Uint8Array, turnAt: Uint8Array, goal: number): Uint8Array {
  // reach[q] lists the squares p from which one push passes through q.
  const reach: number[][] = Array.from({ length: CELLS }, () => []);
  for (let start = 0; start < CELLS; start++) {
    for (let d0 = 0; d0 < 4; d0++) {
      let p = start;
      let dir = d0;
      for (let steps = 0; steps < CELLS && canStep[p * 4 + dir]; steps++) {
        p += STEP[dir];
        reach[p].push(start);
        if (turnAt[p]) dir = TURN[turnAt[p] - 1][dir];
      }
    }
  }
  const dist = new Uint8Array(CELLS).fill(UNREACHABLE);
  dist[goal] = 0;
  let frontier = [goal];
  let d = 0;
  while (frontier.length) {
    const next: number[] = [];
    for (const c of frontier) {
      for (const p of reach[c]) {
        if (dist[p] === UNREACHABLE) { dist[p] = d + 1; next.push(p); }
      }
    }
    frontier = next;
    d++;
  }
  return dist;
}

export function solve(
  board: Board,
  robots: Robot[],
  target: ActiveTarget,
  rules: RulesProfile,
  options: SolveOptions = {},
): SolverResult {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const timeLimitMs = options.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  const startTime = performance.now();
  const n = robots.length;
  const goal = target.position.y * SIZE + target.position.x;
  const anyRobot = target.type === 'vortex' || target.color === 'any';
  const targetIndex = anyRobot ? -1 : robots.findIndex(r => r.color === target.color);
  const minMoves = rules.requireRicochet ? 2 : 1;

  let nodesExplored = 0;
  let cacheHits = 0;

  const finish = (
    solution: Move[],
    stopReason: NonNullable<SolverResult['stopReason']>,
    searchedDepth: number,
  ): SolverResult => ({
    solution,
    nodesExplored,
    cacheHits,
    timeMs: performance.now() - startTime,
    optimal: stopReason === 'solved',
    stopReason,
    searchedDepth,
  });

  if (n === 0 || (!anyRobot && targetIndex < 0)) return finish([], 'no-solution', 0);

  const canStep = buildStepTable(board);
  // With diagonals on the board each robot bends differently (its own colour
  // lets it through), so each gets its own turn and distance tables.
  const hasDiagonals = (board.barriers?.length ?? 0) > 0;
  const turns = robots.map(r => buildTurnTable(board, r.color));
  const straight = hasDiagonals ? null : buildDistanceTable(canStep, goal);
  const dists = robots.map((_, i) => straight ?? buildBentDistanceTable(canStep, turns[i], goal));
  const pos = new Int32Array(n);
  robots.forEach((r, i) => { pos[i] = r.position.y * SIZE + r.position.x; });

  const lowerBound = (depth: number): number => {
    let h: number;
    if (anyRobot) {
      h = UNREACHABLE;
      for (let i = 0; i < n; i++) if (dists[i][pos[i]] < h) h = dists[i][pos[i]];
    } else {
      h = dists[targetIndex][pos[targetIndex]];
    }
    if (h === UNREACHABLE) return Infinity;
    return Math.max(h, minMoves - depth);
  };

  const isGoal = (depth: number): boolean => {
    if (depth < minMoves) return false;
    if (anyRobot) {
      for (let i = 0; i < n; i++) if (pos[i] === goal) return true;
      return false;
    }
    return pos[targetIndex] === goal;
  };

  // Key for the transposition table: target robot first, the others sorted
  // (they are interchangeable for reaching this target). 8 bits per robot.
  const others = new Int32Array(n);
  const stateKey = (): number => {
    let k = 0;
    let m = 0;
    for (let i = 0; i < n; i++) if (i !== targetIndex) others[m++] = pos[i];
    // insertion sort, n <= 5. Skipped with diagonals: there the colours differ in how they move.
    for (let i = 1; !hasDiagonals && i < m; i++) {
      const v = others[i];
      let j = i - 1;
      while (j >= 0 && others[j] > v) { others[j + 1] = others[j]; j--; }
      others[j + 1] = v;
    }
    if (targetIndex >= 0) k = pos[targetIndex];
    for (let i = 0; i < m; i++) k = k * 256 + others[i];
    return k;
  };

  const slide = (ri: number, dir: number): number => {
    let p = pos[ri];
    const turnAt = turns[ri];
    for (let steps = 0; steps < CELLS && canStep[p * 4 + dir]; steps++) {
      const np = p + STEP[dir];
      let blocked = false;
      for (let j = 0; j < n; j++) if (j !== ri && pos[j] === np) { blocked = true; break; }
      if (blocked) break;
      p = np;
      if (turnAt[p]) dir = TURN[turnAt[p] - 1][dir];
    }
    return p;
  };

  // Try the target robot first: it is usually the one that needs to move.
  const order: number[] = [];
  if (targetIndex >= 0) order.push(targetIndex);
  for (let i = 0; i < n; i++) if (i !== targetIndex) order.push(i);

  const path: { ri: number; dir: number; from: number; to: number }[] = [];
  let table = new Map<number, number>();

  const search = (depth: number, bound: number): boolean => {
    nodesExplored++;
    if ((nodesExplored & 4095) === 0 && performance.now() - startTime > timeLimitMs) {
      throw new TimeUp();
    }
    if (isGoal(depth)) return true;
    if (depth + lowerBound(depth) > bound) return false;

    const key = stateKey();
    const seen = table.get(key);
    if (seen !== undefined && seen <= depth) { cacheHits++; return false; }
    if (seen !== undefined || table.size < MAX_TABLE_SIZE) table.set(key, depth);

    for (const ri of order) {
      for (let dir = 0; dir < 4; dir++) {
        const from = pos[ri];
        const to = slide(ri, dir);
        if (to === from) continue;
        pos[ri] = to;
        path.push({ ri, dir, from, to });
        if (search(depth + 1, bound)) return true;
        path.pop();
        pos[ri] = from;
      }
    }
    return false;
  };

  const first = lowerBound(0);
  if (first === Infinity) return finish([], 'no-solution', maxDepth);

  let searchedDepth = Math.max(0, first - 1);
  try {
    for (let bound = first; bound <= maxDepth; bound++) {
      table = new Map();
      if (search(0, bound)) {
        const solution: Move[] = path.map(m => ({
          robotColor: robots[m.ri].color,
          direction: DIRS[m.dir],
          from: { x: m.from % SIZE, y: Math.floor(m.from / SIZE) },
          to: { x: m.to % SIZE, y: Math.floor(m.to / SIZE) },
        }));
        return finish(solution, 'solved', bound);
      }
      searchedDepth = bound;
    }
  } catch (e) {
    if (e instanceof TimeUp) return finish([], 'time-limit', searchedDepth);
    throw e;
  }
  return finish([], 'depth-limit', searchedDepth);
}

/** Plain-language summary of a solver result, for showing to players. */
export function describeResult(r: SolverResult): string {
  if (r.optimal) return `Best path: ${r.solution.length} moves`;
  switch (r.stopReason) {
    case 'time-limit':
      return r.searchedDepth
        ? `Gave up after ${Math.round(r.timeMs / 1000)}s: no solution in ${r.searchedDepth} moves or fewer`
        : `Gave up after ${Math.round(r.timeMs / 1000)}s without finding a solution`;
    case 'depth-limit':
      return `No solution in ${r.searchedDepth} moves or fewer`;
    default:
      return 'This target cannot be reached from here';
  }
}

/**
 * Solve without freezing the page: runs in a background worker when the
 * browser supports it, otherwise on the main thread after the UI repaints.
 */
export function solveAsync(
  board: Board,
  robots: Robot[],
  target: ActiveTarget,
  rules: RulesProfile,
  options: SolveOptions = {},
): Promise<SolverResult> {
  const runHere = () =>
    new Promise<SolverResult>(resolve => {
      setTimeout(() => resolve(solve(board, robots, target, rules, options)), 0);
    });

  if (typeof Worker === 'undefined') return runHere();

  let worker: Worker;
  try {
    worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return runHere();
  }

  const timeLimitMs = options.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  return new Promise<SolverResult>(resolve => {
    let done = false;
    const end = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      worker.terminate();
      fn();
    };
    // Safety net in case the worker never answers.
    const watchdog = setTimeout(() => end(() => resolve({
      solution: [], nodesExplored: 0, cacheHits: 0, timeMs: timeLimitMs,
      optimal: false, stopReason: 'time-limit', searchedDepth: 0,
    })), timeLimitMs + 5000);
    worker.onmessage = (e: MessageEvent<SolverResult>) => end(() => resolve(e.data));
    worker.onerror = () => end(() => { runHere().then(resolve); });
    worker.postMessage({ board, robots, target, rules, options });
  });
}
