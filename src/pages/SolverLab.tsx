import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Lightbulb } from 'lucide-react';
import BoardRenderer from '@/components/game/BoardRenderer';
import GameHeader from '@/components/game/GameHeader';
import { createSampleBoard, randomizeRobotPositions, pickRandomTarget } from '@/engine/sampleData';
import { describeResult } from '@/engine/solver';
import { useSolver, progressText } from '@/hooks/useSolver';
import { loadRules } from '@/engine/persistence';
import type { Board, Robot, ActiveTarget, RobotColor, SolverResult } from '@/engine/types';

const SolverLab: React.FC = () => {
  const navigate = useNavigate();
  const [board] = useState<Board>(() => createSampleBoard());
  const [rules] = useState(loadRules);
  const [robots, setRobots] = useState<Robot[]>(() => randomizeRobotPositions(board, rules.includeBlackRobot));
  const [activeTarget, setActiveTarget] = useState<ActiveTarget | null>(() => pickRandomTarget(board, robots));
  const [selectedRobot, setSelectedRobot] = useState<RobotColor | null>(null);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const solver = useSolver();
  const solving = solver.solving;

  const handleSolve = useCallback(async () => {
    if (!activeTarget || solving) return;
    setSolverResult(null);
    const result = await solver.run(board, robots, activeTarget, rules);
    if (result.stopReason !== 'stopped') setSolverResult(result);
  }, [board, robots, activeTarget, solving, rules, solver]);

  const handleRandomize = useCallback(() => {
    const newRobots = randomizeRobotPositions(board, rules.includeBlackRobot);
    setRobots(newRobots);
    setActiveTarget(pickRandomTarget(board, newRobots));
    setSolverResult(null);
  }, [board, rules]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Solver Lab</h1>
        <div className="w-11" />
      </div>

      <div className="px-3 pb-2">
        <GameHeader moveCount={0} activeTarget={activeTarget} startTime={Date.now()} solved={false} optimalMoves={solverResult?.solution?.length ?? null} />
      </div>

      <div className="flex-1 flex items-center justify-center px-3">
        <BoardRenderer board={board} robots={robots} activeTarget={activeTarget} selectedRobot={selectedRobot} onRobotSelect={setSelectedRobot} />
      </div>

      <div className="px-3 pb-4 pt-3 space-y-3 bg-card/50 border-t border-border">
        <div className="flex justify-center gap-3">
          <button onClick={handleRandomize} className="touch-target flex items-center gap-1.5 px-4 py-3 rounded-xl bg-secondary text-secondary-foreground text-sm font-medium active:scale-95 transition-all">
            <Play className="w-4 h-4" /> Randomize
          </button>
          <button onClick={handleSolve} disabled={solving} className="touch-target flex items-center gap-1.5 px-4 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-medium active:scale-95 transition-all disabled:opacity-50">
            <Lightbulb className="w-4 h-4" /> {solving ? 'Solving...' : 'Solve'}
          </button>
        </div>
        {solving && <p className="text-center text-xs text-muted-foreground" aria-live="polite">{progressText(solver.progress)}</p>}

        {solverResult && (
          <div className="bg-card rounded-xl border border-border p-4 space-y-2">
            <p className="text-sm font-semibold text-foreground">
              {solverResult.optimal ? '✅ ' : '❌ '}{describeResult(solverResult)}
            </p>
            <div className="text-xs text-muted-foreground space-y-1">
              <p>Nodes explored: {solverResult.nodesExplored.toLocaleString()}</p>
              <p>Time: {solverResult.timeMs.toFixed(1)}ms</p>
              {solverResult.solution.length > 0 && (
                <div className="mt-2">
                  <p className="font-medium text-foreground mb-1">Move sequence:</p>
                  {solverResult.solution.map((m, i) => (
                    <p key={i} className="text-muted-foreground">
                      {i + 1}. {m.robotColor} → {['↑', '→', '↓', '←'][m.direction]} ({m.from.x},{m.from.y}) → ({m.to.x},{m.to.y})
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SolverLab;
