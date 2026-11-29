import { describe, it, expect } from 'vitest';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { assembleBoard, pickRandomQuadrants, hasFullTargetSet, orientTile } from '@/engine/boardAssembly';
import type { TileSide } from '@/engine/types';

describe('board assembly', () => {
  it('default sides hold 16 coloured targets plus one vortex', () => {
    expect(hasFullTargetSet(DEFAULT_TILES)).toBe(true);
  });
  it('random board uses 4 distinct pieces and has the full target set', () => {
    for (let i = 0; i < 20; i++) {
      const q = pickRandomQuadrants(DEFAULT_TILES)!;
      expect(q).toHaveLength(4);
      expect(new Set(q.map(t => t.pieceId)).size).toBe(4);
      expect(assembleBoard(q).targets).toHaveLength(17);
    }
  });
  it('never puts both sides of one piece on a board', () => {
    const flip: TileSide = { ...DEFAULT_TILES[0], id: '1A', targets: [] };
    const q = pickRandomQuadrants([...DEFAULT_TILES, flip])!;
    expect(q.map(t => t.id).sort()).toEqual(['1B', '2B', '3B', '4B']);
  });
  it('returns null when the full target set is impossible', () => {
    expect(pickRandomQuadrants(DEFAULT_TILES.slice(0, 3))).toBeNull();
  });
  it('rotating a tile moves its centre corner to the requested quadrant', () => {
    const t = orientTile(DEFAULT_TILES[0], 'tl');
    expect(t.recessedCorner).toBe('tl');
    expect(t.targets.find(g => g.color === 'red')).toMatchObject({ x: 4, y: 1 });
  });
});

