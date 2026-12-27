import { useEffect } from 'react';
import type { Direction } from '@/engine/types';

const DIRECTION_KEYS: Record<string, Direction> = {
  ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3,
  w: 0, d: 1, s: 2, a: 3,
};

/** Arrow keys or WASD move the selected robot, Ctrl/Cmd+Z takes a move back. */
export function useMoveKeys(onMove: (direction: Direction) => void, onUndo: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key in DIRECTION_KEYS) {
        e.preventDefault();
        onMove(DIRECTION_KEYS[e.key]);
      }
      if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        onUndo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onMove, onUndo]);
}
