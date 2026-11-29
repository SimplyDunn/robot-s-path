import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, RotateCcw, Undo2, Shuffle, Eye, Lightbulb, Trophy, LayoutGrid } from 'lucide-react';
import BoardRenderer from '@/components/game/BoardRenderer';
import DirectionControls from '@/components/game/DirectionControls';
import GameHeader from '@/components/game/GameHeader';
import { createRandomBoard, randomizeRobotPositions, pickRandomTarget } from '@/engine/sampleData';
import { applyMove, isGoalReached } from '@/engine/movement';
import { solveAsync } from '@/engine/solver';
import type { Board, Robot, ActiveTarget, RobotColor, Direction, Move, SolverResult } from '@/engine/types';

const PlayMode: React.FC = () => {
  const navigate = useNavigate();
  const preset = useLocation().state as { board: Board; robots: Robot[]; target: ActiveTarget } | null;
  const [board, setBoard] = useState<Board>(() => preset?.board ?? createRandomBoard());
  const [robots, setRobots] = useState<Robot[]>(() => preset?.robots ?? randomizeRobotPositions(board));
  const [initialRobots, setInitialRobots] = useState<Robot[]>(() => robots.map(r => ({ ...r, position: { ...r.position } })));
  const [activeTarget, setActiveTarget] = useState<ActiveTarget | null>(() => preset?.target ?? pickRandomTarget(board));
  const [foundTargets, setFoundTargets] = useState<string[]>([]);
  const [optimal, setOptimal] = useState<SolverResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [selectedRobot, setSelectedRobot] = useState<RobotColor | null>(null);
  const [moveHistory, setMoveHistory] = useState<Move[]>([]);
  const [startTime] = useState(Date.now());
  const [solved, setSolved] = useState(false);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const [solving, setSolving] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [solutionStep, setSolutionStep] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Check win condition
  useEffect(() => {
    if (!activeTarget || solved) return;
    if (isGoalReached(robots, activeTarget) && moveHistory.length >= 2) {
      setSolved(true);
      // Compare with the best computer path from this round's start
      if (!showSolution) {
        setChecking(true);
        solveAsync(board, initialRobots, activeTarget, {
          includeBlackRobot: false, includeDiagonalBarriers: false, requireRicochet: true,
        }).then(res => { setOptimal(res); setChecking(false); });
      }
    }
  }, [robots, activeTarget, moveHistory, solved, showSolution, board, initialRobots]);

  const targetKey = (t: { position: { x: number; y: number } }) => `${t.position.x},${t.position.y}`;
  const allFound = activeTarget ? foundTargets.length + 1 >= board.targets.length : false;

  // Same board, robots stay where they landed, new unfound target
  const handleNextTarget = useCallback(() => {
    if (!activeTarget) return;
    const found = [...foundTargets, targetKey(activeTarget)];
    const remaining = board.targets.filter(t => !found.includes(`${t.x},${t.y}`));
    if (remaining.length === 0) return;
    const t = remaining[Math.floor(Math.random() * remaining.length)];
    setFoundTargets(found);
    setActiveTarget({
      position: { x: t.x, y: t.y },
      color: t.type === 'vortex' ? 'any' : t.color,
      symbol: t.symbol, type: t.type,
    });
    setInitialRobots(robots.map(r => ({ ...r, position: { ...r.position } })));
    setMoveHistory([]);
    setSolved(false);
    setSolverResult(null);
    setShowSolution(false);
    setOptimal(null);
  }, [activeTarget, foundTargets, board, robots]);

  const handleMove = useCallback((direction: Direction, color?: RobotColor) => {
    const mover = color ?? selectedRobot;
    if (!mover || solved) return;
    const robotIndex = robots.findIndex(r => r.color === mover);
    if (robotIndex === -1) return;

    const { newRobots, from, to, moved } = applyMove(board, robots, robotIndex, direction);
    if (!moved) return;

    const move: Move = { robotColor: mover, direction, from, to };
    setMoveHistory(prev => [...prev, move]);
    setRobots(newRobots);
  }, [selectedRobot, robots, board, solved]);

  const handleUndo = useCallback(() => {
    if (moveHistory.length === 0) return;
    const lastMove = moveHistory[moveHistory.length - 1];
    setRobots(prev =>
      prev.map(r => r.color === lastMove.robotColor
        ? { ...r, position: { ...lastMove.from } }
        : r
      )
    );
    setMoveHistory(prev => prev.slice(0, -1));
    setSolved(false);
  }, [moveHistory]);

  const handleReset = useCallback(() => {
    setRobots(initialRobots.map(r => ({ ...r, position: { ...r.position } })));
    setMoveHistory([]);
    setSolved(false);
    setSolverResult(null);
    setShowSolution(false);
    setOptimal(null);
  }, [initialRobots]);

  const handleScramble = useCallback(() => {
    const newRobots = randomizeRobotPositions(board);
    setRobots(newRobots);
    setInitialRobots(newRobots.map(r => ({ ...r, position: { ...r.position } })));
    setActiveTarget(pickRandomTarget(board));
    setMoveHistory([]);
    setSolved(false);
    setSolverResult(null);
    setShowSolution(false);
    setOptimal(null);
    setFoundTargets([]);
  }, [board]);

  const handleNewBoard = useCallback(() => {
    const b = createRandomBoard();
    setBoard(b);
    const newRobots = randomizeRobotPositions(b);
    setRobots(newRobots);
    setInitialRobots(newRobots.map(r => ({ ...r, position: { ...r.position } })));
    setActiveTarget(pickRandomTarget(b));
    setMoveHistory([]);
    setSolved(false);
    setSolverResult(null);
    setShowSolution(false);
    setOptimal(null);
    setFoundTargets([]);
  }, []);

  const handleSolve = useCallback(async () => {
    if (!activeTarget || solving) return;
    setSolving(true);
    const result = await solveAsync(board, initialRobots, activeTarget, {
      includeBlackRobot: false,
      includeDiagonalBarriers: false,
      requireRicochet: true,
    });
    setSolverResult(result);
    setSolving(false);
  }, [board, initialRobots, activeTarget, solving]);

  const handleShowSolution = useCallback(() => {
    if (!solverResult || solverResult.solution.length === 0) return;
    setShowSolution(true);
    setSolutionStep(0);
    // Reset to initial positions
    setRobots(initialRobots.map(r => ({ ...r, position: { ...r.position } })));
    setMoveHistory([]);
    setSolved(false);
  }, [solverResult, initialRobots]);

  const handleNextStep = useCallback(() => {
    if (!solverResult || !showSolution) return;
    if (solutionStep >= solverResult.solution.length) return;

    const move = solverResult.solution[solutionStep];
    const robotIndex = robots.findIndex(r => r.color === move.robotColor);
    if (robotIndex === -1) return;

    const { newRobots } = applyMove(board, robots, robotIndex, move.direction);
    setRobots(newRobots);
    setMoveHistory(prev => [...prev, move]);
    setSolutionStep(prev => prev + 1);
  }, [solverResult, showSolution, solutionStep, robots, board]);

  // Swipe support
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!touchStartRef.current || !selectedRobot) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) < 30) return; // Too small

    let direction: Direction;
    if (absDx > absDy) {
      direction = dx > 0 ? 1 : 3; // EAST : WEST
    } else {
      direction = dy > 0 ? 2 : 0; // SOUTH : NORTH
    }
    handleMove(direction);
    touchStartRef.current = null;
  }, [selectedRobot, handleMove]);

  // Keyboard support
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const dirMap: Record<string, Direction> = {
        ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3,
        w: 0, d: 1, s: 2, a: 3,
      };
      if (e.key in dirMap) {
        e.preventDefault();
        handleMove(dirMap[e.key]);
      }
      if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleMove, handleUndo]);

  const btnClass = "touch-target flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 active:scale-95 transition-all text-sm font-medium";

  return (
    <div className="min-h-screen bg-background flex flex-col safe-area-inset">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Play</h1>
        <div className="w-11" /> {/* Spacer for centering */}
      </div>

      {/* Game header */}
      <div className="px-3 pb-2">
        <GameHeader
          moveCount={moveHistory.length}
          activeTarget={activeTarget}
          startTime={startTime}
          solved={solved}
          optimalMoves={solverResult?.solution?.length ?? null}
        />
      </div>

      {/* Solved banner */}
      {solved && (
        <div className="mx-3 mb-2 px-4 py-3 bg-success/20 border border-success/30 rounded-xl text-center">
          <Trophy className="w-5 h-5 text-success inline-block mr-1.5" />
          <span className="text-success font-bold">Solved in {moveHistory.length} moves!</span>
          {!showSolution && (
            <div className="text-sm mt-1 text-foreground">
              {checking ? 'Checking the best path…'
                : optimal && optimal.optimal ? (
                  optimal.solution.length < moveHistory.length ? (
                    <>
                      Best path is <b>{optimal.solution.length}</b> moves.{' '}
                      <button className="underline font-semibold" onClick={() => { setSolverResult(optimal); setShowSolution(true); setSolutionStep(0); setRobots(initialRobots.map(r => ({ ...r, position: { ...r.position } }))); setMoveHistory([]); setSolved(false); }}>
                        Show me
                      </button>
                    </>
                  ) : <>That matches the best path. Perfect!</>
                ) : null}
            </div>
          )}
          <div className="mt-2 flex justify-center gap-2">
            {!allFound ? (
              <button onClick={handleNextTarget} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold active:scale-95">
                Next target ({foundTargets.length + 1}/{board.targets.length} found)
              </button>
            ) : (
              <button onClick={handleNewBoard} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold active:scale-95">
                All {board.targets.length} found! New board
              </button>
            )}
          </div>
        </div>
      )}

      {/* Board */}
      <div className="flex-1 flex items-center justify-center px-3"
>
        <BoardRenderer
          board={board}
          robots={robots}
          activeTarget={activeTarget}
          selectedRobot={selectedRobot}
          onRobotSelect={setSelectedRobot}
          onDirection={(c, d) => { setSelectedRobot(c); handleMove(d, c); }}
        />
      </div>

      {/* Controls bottom sheet */}
      <div className="px-3 pb-4 pt-3 space-y-3 bg-card/50 border-t border-border backdrop-blur-sm">
        {/* Direction pad */}
        <DirectionControls
          onMove={handleMove}
          disabled={!selectedRobot || solved}
          selectedRobot={selectedRobot}
        />

        {/* Action buttons */}
        <div className="flex flex-wrap justify-center gap-2">
          <button className={btnClass} onClick={handleUndo} disabled={moveHistory.length === 0}>
            <Undo2 className="w-4 h-4" /> Undo
          </button>
          <button className={btnClass} onClick={handleReset}>
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button className={btnClass} onClick={handleScramble}>
            <Shuffle className="w-4 h-4" /> New
          </button>
          <button className={btnClass} onClick={handleNewBoard}>
            <LayoutGrid className="w-4 h-4" /> New board
          </button>
          <button className={btnClass} onClick={handleSolve} disabled={solving || !activeTarget}>
            <Lightbulb className="w-4 h-4" /> {solving ? 'Solving...' : 'Solve'}
          </button>
          {solverResult && solverResult.solution.length > 0 && (
            <button className={btnClass} onClick={showSolution ? handleNextStep : handleShowSolution}>
              <Eye className="w-4 h-4" />
              {showSolution
                ? solutionStep >= solverResult.solution.length
                  ? 'Done'
                  : `Step ${solutionStep + 1}/${solverResult.solution.length}`
                : 'Show'}
            </button>
          )}
        </div>

        {/* Solver stats */}
        {solverResult && (
          <div className="text-center text-xs text-muted-foreground">
            {solverResult.optimal
              ? `Optimal: ${solverResult.solution.length} moves`
              : 'No solution found'}
            {' · '}{solverResult.nodesExplored.toLocaleString()} nodes
            {' · '}{solverResult.timeMs.toFixed(0)}ms
          </div>
        )}
      </div>
    </div>
  );
};

export default PlayMode;
