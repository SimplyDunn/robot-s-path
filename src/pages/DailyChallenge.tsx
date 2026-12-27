import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import BoardRenderer from '@/components/game/BoardRenderer';
import DirectionControls from '@/components/game/DirectionControls';
import GameHeader from '@/components/game/GameHeader';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { dayKey, findDailyPuzzle, type DailyPuzzle } from '@/engine/daily';
import { applyMove, isGoalReached } from '@/engine/movement';
import { loadDailyResult, saveDailyResult, type DailyResult } from '@/engine/persistence';
import { solveAsync } from '@/engine/solver';
import type { Direction, Move, Robot, RobotColor } from '@/engine/types';
import { useMoveKeys } from '@/hooks/useMoveKeys';

const moves = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`;
const btnClass = 'touch-target flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 active:scale-95 transition-all text-sm font-medium disabled:opacity-40 disabled:active:scale-100';

/** Page frame: loads the day's puzzle and moves on to the next one when the date changes. */
const DailyChallenge: React.FC = () => {
  const navigate = useNavigate();
  const [day, setDay] = useState(() => dayKey());
  const [puzzle, setPuzzle] = useState<DailyPuzzle | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // True while the player is part-way through, so midnight doesn't wipe their moves.
  const busy = useRef(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setPuzzle(null);
    setFailed(false);
    findDailyPuzzle(day, (board, robots, target, rules, options) =>
      solveAsync(board, robots, target, rules, options, { signal: ctrl.signal }))
      .then(p => { if (!ctrl.signal.aborted) setPuzzle(p); })
      .catch(() => { if (!ctrl.signal.aborted) setFailed(true); });
    return () => ctrl.abort();
  }, [day, tries]);

  // An installed app can stay open for days: check the date whenever it comes back into view.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && !busy.current) setDay(dayKey());
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const [y, m, d] = day.split('-').map(Number);
  const dateText = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="min-h-screen bg-background flex flex-col safe-area-inset">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="text-lg font-bold text-foreground leading-tight">Daily Challenge</h1>
          <p className="text-xs text-muted-foreground">{dateText}</p>
        </div>
        <div className="w-11" /> {/* Spacer for centering */}
      </div>

      {puzzle ? <DailyGame key={puzzle.day} puzzle={puzzle} busy={busy} /> : (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground" aria-live="polite">
          {failed ? (
            <>
              <p>Today's board couldn't be set up on this device.</p>
              <button className={btnClass} onClick={() => setTries(t => t + 1)}>Try again</button>
            </>
          ) : <p>Setting up today's board…</p>}
        </div>
      )}
    </div>
  );
};

const DailyGame: React.FC<{ puzzle: DailyPuzzle; busy: React.MutableRefObject<boolean> }> = ({ puzzle, busy }) => {
  const { day, board, target, solution } = puzzle;
  const [robots, setRobots] = useState<Robot[]>(puzzle.robots);
  const [history, setHistory] = useState<Move[]>([]);
  const [selected, setSelected] = useState<RobotColor | null>(null);
  const [solved, setSolved] = useState(false);
  const [startTime, setStartTime] = useState(() => Date.now());
  const [result, setResult] = useState<DailyResult>(() => loadDailyResult(day));
  const [watching, setWatching] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const optimum = solution.length;
  // The best possible count is a spoiler until the player has solved it or given up.
  const optimumKnown = result.best !== null || result.revealed;

  useEffect(() => {
    busy.current = history.length > 0 && !solved && !watching;
    return () => { busy.current = false; };
  }, [busy, history.length, solved, watching]);

  const record = useCallback((next: DailyResult) => {
    setResult(next);
    saveDailyResult(day, next);
  }, [day]);

  const handleMove = useCallback((direction: Direction, color?: RobotColor) => {
    const mover = color ?? selected;
    if (!mover || solved || watching) return;
    const index = robots.findIndex(r => r.color === mover);
    if (index === -1) return;
    const { newRobots, from, to, moved } = applyMove(board, robots, index, direction);
    if (!moved) return;

    const count = history.length + 1;
    setRobots(newRobots);
    setHistory([...history, { robotColor: mover, direction, from, to }]);
    if (isGoalReached(newRobots, target)) {
      setSolved(true);
      if (!result.revealed && (result.best === null || count < result.best)) record({ ...result, best: count });
    }
  }, [selected, solved, watching, robots, board, history, target, result, record]);

  const handleUndo = useCallback(() => {
    if (history.length === 0 || solved || watching) return;
    const last = history[history.length - 1];
    setRobots(robots.map(r => (r.color === last.robotColor ? { ...r, position: { ...last.from } } : r)));
    setHistory(history.slice(0, -1));
  }, [history, robots, solved, watching]);

  const restart = () => {
    setRobots(puzzle.robots);
    setHistory([]);
    setSelected(null);
    // The clock keeps going through a mid-game reset, but a finished round starts a new one.
    if (solved || watching) setStartTime(Date.now());
    setSolved(false);
    setWatching(false);
  };

  const watch = () => {
    restart();
    setWatching(true);
    if (!result.revealed) record({ ...result, revealed: true });
  };

  // Seeing the path can only spoil something if the player could still improve.
  const askToWatch = () => (result.revealed || result.best === optimum ? watch() : setConfirming(true));

  const nextStep = () => {
    const move = solution[history.length];
    if (!move) return;
    const index = robots.findIndex(r => r.color === move.robotColor);
    setRobots(applyMove(board, robots, index, move.direction).newRobots);
    setSelected(move.robotColor);
    setHistory([...history, move]);
  };

  useMoveKeys(handleMove, handleUndo);

  const watched = watching && history.length === optimum;

  return (
    <>
      <div className="px-3 pb-2">
        <GameHeader
          moveCount={history.length}
          activeTarget={target}
          startTime={startTime}
          solved={solved || watching}
          optimalMoves={optimumKnown ? optimum : null}
        />
      </div>

      {solved ? (
        <div className="mx-3 mb-2 px-4 py-3 bg-success/20 border border-success/30 rounded-xl text-center" aria-live="polite">
          <Trophy className="w-5 h-5 text-success inline-block mr-1.5" />
          <span className="text-success font-bold">Solved in {moves(history.length)}!</span>
          <p className="text-sm mt-1 text-foreground">
            {history.length === optimum
              ? <>That is the fewest possible. Perfect!</>
              : <>It can be done in <b>{optimum}</b>.</>}
            {result.revealed && ' This one was practice, because the best path was already shown.'}
          </p>
        </div>
      ) : (
        <p className="px-4 pb-2 text-center text-sm text-muted-foreground" aria-live="polite">
          {watching ? (watched ? `That's the best path: ${moves(optimum)}.` : 'Tap Next step to follow the best path.')
            : result.best !== null ? <>Your best today: <b className="text-foreground">{result.best}</b> · Fewest possible: <b className="text-foreground">{optimum}</b></>
            : result.revealed ? 'Best path shown. You can still practise this board.'
            : target.color === 'any' ? 'Get any robot to the swirl in as few moves as you can.'
            : `Get the ${target.color} robot to its glowing target in as few moves as you can.`}
        </p>
      )}

      <div className="flex-1 flex items-center justify-center px-3">
        <BoardRenderer
          board={board}
          robots={robots}
          activeTarget={target}
          selectedRobot={selected}
          onRobotSelect={setSelected}
          onDirection={solved || watching ? undefined : (c, d) => { setSelected(c); handleMove(d, c); }}
        />
      </div>

      <div className="px-3 pb-4 pt-3 space-y-3 bg-card/50 border-t border-border backdrop-blur-sm">
        <DirectionControls onMove={handleMove} disabled={!selected || solved || watching} selectedRobot={selected} />
        <div className="flex flex-wrap justify-center gap-2">
          {!watching && (
            <button className={btnClass} onClick={handleUndo} disabled={history.length === 0 || solved}>
              <Undo2 className="w-4 h-4" /> Undo
            </button>
          )}
          <button className={btnClass} onClick={restart} disabled={history.length === 0 && !watching}>
            <RotateCcw className="w-4 h-4" /> {solved || watching ? 'Play again' : 'Reset'}
          </button>
          {watching ? (
            <button className={btnClass} onClick={nextStep} disabled={watched}>
              <Eye className="w-4 h-4" /> {watched ? 'Done' : `Next step (${history.length + 1}/${optimum})`}
            </button>
          ) : (
            <button className={btnClass} onClick={askToWatch}>
              <Eye className="w-4 h-4" /> {optimumKnown ? 'Show best path' : 'Give up'}
            </button>
          )}
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Show the best path?</AlertDialogTitle>
            <AlertDialogDescription>
              {result.best === null
                ? "Today's challenge will count as not solved. You can still practise the board afterwards."
                : `Your best today stays at ${result.best}. Later tries won't count.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep trying</AlertDialogCancel>
            <AlertDialogAction onClick={watch}>Show me</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default DailyChallenge;
