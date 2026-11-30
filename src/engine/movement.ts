import {
  type Board, type Robot, type Position, type Direction, type DiagonalDirection,
  NORTH, EAST, SOUTH, WEST,
  WALL_N, WALL_E, WALL_S, WALL_W,
} from './types';

const DX: Record<Direction, number> = { [NORTH]: 0, [EAST]: 1, [SOUTH]: 0, [WEST]: -1 };
const DY: Record<Direction, number> = { [NORTH]: -1, [EAST]: 0, [SOUTH]: 1, [WEST]: 0 };
const EXIT_WALL: Record<Direction, number> = { [NORTH]: WALL_N, [EAST]: WALL_E, [SOUTH]: WALL_S, [WEST]: WALL_W };
const ENTRY_WALL: Record<Direction, number> = { [NORTH]: WALL_S, [EAST]: WALL_W, [SOUTH]: WALL_N, [WEST]: WALL_E };

/** New heading after hitting a diagonal: "/" runs bottom-left to top-right, "\\" top-left to bottom-right. */
export function deflect(direction: Direction, diagonal: DiagonalDirection): Direction {
  const map: Direction[] = diagonal === '/' ? [EAST, NORTH, WEST, SOUTH] : [WEST, SOUTH, EAST, NORTH];
  return map[direction];
}

/**
 * Every square a robot passes through (in order) when pushed in a direction.
 * It slides until a wall or another robot stops it. A coloured diagonal turns
 * it 90 degrees and it keeps going, unless the diagonal is the robot's own
 * colour, in which case it passes straight through.
 */
export function computePath(
  board: Board,
  robots: Robot[],
  robotIndex: number,
  direction: Direction,
): Position[] {
  const cells = board.cells;
  const color = robots[robotIndex].color;
  let { x, y } = robots[robotIndex].position;
  let dir = direction;
  const path: Position[] = [];

  // The cap only guards against a malformed board that bounces a robot in a loop.
  for (let steps = 0; steps < 256; steps++) {
    if (cells[y][x] & EXIT_WALL[dir]) break;

    const nx = x + DX[dir];
    const ny = y + DY[dir];

    if (nx < 0 || nx >= 16 || ny < 0 || ny >= 16) break;
    if (cells[ny][nx] & ENTRY_WALL[dir]) break;

    const blocked = robots.some(
      (r, i) => i !== robotIndex && r.position.x === nx && r.position.y === ny
    );
    if (blocked) break;

    x = nx;
    y = ny;
    path.push({ x, y });

    const diagonal = board.barriers?.find(b => b.x === x && b.y === y);
    if (diagonal && diagonal.color !== color) dir = deflect(dir, diagonal.direction);
  }

  return path;
}

export function computeSlide(
  board: Board,
  robots: Robot[],
  robotIndex: number,
  direction: Direction,
): Position {
  const path = computePath(board, robots, robotIndex, direction);
  return path.length ? path[path.length - 1] : { ...robots[robotIndex].position };
}

export function applyMove(
  board: Board,
  robots: Robot[],
  robotIndex: number,
  direction: Direction,
): { newRobots: Robot[]; from: Position; to: Position; moved: boolean } {
  const from = { ...robots[robotIndex].position };
  const to = computeSlide(board, robots, robotIndex, direction);
  const moved = from.x !== to.x || from.y !== to.y;

  const newRobots = robots.map((r, i) =>
    i === robotIndex ? { ...r, position: { ...to } } : { ...r, position: { ...r.position } }
  );

  return { newRobots, from, to, moved };
}

export function isGoalReached(
  robots: Robot[],
  target: { position: Position; color: string; type: string },
): boolean {
  if (target.type === 'vortex' || target.color === 'any') {
    return robots.some(
      r => r.position.x === target.position.x && r.position.y === target.position.y
    );
  }
  const robot = robots.find(r => r.color === target.color);
  if (!robot) return false;
  return robot.position.x === target.position.x && robot.position.y === target.position.y;
}
