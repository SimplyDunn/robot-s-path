import type { TileSide, WallSegment, Target, Corner } from './types';

// Transcribed from the user's photo of their physical board (sides 1B–4B).
// Each tile is stored in the orientation it was photographed; recessedCorner
// marks the corner that touches the board centre. Assembly rotates as needed.
type W = [number, number, WallSegment['side']];
type T = [number, number, Target['color'], Target['symbol'], Target['type']?];

function tile(id: string, pieceId: string, corner: Corner, walls: W[], targets: T[]): TileSide {
  return {
    id, pieceId, name: `Side ${id}`, setType: 'main', boardColorGroup: 'custom', size: 8,
    recessedCorner: corner,
    walls: walls.map(([x, y, side]) => ({ x, y, side })),
    targets: targets.map(([x, y, color, symbol, type]) => ({ x, y, color, symbol, type: type ?? 'colored' })),
    barriers: [],
    metadata: { createdAt: 0, updatedAt: 0, notes: 'Default side from the official set' },
  };
}

export const DEFAULT_TILES: TileSide[] = [
  tile('1B', '1', 'br',
    [[4, 0, 'e'], [6, 1, 'e'], [6, 1, 's'], [1, 2, 'n'], [1, 2, 'w'], [0, 5, 's'],
     [6, 5, 'n'], [6, 5, 'e'], [3, 6, 'w'], [3, 6, 's']],
    [[6, 1, 'yellow', 'diamond'], [1, 2, 'green', 'triangle'], [6, 5, 'blue', 'square'], [3, 6, 'red', 'circle']]),
  tile('2B', '2', 'bl',
    [[2, 0, 'e'], [1, 1, 'w'], [1, 1, 's'], [6, 2, 'n'], [6, 2, 'e'], [2, 4, 'e'], [2, 4, 's'],
     [7, 4, 's'], [4, 6, 'n'], [4, 6, 'w']],
    [[1, 1, 'green', 'diamond'], [6, 2, 'yellow', 'circle'], [2, 4, 'red', 'square'], [4, 6, 'blue', 'triangle']]),
  tile('3B', '3', 'tl',
    [[7, 1, 's'], [0, 2, 'e'], [0, 2, 's'], [5, 3, 'n'], [5, 3, 'w'], [1, 5, 'w'], [1, 5, 's'],
     [6, 6, 'n'], [6, 6, 'e'], [3, 7, 'e']],
    [[0, 2, 'yellow', 'square'], [5, 3, 'blue', 'diamond'], [1, 5, 'green', 'circle'], [6, 6, 'red', 'triangle']]),
  tile('4B', '4', 'tr',
    [[4, 1, 'w'], [4, 1, 's'], [6, 2, 'n'], [6, 2, 'w'], [0, 2, 's'], [7, 4, 'n'], [7, 4, 'e'],
     [1, 5, 'n'], [1, 5, 'e'], [3, 6, 'e'], [3, 6, 's'], [4, 7, 'e']],
    [[4, 1, 'yellow', 'triangle'], [6, 2, 'blue', 'circle'], [7, 4, 'black', 'vortex', 'vortex'],
     [1, 5, 'red', 'diamond'], [3, 6, 'green', 'square']]),
];
