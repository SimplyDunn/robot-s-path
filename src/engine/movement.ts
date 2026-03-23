import {
  type Board, type Robot, type Position, type Direction,
  NORTH, EAST, SOUTH, WEST,
  WALL_N, WALL_E, WALL_S, WALL_W,
} from './types';

const DX: Record<Direction, number> = { [NORTH]: 0, [EAST]: 1, [SOUTH]: 0, [WEST]: -1 };
const DY: Record<Direction, number> = { [NORTH]: -1, [EAST]: 0, [SOUTH]: 1, [WEST]: 0 };
const EXIT_WALL: Record<Direction, number> = { [NORTH]: WALL_N, [EAST]: WALL_E, [SOUTH]: WALL_S, [WEST]: WALL_W };
const ENTRY_WALL: Record<Direction, number> = { [NORTH]: WALL_S, [EAST]: WALL_W, [SOUTH]: WALL_N, [WEST]: WALL_E };

export function computeSlide(
  board: Board,
  robots: Robot[],
  robotIndex: number,
  direction: Direction,
): Position {
  const cells = board.cells;
  let { x, y } = robots[robotIndex].position;
  const dx = DX[direction];
  const dy = DY[direction];

  while (true) {
    if (cells[y][x] & EXIT_WALL[direction]) break;

    const nx = x + dx;
    const ny = y + dy;

    if (nx < 0 || nx >= 16 || ny < 0 || ny >= 16) break;
    if (cells[ny][nx] & ENTRY_WALL[direction]) break;

    const blocked = robots.some(
      (r, i) => i !== robotIndex && r.position.x === nx && r.position.y === ny
    );
    if (blocked) break;

    x = nx;
    y = ny;
  }

  return { x, y };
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
