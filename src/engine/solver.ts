import {
  type Board, type Robot, type ActiveTarget, type Move, type SolverResult,
  type Direction, type RulesProfile,
  NORTH, EAST, SOUTH, WEST, WALL_N, WALL_E, WALL_S, WALL_W,
} from './types';

/**
 * Ricochet Robots solver. Two phases, both exact:
 *
 * 1. Iterative-deepening A* (IDA*) over the robots' positions, for up to
 *    `quickPhaseMs`. Nearly every real puzzle is solved here in milliseconds:
 *  - A lower bound ("how many straight moves would the target robot need if it
 *    could stop anywhere") prunes almost every branch that cannot finish in time.
 *  - A transposition table skips positions already reached in as few moves.
 *  - Non-target robots are interchangeable for that table, which shrinks it a lot.
 * 2. For the rare deep puzzle (20+ moves), a breadth-first search that stores
 *    each position once in a compact table (see breadthFirst). IDA* would redo
 *    most of its work at every extra move; this does not.
 *
 * Hard time, depth and memory limits mean it always returns, with `stopReason`
 * saying why. It only ever returns a solution it has proved to be the shortest.
 */

export interface SolveOptions {
  /** Longest solution (in moves) to look for. */
  maxDepth?: number;
  /** Give up after this many milliseconds. */
  timeLimitMs?: number;
  /** Time for the quick first phase before switching to the deep search. */
  quickPhaseMs?: number;
  /** Most positions the deep search may remember (hash table slots, 5 or 6 bytes each). */
  maxTableSlots?: number;
  /** Called during a long search each time every solution up to this many moves has been ruled out. */
  onProgress?: (searchedDepth: number) => void;
}

export const DEFAULT_MAX_DEPTH = 30;
/** Most puzzles finish in well under a second; this is for the rare very deep ones. */
export const DEFAULT_TIME_LIMIT_MS = 90_000;
export const DEFAULT_QUICK_PHASE_MS = 1_500;
/** 2^24 slots, about 100 MB at most: room for about 11 million positions. */
export const DEFAULT_MAX_TABLE_SLOTS = 1 << 24;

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
  const quickPhaseMs = options.quickPhaseMs ?? DEFAULT_QUICK_PHASE_MS;
  let reported = 0;
  const report = (d: number) => { if (d > reported) { reported = d; options.onProgress?.(d); } };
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
    if ((nodesExplored & 4095) === 0 && performance.now() - startTime > idaEnd) {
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
  // Phase 1: IDA* finds short and medium solutions fast with almost no memory.
  const idaEnd = Math.min(timeLimitMs, quickPhaseMs);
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
      report(bound);
    }
  } catch (e) {
    if (!(e instanceof TimeUp)) throw e;
    if (idaEnd >= timeLimitMs) return finish([], 'time-limit', searchedDepth);
  }
  if (searchedDepth >= maxDepth) return finish([], 'depth-limit', searchedDepth);
  table = new Map();

  // Phase 2: deep puzzles. IDA* repeats work at every new depth, so switch to a
  // breadth-first search that remembers every position once, in compact arrays.
  for (let i = 0; i < n; i++) pos[i] = robots[i].position.y * SIZE + robots[i].position.x;
  const deep = breadthFirst({
    n, pos, targetIndex, anyRobot, goal, minMoves, maxDepth, hasDiagonals, canStep, turns, dists,
    deadline: startTime + timeLimitMs, maxSlots: options.maxTableSlots ?? DEFAULT_MAX_TABLE_SLOTS,
    onLevel: report,
  });
  nodesExplored += deep.nodes;
  if (deep.moves) {
    const solution: Move[] = deep.moves.map(m => ({
      robotColor: robots[m.ri].color,
      direction: DIRS[m.dir],
      from: { x: m.from % SIZE, y: Math.floor(m.from / SIZE) },
      to: { x: m.to % SIZE, y: Math.floor(m.to / SIZE) },
    }));
    return finish(solution, 'solved', solution.length);
  }
  return finish([], deep.stop, Math.max(searchedDepth, deep.searchedDepth));
}

interface DeepInput {
  n: number;
  pos: Int32Array;
  targetIndex: number;
  anyRobot: boolean;
  goal: number;
  minMoves: number;
  maxDepth: number;
  hasDiagonals: boolean;
  canStep: Uint8Array;
  turns: Uint8Array[];
  dists: Uint8Array[];
  deadline: number;
  maxSlots: number;
  onLevel?: (searchedDepth: number) => void;
}

