import type { TileSide, WallSegment, Target, Corner, DiagonalBarrier } from './types';

// Board sides transcribed from photos of the owner's physical game.
// Each side is stored in the orientation it was photographed; recessedCorner
// marks the corner that touches the board centre. Assembly rotates as needed.
//
// Ids are <type><letter>. The type (1-4) is the set of four targets printed on
// the side, and a legal board has one side of each type:
//   1 = yellow star, green triangle, blue planet, red moon
//   2 = green star, blue triangle, red planet, yellow moon
//   3 = blue star, red triangle, yellow planet, green moon
//   4 = red star, yellow triangle, green planet, blue moon, plus the vortex
// (star = 'diamond', planet = 'square', moon = 'circle' in the data).
// The set has 8 double-sided pieces, 16 sides, four of each type, and both
// faces of a piece are the same type. pieceId groups the two faces of one
// physical piece: 1A/1B, 2C/2D, 3A/3B and 4C/4D were photographed assembled,
// front then back; 2A/2B and 3C/3D are confirmed pairs; 1C/1D and 4A/4B are
// the two remaining pieces.
type W = [number, number, WallSegment['side']];
type T = [number, number, Target['color'], Target['symbol'], Target['type']?];
type B = [number, number, DiagonalBarrier['color'], DiagonalBarrier['direction']];

function tile(id: string, pieceId: string, corner: Corner, walls: W[], targets: T[], barriers: B[] = []): TileSide {
  return {
    id, pieceId, name: `Side ${id}${barriers.length ? ' (diagonals)' : ''}`, setType: 'main', boardColorGroup: 'custom', size: 8,
    recessedCorner: corner,
    walls: walls.map(([x, y, side]) => ({ x, y, side })),
    targets: targets.map(([x, y, color, symbol, type]) => ({ x, y, color, symbol, type: type ?? 'colored' })),
    barriers: barriers.map(([x, y, color, direction]) => ({ x, y, color, direction })),
    metadata: { createdAt: 0, updatedAt: 0, notes: 'Default side from the official set' },
  };
}

