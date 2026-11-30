/// <reference lib="webworker" />
import { solve, type SolveOptions, type WorkerReply } from './solver';
import type { Board, Robot, ActiveTarget, RulesProfile } from './types';

self.onmessage = (e: MessageEvent<{
  board: Board; robots: Robot[]; target: ActiveTarget; rules: RulesProfile; options: SolveOptions;
}>) => {
  const { board, robots, target, rules, options } = e.data;
  const post = (msg: WorkerReply) => (self as unknown as Worker).postMessage(msg);
  const result = solve(board, robots, target, rules, {
    ...options,
    onProgress: searchedDepth => post({ type: 'progress', searchedDepth }),
  });
  post({ type: 'done', result });
};