interface DeepOutput {
  moves: { ri: number; dir: number; from: number; to: number }[] | null;
  stop: 'no-solution' | 'depth-limit' | 'time-limit' | 'memory-limit';
  searchedDepth: number;
  nodes: number;
}

/**
 * Breadth-first search, one move count at a time, so the first solution found
 * is a shortest one. Each position is stored once as up to 40 bits (8 per
 * robot) in an open-addressing hash table, plus the move count it was first
 * reached in. That is about 6 bytes a position, so millions fit on a phone.
 *
 * Positions are stored in a "canonical" robot order: the target robot first,
 * then the others sorted by square (they are interchangeable blockers), which
 * makes the table several times smaller. The real moves are rebuilt at the end.
 */
function breadthFirst(inp: DeepInput): DeepOutput {
  const { n, targetIndex, anyRobot, goal, minMoves, maxDepth, hasDiagonals, canStep, turns, dists, deadline, maxSlots, onLevel } = inp;
  let nodes = 0;

  // Slot s of a canonical position holds robot slotRobot[s] (only meaningful
  // when robots are not sorted, that is when diagonals make colours differ).
  const slotRobot: number[] = [];
  if (targetIndex >= 0) slotRobot.push(targetIndex);
  for (let i = 0; i < n; i++) if (i !== targetIndex) slotRobot.push(i);
  const sortFrom = hasDiagonals ? n : targetIndex >= 0 ? 1 : 0;
  const slotTurns = slotRobot.map(r => turns[r]);
  const slotDist = slotRobot.map(r => dists[r]);

  const cur = new Int32Array(n);
  const tmp = new Int32Array(n);
  let keyHi = 0;
  let keyLo = 0;
  /** Sorts the interchangeable part of `c` in place and sets keyHi/keyLo. */
  const canon = (c: Int32Array) => {
    for (let i = sortFrom + 1; i < n; i++) {
      const v = c[i];
      let j = i - 1;
      while (j >= sortFrom && c[j] > v) { c[j + 1] = c[j]; j--; }
      c[j + 1] = v;
    }
    // Last four robots in the low 32 bits, a fifth one (if any) in the high byte.
    keyHi = n > 4 ? c[0] : 0;
    let lo = 0;
    for (let i = n > 4 ? 1 : 0; i < n; i++) lo = (lo << 8) | c[i];
    keyLo = lo >>> 0;
  };
  const unpack = (hi: number, lo: number, c: Int32Array) => {
    for (let i = n - 1; i >= (n > 4 ? 1 : 0); i--) { c[i] = lo & 255; lo >>>= 8; }
    if (n > 4) c[0] = hi;
  };

  // --- hash table: key (hi byte + lo 32 bits) and the move count it was first reached in ---
  // With four robots or fewer the whole key fits in 32 bits. All-ones can never
  // be a key (it would need robots sharing a square), so it marks an empty slot,
  // which lets a lookup touch only one array until it finds a match.
  const wide = n > 4;
  const EMPTY = 0xffffffff;
  let capBits = 20;
  let cap = 1 << capBits;
  let tLo = new Uint32Array(cap).fill(EMPTY);
  let tHi = new Uint8Array(wide ? cap : 0);
  let tDep = new Uint8Array(cap);
  let count = 0;
  // Fibonacci hashing: the slot is the top bits of the product, so positions
  // sorted by hash are also sorted by slot, whatever the table size.
  const hash = (hi: number, lo: number) => Math.imul(lo ^ Math.imul(hi, 0x27d4eb2f), 0x9e3779b1) >>> 0;
  /** Move count stored for the key, or -1. */
  const lookup = (hi: number, lo: number): number => {
    const mask = cap - 1;
    let i = hash(hi, lo) >>> (32 - capBits);
    for (let k = tLo[i]; k !== EMPTY; k = tLo[i]) {
      if (k === lo && (!wide || tHi[i] === hi)) return tDep[i];
      i = (i + 1) & mask;
    }
    return -1;
  };
  /** Adds the key if new; returns false when it was already there. */
  const insert = (hi: number, lo: number, d: number, h = hash(hi, lo)): boolean => {
    const mask = cap - 1;
    let i = h >>> (32 - capBits);
    for (let k = tLo[i]; k !== EMPTY; k = tLo[i]) {
      if (k === lo && (!wide || tHi[i] === hi)) return false;
      i = (i + 1) & mask;
    }
    tLo[i] = lo; if (wide) tHi[i] = hi; tDep[i] = d;
    count++;
    return true;
  };
  /** Doubles the table; false when that would pass the memory cap. */
  const grow = (): boolean => {
    if (cap * 2 > maxSlots) return false;
    const oLo = tLo, oHi = tHi, oDep = tDep, oCap = cap;
    capBits++;
    cap *= 2;
    tLo = new Uint32Array(cap).fill(EMPTY); tHi = new Uint8Array(wide ? cap : 0); tDep = new Uint8Array(cap);
    count = 0;
    for (let i = 0; i < oCap; i++) if (oLo[i] !== EMPTY) insert(wide ? oHi[i] : 0, oLo[i], oDep[i]);
    return true;
  };

  const isGoal = (c: Int32Array): boolean => {
    if (!anyRobot) return c[0] === goal;
    for (let i = 0; i < n; i++) if (c[i] === goal) return true;
    return false;
  };
  const lowerBound = (c: Int32Array): number => {
    if (!anyRobot) return slotDist[0][c[0]];
    let h = UNREACHABLE;
    for (let i = 0; i < n; i++) if (slotDist[i][c[i]] < h) h = slotDist[i][c[i]];
    return h;
  };
  /** Where robot slot s ends up sliding in dir from `from`, with others as in c. */
  const slideFrom = (c: Int32Array, s: number, from: number, dir: number): number => {
    let p = from;
    const turnAt = slotTurns[s];
    for (let steps = 0; steps < CELLS && canStep[p * 4 + dir]; steps++) {
      const np = p + STEP[dir];
      let blocked = false;
      for (let j = 0; j < n; j++) if (j !== s && c[j] === np) { blocked = true; break; }
      if (blocked) break;
      p = np;
      if (turnAt[p]) dir = TURN[turnAt[p] - 1][dir];
    }
    return p;
  };

  // Without diagonals a slide is "go to the wall, unless a robot is in the way",
  // so precompute where each slide hits the wall.
  const wallStop = new Int32Array(CELLS * 4);
  for (let p = 0; p < CELLS; p++) {
    for (let dir = 0; dir < 4; dir++) {
      let q = p;
      while (canStep[q * 4 + dir]) q += STEP[dir];
      wallStop[p * 4 + dir] = q;
    }
  }
  const slide = hasDiagonals ? slideFrom : (c: Int32Array, s: number, from: number, dir: number): number => {
    let stop = wallStop[from * 4 + dir];
    if (stop === from) return from;
    const fx = from & 15, fy = from >> 4;
    for (let j = 0; j < n; j++) {
      if (j === s) continue;
      const r = c[j];
      switch (dir) {
        case 0: if ((r & 15) === fx && r < from && r >= stop) stop = r + SIZE; break;
        case 1: if ((r >> 4) === fy && r > from && r <= stop) stop = r - 1; break;
        case 2: if ((r & 15) === fx && r > from && r <= stop) stop = r - SIZE; break;
        default: if ((r >> 4) === fy && r < from && r >= stop) stop = r + 1; break;
      }
    }
    return stop;
  };
  // throughGoal[p] has bit dir set when a slide from p in dir, walls only,
  // passes over or ends on the goal. Robots can only shorten a slide, so a
  // robot can finish in one move only along those directions, and only a
  // robot on such a line can be helped to finish by another robot's move.
  const throughGoal = new Uint8Array(CELLS);
  for (let p = 0; p < CELLS; p++) {
    if (hasDiagonals) { throughGoal[p] = 15; continue; }
    for (let dir = 0; dir < 4; dir++) {
      let q = p;
      while (q !== goal && canStep[q * 4 + dir]) q += STEP[dir];
      if (q === goal && p !== goal) throughGoal[p] |= 1 << dir;
    }
  }
  const winners = anyRobot ? n : 1;
  // Can a robot that may win reach the goal in one more move?
  const oneAway = (c: Int32Array): number => {
    for (let s = 0; s < winners; s++) {
      const lines = throughGoal[c[s]];
      if (!lines) continue;
      for (let dir = 0; dir < 4; dir++) {
        if ((lines >> dir) & 1 && slide(c, s, c[s], dir) === goal) return s * 4 + dir;
      }
    }
    return -1;
  };

  // Start position.
  for (let s = 0; s < n; s++) cur[s] = inp.pos[slotRobot[s]];
  canon(cur);
  insert(keyHi, keyLo, 0);
  let frontHi = new Uint8Array(wide ? 1024 : 0);
  let frontLo = new Uint32Array(1024);
  if (wide) frontHi[0] = keyHi;
  frontLo[0] = keyLo;
  let frontLen = 1;

  // found: a stored position plus the last one or two moves (by canonical slot).
  let found: { hi: number; lo: number; depth: number; tail: number[] } | null = null;
  let stop: DeepOutput['stop'] = 'depth-limit';
  let searchedDepth = 0;
  const child = new Int32Array(n);
  /** A first move (s*4+dir) after which oneAway succeeds, or -1. Leaves that position in `child`. */
  const twoAway = (c: Int32Array): number => {
    // A helper's move matters only if a winner is already lined up with the goal.
    let lined = false;
    for (let s = 0; s < winners; s++) if (throughGoal[c[s]]) lined = true;
    for (let s = 0; s < (lined ? n : winners); s++) {
      for (let dir = 0; dir < 4; dir++) {
        const to = slide(c, s, c[s], dir);
        if (to === c[s]) continue;
        for (let i = 0; i < n; i++) child[i] = c[i];
        child[s] = to;
        const m = oneAway(child);
        if (m >= 0) return (s * 4 + dir) * 16 + m;
      }
    }
    return -1;
  };

  const BATCH = 1 << 20;
  const BUCKET_BITS = 14;
  const BUCKETS = 1 << BUCKET_BITS;
  const bucketCount = new Int32Array(BUCKETS + 1);
  const bLo = new Uint32Array(BATCH), bHash = new Uint32Array(BATCH), bHi = new Uint8Array(wide ? BATCH : 0);
  const sLo = new Uint32Array(BATCH), sHash = new Uint32Array(BATCH), sHi = new Uint8Array(wide ? BATCH : 0);

  let checkedTwo = false;
  outer:
  for (let depth = 0; ; depth++) {
    // The last move is always the winning robot's, so a position can be checked
    // for a one- or two-move finish without storing what comes after it. That
    // way the two biggest levels of the search never need to be remembered.
    // (Positions one move from the finish were already covered by the
    // previous level's two-move check.)
    const checkOne = depth + 1 >= minMoves && depth + 1 <= maxDepth && !checkedTwo;
    const checkTwo = depth + 2 >= minMoves && depth + 2 <= maxDepth;
    for (let f = 0; f < frontLen; f++) {
      if ((++nodes & 1023) === 0 && performance.now() > deadline) { stop = 'time-limit'; break outer; }
      unpack(wide ? frontHi[f] : 0, frontLo[f], cur);
      const m1 = checkOne ? oneAway(cur) : -1;
      if (m1 >= 0) { found = { hi: wide ? frontHi[f] : 0, lo: frontLo[f], depth, tail: [m1] }; break outer; }
    }
    if (checkTwo) {
      for (let f = 0; f < frontLen; f++) {
        if ((++nodes & 1023) === 0 && performance.now() > deadline) { stop = 'time-limit'; break outer; }
        unpack(wide ? frontHi[f] : 0, frontLo[f], cur);
        const m2 = twoAway(cur);
        if (m2 >= 0) { found = { hi: wide ? frontHi[f] : 0, lo: frontLo[f], depth, tail: [m2 >> 4, m2 & 15] }; break outer; }
      }
    }
    checkedTwo = checkTwo;
    searchedDepth = Math.min(depth + 2, maxDepth);
    onLevel?.(searchedDepth);
    if (depth + 3 > maxDepth) { stop = 'depth-limit'; break; }

    // Build the next level. New positions are collected in batches and sorted
    // by hash before going into the table, so the table is visited in order
    // instead of at random: several times faster on a big table.
    let nextHi = wide ? new Uint8Array(Math.max(1024, frontLen * 2)) : frontHi;
    let nextLo = new Uint32Array(Math.max(1024, frontLen * 2));
    let nextLen = 0;
    let pruned = false;
    let full = false;
    let batchLen = 0;
    const flush = () => {
      // Counting sort by the top BUCKET_BITS bits of the hash.
      bucketCount.fill(0);
      for (let i = 0; i < batchLen; i++) bucketCount[(bHash[i] >>> (32 - BUCKET_BITS)) + 1]++;
      for (let i = 1; i <= BUCKETS; i++) bucketCount[i] += bucketCount[i - 1];
      for (let i = 0; i < batchLen; i++) {
        const j = bucketCount[bHash[i] >>> (32 - BUCKET_BITS)]++;
        sHash[j] = bHash[i]; sLo[j] = bLo[i]; if (wide) sHi[j] = bHi[i];
      }
      for (let i = 0; i < batchLen; i++) {
        const hi = wide ? sHi[i] : 0;
        if (!insert(hi, sLo[i], depth + 1, sHash[i])) continue;
        // Keep the table at most 3/4 full (9/10 once it cannot grow any more).
        if (count * 4 > cap * 3 && !grow() && count * 10 > cap * 9) { full = true; return; }
        if (nextLen === nextLo.length) {
          if (wide) { const h2 = new Uint8Array(nextLen * 2); h2.set(nextHi); nextHi = h2; }
          const l2 = new Uint32Array(nextLen * 2); l2.set(nextLo); nextLo = l2;
        }
        if (wide) nextHi[nextLen] = hi;
        nextLo[nextLen++] = sLo[i];
      }
      batchLen = 0;
    };
    for (let f = 0; f < frontLen; f++) {
      if ((++nodes & 1023) === 0 && performance.now() > deadline) { stop = 'time-limit'; break outer; }
      unpack(wide ? frontHi[f] : 0, frontLo[f], cur);
      for (let s = 0; s < n; s++) {
        for (let dir = 0; dir < 4; dir++) {
          const from = cur[s];
          const to = slide(cur, s, from, dir);
          if (to === from) continue;
          for (let i = 0; i < n; i++) tmp[i] = cur[i];
          tmp[s] = to;
          // Nothing can be finished from here within the limit.
          if (depth + 1 + lowerBound(tmp) > maxDepth) { pruned = true; continue; }
          canon(tmp);
          bLo[batchLen] = keyLo; if (wide) bHi[batchLen] = keyHi;
          bHash[batchLen++] = hash(keyHi, keyLo);
        }
      }
      if (batchLen > BATCH - 4 * n) {
        flush();
        if (full) { stop = 'memory-limit'; break outer; }
      }
    }
    flush();
    if (full) { stop = 'memory-limit'; break outer; }
    if (nextLen === 0) { stop = pruned ? 'depth-limit' : 'no-solution'; break; }
    frontHi = nextHi; frontLo = nextLo; frontLen = nextLen;
  }

  if (!found) return { moves: null, stop, searchedDepth, nodes };

  // --- Rebuild the path, walking backwards through the stored levels. ---
  // chain[k] is the canonical position after k moves.
  const total = found.depth + found.tail.length;
  const chain: Int32Array[] = [];
  let at = new Int32Array(n);
  unpack(found.hi, found.lo, at);
  chain[found.depth] = at;
  if (found.tail.length === 2) {
    const s0 = found.tail[0] >> 2, d0 = found.tail[0] & 3;
    const after = Int32Array.from(at);
    after[s0] = slide(at, s0, at[s0], d0);
    canon(after);
    chain[found.depth + 1] = after;
  }
  const prev = new Int32Array(n);
  for (let k = found.depth; k > 0; k--) {
    let next: Int32Array | null = null;
    // Some robot slid in one move to where it now stands: try every square it
    // could have come from.
    search:
    for (let s = 0; s < n; s++) {
      const q = at[s];
      for (let p = 0; p < CELLS; p++) {
        if (p === q) continue;
        let occupied = false;
        for (let j = 0; j < n; j++) if (at[j] === p) { occupied = true; break; }
        if (occupied) continue;
        for (let dir = 0; dir < 4; dir++) {
          if (slideFrom(at, s, p, dir) !== q) continue;
          for (let i = 0; i < n; i++) prev[i] = at[i];
          prev[s] = p;
          canon(prev);
          if (lookup(keyHi, keyLo) === k - 1) { next = Int32Array.from(prev); break search; }
        }
      }
    }
    if (!next) throw new Error('solver: could not rebuild the path');
    chain[k - 1] = next;
    at = next;
  }

  // Replay with the real robots, matching each canonical step.
  const real = Int32Array.from(inp.pos);
  const moves: DeepOutput['moves'] = [];
  const view = new Int32Array(n);
  const robotSlide = (ri: number, dir: number): number => {
    // Same slide as in the search, on real robot positions.
    let p = real[ri];
    const turnAt = turns[ri];
    for (let steps = 0; steps < CELLS && canStep[p * 4 + dir]; steps++) {
      const np = p + STEP[dir];
      let blocked = false;
      for (let j = 0; j < n; j++) if (j !== ri && real[j] === np) { blocked = true; break; }
      if (blocked) break;
      p = np;
      if (turnAt[p]) dir = TURN[turnAt[p] - 1][dir];
    }
    return p;
  };
  const sameAs = (c: Int32Array): boolean => {
    for (let s = 0; s < n; s++) view[s] = real[slotRobot[s]];
    canon(view);
    const h = keyHi, l = keyLo;
    for (let i = 0; i < n; i++) view[i] = c[i];
    canon(view);
    return h === keyHi && l === keyLo;
  };
  for (let k = 1; k <= total; k++) {
    let done = false;
    for (let ri = 0; ri < n && !done; ri++) {
      for (let dir = 0; dir < 4 && !done; dir++) {
        const from = real[ri];
        const to = robotSlide(ri, dir);
        if (to === from) continue;
        real[ri] = to;
        const ok = k < total
          ? sameAs(chain[k])
          : anyRobot ? to === goal : ri === targetIndex && to === goal;
        if (ok) { moves.push({ ri, dir, from, to }); done = true; } else real[ri] = from;
      }
    }
    if (!done) throw new Error('solver: could not replay the path');
  }
  return { moves, stop: 'no-solution', searchedDepth: total, nodes };
}

