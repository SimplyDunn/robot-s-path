import { useCallback, useEffect, useRef, useState } from 'react';
import { solveAsync, type SolveOptions } from '@/engine/solver';
import type { ActiveTarget, Board, Robot, RulesProfile, SolverResult } from '@/engine/types';

/**
 * Runs the solver in the background with live progress and a way to stop it.
 * Starting a new solve, calling stop(), or leaving the page ends the old one.
 */
export function useSolver() {
  const [solving, setSolving] = useState(false);
  const [progress, setProgress] = useState(0);
  const current = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setSolving(false);
  }, []);

  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(async (
    board: Board, robots: Robot[], target: ActiveTarget, rules: RulesProfile, options?: SolveOptions,
  ): Promise<SolverResult> => {
    current.current?.abort();
    const ctrl = new AbortController();
    current.current = ctrl;
    setSolving(true);
    setProgress(0);
    try {
      return await solveAsync(board, robots, target, rules, options, {
        signal: ctrl.signal,
        onProgress: d => { if (current.current === ctrl) setProgress(d); },
      });
    } finally {
      if (current.current === ctrl) { current.current = null; setSolving(false); }
    }
  }, []);

  return { solving, progress, run, stop };
}

/** What to show while a solve is running. */
export function progressText(searchedDepth: number): string {
  return searchedDepth >= 8
    ? `Still looking: no solution in ${searchedDepth} moves or fewer so far…`
    : 'Looking for the shortest solution…';
}
