/// <reference lib="webworker" />
import { solve, type SolveOptions } from './solver';
import type { Board, Robot, ActiveTarget, RulesProfile } from './types';

self.onmessage = (e: MessageEvent<{
  board: Board; robots: Robot[]; target: ActiveTarget; rules: RulesProfile; options: SolveOptions;
}>) => {
  const { board, robots, target, rules, options } = e.data;
  (self as unknown as Worker).postMessage(solve(board, robots, target, rules, options));
};
