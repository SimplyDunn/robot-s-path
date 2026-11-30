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
    const base = DEFAULT_TILES.filter(t => ['1B', '2B', '3B', '4B'].includes(t.id));
    const flip: TileSide = { ...base[0], id: '1X', targets: [] };
    const q = pickRandomQuadrants([...base, flip])!;
    expect(q.map(t => t.id).sort()).toEqual(['1B', '2B', '3B', '4B']);
  });
  it('every default side has its four targets, each in a walled corner', () => {
    for (const t of DEFAULT_TILES) {
      const coloured = t.targets.filter(g => g.type === 'colored');
      expect(new Set(coloured.map(g => g.color)).size, t.id).toBe(4);
      expect(new Set(coloured.map(g => g.symbol)).size, t.id).toBe(4);
      // A wall can be recorded on either of the two squares it sits between.
      const touching = (g: { x: number; y: number }) => t.walls.filter(w => (w.x === g.x && w.y === g.y)
        || (w.side === 'e' && w.x === g.x - 1 && w.y === g.y) || (w.side === 'w' && w.x === g.x + 1 && w.y === g.y)
        || (w.side === 's' && w.x === g.x && w.y === g.y - 1) || (w.side === 'n' && w.x === g.x && w.y === g.y + 1)).length;
      for (const g of coloured) expect(touching(g), `${t.id} ${g.color}`).toBeGreaterThanOrEqual(2);
      for (const b of t.barriers) expect(t.targets.some(g => g.x === b.x && g.y === b.y), t.id).toBe(false);
    }
  });
  it('the set is 8 two-faced pieces, both faces of a piece carrying the same four targets', () => {
    expect(DEFAULT_TILES).toHaveLength(16);
    const pieces = new Map<string, TileSide[]>();
    for (const t of DEFAULT_TILES) pieces.set(t.pieceId!, [...(pieces.get(t.pieceId!) ?? []), t]);
    expect(pieces.size).toBe(8);
    const goals = (t: TileSide) => t.targets.filter(g => g.type === 'colored').map(g => `${g.color} ${g.symbol}`).sort().join();
    for (const [id, faces] of pieces) {
      expect(faces, id).toHaveLength(2);
      expect(goals(faces[0]), id).toBe(goals(faces[1]));
    }
  });
  it('returns null when the full target set is impossible', () => {
    expect(pickRandomQuadrants(DEFAULT_TILES.filter(t => t.id[0] !== '4'))).toBeNull();
  });
  it('rotating a tile moves its centre corner to the requested quadrant', () => {
    const t = orientTile(DEFAULT_TILES.find(s => s.id === '1B')!, 'tl');
    expect(t.recessedCorner).toBe('tl');
    expect(t.targets.find(g => g.color === 'red')).toMatchObject({ x: 4, y: 1 });
  });
});