export const DEFAULT_TILES: TileSide[] = [
  tile('1A', '1', 'bl',
    [[1, 0, 'e'], [5, 1, 'e'], [5, 1, 's'], [7, 1, 's'], [1, 3, 'n'], [1, 3, 'w'], [6, 4, 'n'], [6, 4, 'e'], [4, 6, 's'], [4, 6, 'w']],
    [[5, 1, 'green', 'triangle'], [1, 3, 'blue', 'square'], [6, 4, 'red', 'circle'], [4, 6, 'yellow', 'diamond']]),
  tile('1B', '1', 'br',
    [[4, 0, 'e'], [6, 1, 'e'], [6, 1, 's'], [1, 2, 'n'], [1, 2, 'w'], [0, 5, 's'], [6, 5, 'n'], [6, 5, 'e'], [3, 6, 's'], [3, 6, 'w']],
    [[6, 1, 'yellow', 'diamond'], [1, 2, 'green', 'triangle'], [6, 5, 'blue', 'square'], [3, 6, 'red', 'circle']]),
  tile('1C', '5', 'tr',
    [[3, 1, 'n'], [3, 1, 'e'], [6, 3, 'n'], [6, 3, 'w'], [1, 4, 's'], [1, 4, 'w'], [0, 5, 's'], [4, 6, 'e'], [4, 6, 's'], [6, 7, 'e']],
    [[3, 1, 'yellow', 'diamond'], [6, 3, 'blue', 'square'], [1, 4, 'green', 'triangle'], [4, 6, 'red', 'circle']]),
  tile('1D', '5', 'tl',
    [[4, 1, 'n'], [4, 1, 'e'], [5, 1, 's'], [7, 1, 's'], [1, 3, 'n'], [1, 3, 'w'], [6, 4, 'e'], [6, 4, 's'], [1, 7, 'e']],
    [[4, 1, 'blue', 'square'], [5, 1, 'green', 'triangle'], [1, 3, 'yellow', 'diamond'], [6, 4, 'red', 'circle']],
    [[2, 0, 'yellow', '\\'], [3, 6, 'green', '/']]),
  tile('2A', '2', 'tl',
    [[5, 1, 's'], [5, 1, 'w'], [1, 3, 'e'], [1, 3, 's'], [7, 3, 's'], [6, 5, 'n'], [6, 5, 'e'], [2, 6, 'n'], [2, 6, 'w'], [3, 7, 'e']],
    [[5, 1, 'blue', 'triangle'], [1, 3, 'yellow', 'circle'], [6, 5, 'red', 'square'], [2, 6, 'green', 'diamond']]),
  tile('2B', '2', 'tr',
    [[3, 1, 'e'], [3, 1, 's'], [0, 2, 's'], [5, 3, 'n'], [5, 3, 'w'], [1, 5, 's'], [1, 5, 'w'], [6, 6, 'n'], [6, 6, 'e'], [4, 7, 'e']],
    [[3, 1, 'blue', 'triangle'], [5, 3, 'red', 'square'], [1, 5, 'yellow', 'circle'], [6, 6, 'green', 'diamond']]),
  tile('2C', '6', 'tl',
    [[3, 2, 'n'], [3, 2, 'w'], [5, 3, 's'], [5, 3, 'w'], [7, 3, 's'], [2, 4, 'n'], [2, 4, 'e'], [4, 5, 'e'], [4, 5, 's'], [1, 7, 'e']],
    [[3, 2, 'green', 'diamond'], [5, 3, 'red', 'square'], [2, 4, 'blue', 'triangle'], [4, 5, 'yellow', 'circle']]),
  tile('2D', '6', 'tr',
    [[2, 1, 's'], [2, 1, 'w'], [2, 2, 'e'], [7, 3, 'n'], [7, 3, 'w'], [0, 4, 's'], [5, 6, 'e'], [5, 6, 's'], [6, 7, 'e']],
    [[2, 1, 'yellow', 'circle'], [2, 2, 'green', 'diamond'], [7, 3, 'blue', 'triangle'], [5, 6, 'red', 'square']],
    [[4, 0, 'red', '/'], [1, 5, 'blue', '\\']]),
  tile('3A', '7', 'bl',
    [[2, 0, 'e'], [1, 1, 'n'], [1, 1, 'e'], [3, 2, 'e'], [3, 2, 's'], [7, 3, 's'], [5, 5, 's'], [5, 5, 'w'], [2, 7, 'n'], [2, 7, 'w']],
    [[1, 1, 'yellow', 'square'], [3, 2, 'green', 'circle'], [5, 5, 'blue', 'diamond'], [2, 7, 'red', 'triangle']]),
  tile('3B', '7', 'tl',
    [[7, 1, 's'], [0, 2, 'e'], [0, 2, 's'], [5, 3, 'n'], [5, 3, 'w'], [1, 5, 's'], [1, 5, 'w'], [6, 6, 'n'], [6, 6, 'e'], [3, 7, 'e']],
    [[0, 2, 'yellow', 'square'], [5, 3, 'blue', 'diamond'], [1, 5, 'green', 'circle'], [6, 6, 'red', 'triangle']]),
  tile('3C', '8', 'tl',
    [[4, 1, 'n'], [4, 1, 'w'], [7, 1, 's'], [2, 2, 'e'], [2, 2, 's'], [6, 4, 'n'], [6, 4, 'e'], [3, 6, 's'], [3, 6, 'w'], [5, 7, 'e']],
    [[4, 1, 'blue', 'diamond'], [2, 2, 'yellow', 'square'], [6, 4, 'red', 'triangle'], [3, 6, 'green', 'circle']]),
  tile('3D', '8', 'tr',
    [[2, 1, 'n'], [2, 1, 'e'], [0, 2, 's'], [6, 2, 's'], [6, 2, 'w'], [4, 4, 'e'], [4, 4, 's'], [4, 5, 'w'], [2, 7, 'e']],
    [[2, 1, 'blue', 'diamond'], [6, 2, 'yellow', 'square'], [4, 4, 'red', 'triangle'], [4, 5, 'green', 'circle']],
    [[3, 1, 'yellow', '/'], [1, 3, 'blue', '/']]),
  tile('4A', '4', 'bl',
    [[0, 0, 'e'], [4, 1, 'e'], [4, 1, 's'], [2, 2, 's'], [2, 2, 'w'], [7, 3, 's'], [3, 5, 'n'], [3, 5, 'e'], [6, 6, 'n'], [6, 6, 'w'], [2, 7, 's'], [2, 7, 'w']],
    [[4, 1, 'yellow', 'triangle'], [2, 2, 'red', 'diamond'], [3, 5, 'green', 'square'], [6, 6, 'blue', 'circle'], [2, 7, 'black', 'vortex', 'vortex']]),
  tile('4B', '4', 'br',
    [[4, 0, 'e'], [2, 1, 'e'], [2, 1, 's'], [1, 3, 's'], [1, 3, 'w'], [0, 4, 's'], [6, 4, 'n'], [6, 4, 'w'], [5, 6, 'n'], [5, 6, 'e'], [3, 7, 'e'], [3, 7, 's']],
    [[2, 1, 'red', 'diamond'], [1, 3, 'green', 'square'], [6, 4, 'yellow', 'triangle'], [5, 6, 'blue', 'circle'], [3, 7, 'black', 'vortex', 'vortex']]),
  tile('4C', '9', 'tr',
    [[2, 1, 's'], [2, 1, 'w'], [0, 2, 's'], [7, 2, 'n'], [7, 2, 'e'], [3, 4, 'e'], [3, 4, 's'], [3, 5, 'w'], [5, 6, 'n'], [5, 6, 'e'], [6, 7, 'e']],
    [[2, 1, 'yellow', 'triangle'], [7, 2, 'black', 'vortex', 'vortex'], [3, 4, 'green', 'square'], [3, 5, 'blue', 'circle'], [5, 6, 'red', 'diamond']],
    [[6, 4, 'green', '/'], [1, 5, 'red', '/']]),
  tile('4D', '9', 'tl',
    [[6, 1, 's'], [6, 1, 'w'], [1, 2, 'e'], [1, 2, 's'], [4, 3, 'n'], [4, 3, 'w'], [7, 3, 's'], [0, 5, 'n'], [0, 5, 'w'], [2, 6, 'n'], [2, 6, 'e'], [4, 7, 'e']],
    [[6, 1, 'yellow', 'triangle'], [1, 2, 'green', 'square'], [4, 3, 'red', 'diamond'], [0, 5, 'black', 'vortex', 'vortex'], [2, 6, 'blue', 'circle']]),
];
