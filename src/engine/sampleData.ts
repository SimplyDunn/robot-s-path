import { DEFAULT_TILES } from './defaultTiles';
import { assembleBoard, pickRandomQuadrants } from './boardAssembly';
import { loadTileLibrary } from './persistence';
import { isGoalReached } from './movement';
import {
  type Board, type Target, type Robot,
  WALL_N, WALL_E, WALL_S, WALL_W, robotColorsFor,
} from './types';

export function createSampleBoard(): Board {
  // Initialize 16x16 grid with no interior walls
  const cells: number[][] = Array.from({ length: 16 }, () => Array(16).fill(0));

  // Add border walls
  for (let i = 0; i < 16; i++) {
    cells[0][i] |= WALL_N;
    cells[15][i] |= WALL_S;
    cells[i][0] |= WALL_W;
    cells[i][15] |= WALL_E;
  }

  // Center block (7,7 to 8,8) – block all entry
  cells[7][7] |= WALL_N | WALL_W;
  cells[7][8] |= WALL_N | WALL_E;
  cells[8][7] |= WALL_S | WALL_W;
  cells[8][8] |= WALL_S | WALL_E;
  // Adjacent cells get entry walls
  cells[6][7] |= WALL_S;
  cells[6][8] |= WALL_S;
  cells[9][7] |= WALL_N;
  cells[9][8] |= WALL_N;
  cells[7][6] |= WALL_E;
  cells[8][6] |= WALL_E;
  cells[7][9] |= WALL_W;
  cells[8][9] |= WALL_W;

  // Interior walls creating interesting puzzle configurations
  // Top-left quadrant
  addWall(cells, 2, 1, 's');
  addWall(cells, 2, 1, 'e');
  addWall(cells, 5, 3, 's');
  addWall(cells, 5, 3, 'w');
  addWall(cells, 1, 5, 'e');
  addWall(cells, 1, 5, 's');
  addWall(cells, 4, 6, 'n');
  addWall(cells, 4, 6, 'e');

  // Top-right quadrant
  addWall(cells, 10, 1, 's');
  addWall(cells, 10, 1, 'w');
  addWall(cells, 13, 2, 'e');
  addWall(cells, 13, 2, 's');
  addWall(cells, 9, 5, 's');
  addWall(cells, 9, 5, 'e');
  addWall(cells, 14, 4, 'n');
  addWall(cells, 14, 4, 'w');

  // Bottom-left quadrant
  addWall(cells, 2, 10, 'n');
  addWall(cells, 2, 10, 'e');
  addWall(cells, 5, 12, 's');
  addWall(cells, 5, 12, 'w');
  addWall(cells, 1, 13, 'e');
  addWall(cells, 1, 13, 'n');
  addWall(cells, 6, 14, 'n');
  addWall(cells, 6, 14, 'w');

  // Bottom-right quadrant
  addWall(cells, 11, 10, 'n');
  addWall(cells, 11, 10, 'w');
  addWall(cells, 14, 11, 'e');
  addWall(cells, 14, 11, 's');
  addWall(cells, 10, 13, 's');
  addWall(cells, 10, 13, 'e');
  addWall(cells, 13, 14, 'n');
  addWall(cells, 13, 14, 'w');

  const targets: Target[] = [
    { x: 2, y: 1, color: 'red', symbol: 'circle', type: 'colored' },
    { x: 5, y: 3, color: 'blue', symbol: 'triangle', type: 'colored' },
    { x: 1, y: 5, color: 'green', symbol: 'square', type: 'colored' },
    { x: 4, y: 6, color: 'yellow', symbol: 'diamond', type: 'colored' },
    { x: 10, y: 1, color: 'red', symbol: 'triangle', type: 'colored' },
    { x: 13, y: 2, color: 'blue', symbol: 'diamond', type: 'colored' },
    { x: 9, y: 5, color: 'green', symbol: 'circle', type: 'colored' },
    { x: 14, y: 4, color: 'yellow', symbol: 'square', type: 'colored' },
    { x: 2, y: 10, color: 'red', symbol: 'square', type: 'colored' },
    { x: 5, y: 12, color: 'blue', symbol: 'circle', type: 'colored' },
    { x: 1, y: 13, color: 'green', symbol: 'diamond', type: 'colored' },
    { x: 6, y: 14, color: 'yellow', symbol: 'triangle', type: 'colored' },
    { x: 11, y: 10, color: 'red', symbol: 'diamond', type: 'colored' },
    { x: 14, y: 11, color: 'blue', symbol: 'square', type: 'colored' },
    { x: 10, y: 13, color: 'green', symbol: 'triangle', type: 'colored' },
    { x: 13, y: 14, color: 'yellow', symbol: 'circle', type: 'colored' },
  ];

  return { cells, targets, barriers: [] };
}