/** Plain-language summary of a solver result, for showing to players. */
export function describeResult(r: SolverResult): string {
  if (r.optimal) return `Best path: ${r.solution.length} moves`;
  switch (r.stopReason) {
    case 'time-limit':
      return r.searchedDepth
        ? `Gave up after ${Math.round(r.timeMs / 1000)}s: no solution in ${r.searchedDepth} moves or fewer`
        : `Gave up after ${Math.round(r.timeMs / 1000)}s without finding a solution`;
    case 'stopped':
      return r.searchedDepth
        ? `Stopped: no solution in ${r.searchedDepth} moves or fewer`
        : 'Stopped';
    case 'memory-limit':
      return r.searchedDepth
        ? `Too big to finish on this device: no solution in ${r.searchedDepth} moves or fewer`
        : 'Too big to finish on this device';
    case 'depth-limit':
      return `No solution in ${r.searchedDepth} moves or fewer`;
    default:
      return 'This target cannot be reached from here';
  }
}

export interface SolveControl {
  /** Called during a long search with the move count ruled out so far. */
  onProgress?: (searchedDepth: number) => void;
  /** Aborting stops the search; the result then has stopReason 'stopped'. */
  signal?: AbortSignal;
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
  control: SolveControl = {},
): Promise<SolverResult> {
  const { onProgress, signal } = control;
  const stopped = (searchedDepth: number, timeMs: number): SolverResult => ({
    solution: [], nodesExplored: 0, cacheHits: 0, timeMs,
    optimal: false, stopReason: 'stopped', searchedDepth,
  });
  const runHere = () =>
    new Promise<SolverResult>(resolve => {
      setTimeout(() => resolve(signal?.aborted ? stopped(0, 0) : solve(board, robots, target, rules, options)), 0);
    });
  if (signal?.aborted) return Promise.resolve(stopped(0, 0));

  if (typeof Worker === 'undefined') return runHere();

  let worker: Worker;
  try {
    worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return runHere();
  }

  const timeLimitMs = options.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  const started = performance.now();
  let progress = 0;
  return new Promise<SolverResult>(resolve => {
    let done = false;
    const end = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      fn();
    };
    const onAbort = () => end(() => resolve(stopped(progress, performance.now() - started)));
    signal?.addEventListener('abort', onAbort);
    // Safety net in case the worker never answers.
    const watchdog = setTimeout(() => end(() => resolve({
      solution: [], nodesExplored: 0, cacheHits: 0, timeMs: timeLimitMs,
      optimal: false, stopReason: 'time-limit', searchedDepth: progress,
    })), timeLimitMs + 5000);
    worker.onmessage = (e: MessageEvent<WorkerReply>) => {
      const msg = e.data;
      if (msg.type === 'progress') {
        progress = msg.searchedDepth;
        onProgress?.(progress);
      } else {
        end(() => resolve(msg.result));
      }
    };
    worker.onerror = () => end(() => { runHere().then(resolve); });
    worker.postMessage({ board, robots, target, rules, options: { ...options, onProgress: undefined } });
  });
}

export type WorkerReply =
  | { type: 'progress'; searchedDepth: number }
  | { type: 'done'; result: SolverResult };
