// Direction constants
export const NORTH = 0 as const;
export const EAST = 1 as const;
export const SOUTH = 2 as const;
export const WEST = 3 as const;
export type Direction = 0 | 1 | 2 | 3;
export const DIRECTIONS: Direction[] = [NORTH, EAST, SOUTH, WEST];
export const DIR_NAMES = ['North', 'East', 'South', 'West'] as const;

// Wall bitmask
export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export type RobotColor = 'red' | 'blue' | 'green' | 'yellow' | 'black';
export type TargetSymbol = 'circle' | 'triangle' | 'square' | 'diamond';
export type TargetType = 'colored' | 'vortex';
export type BoardColorGroup = 'red' | 'blue' | 'green' | 'yellow' | 'custom';
export type SetType = 'main' | 'custom';
export type Corner = 'tl' | 'tr' | 'br' | 'bl';
export type DiagonalDirection = '/' | '\\';

/** The four coloured robots. Each has its own targets on the board. */
export const ROBOT_COLORS: RobotColor[] = ['red', 'blue', 'green', 'yellow'];
/**
 * Every robot piece, including the optional black one. The black robot moves
 * like the others and can block, but has no targets of its own: the only
 * target it can win is the wild (vortex) one, which any robot may reach.
 */
export const ALL_ROBOT_COLORS: RobotColor[] = [...ROBOT_COLORS, 'black'];
/** Robots in play, with or without the black robot. */
export const robotColorsFor = (includeBlack: boolean): RobotColor[] =>
  includeBlack ? ALL_ROBOT_COLORS : ROBOT_COLORS;
export const TARGET_SYMBOLS: TargetSymbol[] = ['circle', 'triangle', 'square', 'diamond'];

export interface Position {
  x: number;
  y: number;
}

export interface WallSegment {
  x: number;
  y: number;
  side: 'n' | 'e' | 's' | 'w';
}

export interface Target {
  x: number;
  y: number;
  color: RobotColor;
  symbol: TargetSymbol | 'vortex';
  type: TargetType;
}

export interface DiagonalBarrier {
  x: number;
  y: number;
  color: RobotColor;
  direction: DiagonalDirection;
}

export interface TileSide {
  id: string;
  /** Physical piece this side belongs to; two sides of one piece can't share a board. */
  pieceId?: string;
  name: string;
  setType: SetType;
  boardColorGroup: BoardColorGroup;
  size: 8;
  recessedCorner: Corner;
  walls: WallSegment[];
  targets: Target[];
  barriers: DiagonalBarrier[];
  metadata: {
    createdAt: number;
    updatedAt: number;
    notes: string;
  };
}

export interface BoardAssembly {
  id: string;
  name: string;
  setType: SetType;
  quadrants: {
    topLeft: string;
    topRight: string;
    bottomRight: string;
    bottomLeft: string;
  };
  seed?: string;
}

export interface RulesProfile {
  includeBlackRobot: boolean;
  includeDiagonalBarriers: boolean;
  requireRicochet: boolean;
}

export interface Robot {
  color: RobotColor;
  position: Position;
}

export interface ActiveTarget {
  position: Position;
  color: RobotColor | 'any';
  symbol: TargetSymbol | 'vortex';
  type: TargetType;
}

export interface Move {
  robotColor: RobotColor;
  direction: Direction;
  from: Position;
  to: Position;
}

export interface SolverResult {
  solution: Move[];
  nodesExplored: number;
  cacheHits: number;
  timeMs: number;
  optimal: boolean;
  /** Why the search stopped. */
  stopReason?: 'solved' | 'no-solution' | 'depth-limit' | 'time-limit' | 'memory-limit' | 'stopped';
  /** Every solution of this many moves or fewer was ruled out (or, if solved, the solution length). */
  searchedDepth?: number;
}

export interface Board {
  cells: number[][];
  targets: Target[];
  barriers: DiagonalBarrier[];
}

export interface PuzzleState {
  board: Board;
  robots: Robot[];
  activeTarget: ActiveTarget | null;
  moveHistory: Move[];
  optimalSolution: Move[] | null;
  solved: boolean;
  startTime: number;
  moveCount: number;
}

export interface GameSettings {
  includeBlackRobot: boolean;
  includeDiagonalBarriers: boolean;
  requireRicochet: boolean;
  haptics: boolean;
  showTimer: boolean;
}