function addWall(cells: number[][], x: number, y: number, side: 'n' | 'e' | 's' | 'w') {
  const wallMap = { n: WALL_N, e: WALL_E, s: WALL_S, w: WALL_W };
  const oppositeMap = { n: WALL_S, e: WALL_W, s: WALL_N, w: WALL_E };
  const dxMap = { n: 0, e: 1, s: 0, w: -1 };
  const dyMap = { n: -1, e: 0, s: 1, w: 0 };

  cells[y][x] |= wallMap[side];

  const nx = x + dxMap[side];
  const ny = y + dyMap[side];
  if (nx >= 0 && nx < 16 && ny >= 0 && ny < 16) {
    cells[ny][nx] |= oppositeMap[side];
  }
}

export function createDefaultRobots(includeBlack = false): Robot[] {
  const robots: Robot[] = [
    { color: 'red', position: { x: 0, y: 0 } },
    { color: 'blue', position: { x: 15, y: 0 } },
    { color: 'green', position: { x: 0, y: 15 } },
    { color: 'yellow', position: { x: 15, y: 15 } },
  ];
  if (includeBlack) robots.push({ color: 'black', position: { x: 7, y: 0 } });
  return robots;
}

/** Random robot squares. `includeBlack` adds the black robot as a fifth piece. */
export function randomizeRobotPositions(board: Board, includeBlack = false, rng: () => number = Math.random): Robot[] {
  const occupied = new Set<string>();
  // Block center
  for (let cy = 7; cy <= 8; cy++) {
    for (let cx = 7; cx <= 8; cx++) {
      occupied.add(`${cx},${cy}`);
    }
  }
  // Robots never start on a diagonal (they can't come to rest there by sliding alone)
  for (const b of board.barriers ?? []) occupied.add(`${b.x},${b.y}`);
  // Official setup: robots start on squares without a target symbol.
  for (const t of board.targets) occupied.add(`${t.x},${t.y}`);

  const robots: Robot[] = [];
  const colors = robotColorsFor(includeBlack);

  for (const color of colors) {
    let x: number, y: number;
    do {
      x = Math.floor(rng() * 16);
      y = Math.floor(rng() * 16);
    } while (occupied.has(`${x},${y}`));
    occupied.add(`${x},${y}`);
    robots.push({ color, position: { x, y } });
  }

  return robots;
}

type PickedTarget = {
  position: { x: number; y: number };
  color: 'red' | 'blue' | 'green' | 'yellow' | 'any';
  symbol: 'circle' | 'triangle' | 'square' | 'diamond' | 'vortex';
  type: 'colored' | 'vortex';
};

function toActive(t: Board['targets'][number]): PickedTarget {
  return {
    position: { x: t.x, y: t.y },
    color: t.type === 'vortex' ? 'any' : t.color as 'red' | 'blue' | 'green' | 'yellow',
    symbol: t.symbol,
    type: t.type,
  };
}

/**
 * Flip a random target chip. With robots given, skips any target its robot is
 * already sitting on (a zero-move round), like flipping the next chip in the real game.
 * `exclude` holds "x,y" keys of targets already used this game.
 */
export function pickRandomTarget(board: Board, robots?: Robot[], exclude: string[] = [], rng: () => number = Math.random): PickedTarget {
  const unused = board.targets.filter(t => !exclude.includes(`${t.x},${t.y}`));
  const pool = unused.length ? unused : board.targets;
  const open = robots ? pool.filter(t => !isGoalReached(robots, toActive(t))) : pool;
  const from = open.length ? open : pool;
  return toActive(from[Math.floor(rng() * from.length)]);
}

/** Random board from the default sides plus the user's saved tiles. */
export function createRandomBoard(): Board {
  let custom: ReturnType<typeof loadTileLibrary> = [];
  try { custom = loadTileLibrary(); } catch { /* ignore bad storage */ }
  const quads = pickRandomQuadrants([...DEFAULT_TILES, ...custom]);
  return quads ? assembleBoard(quads) : createSampleBoard();
}
