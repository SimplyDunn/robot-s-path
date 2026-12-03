import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Check, Lightbulb, Play, Shuffle, Square } from 'lucide-react';
import BoardRenderer from '@/components/game/BoardRenderer';
import BoardScanner from '@/components/game/BoardScanner';
import type { BoardReading } from '@/engine/vision/recognize';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { assembleBoard, hasFullTargetSet } from '@/engine/boardAssembly';
import { loadRules, loadSettings, loadTileLibrary, saveSettings } from '@/engine/persistence';
import { randomizeRobotPositions } from '@/engine/sampleData';
import { describeResult } from '@/engine/solver';
import { useSolver, progressText } from '@/hooks/useSolver';
import { DIR_NAMES, robotColorsFor } from '@/engine/types';
import type { ActiveTarget, Robot, RobotColor, SolverResult, TileSide } from '@/engine/types';

const SYMBOL_NAMES: Record<string, string> = { circle: 'moon', triangle: 'triangle', square: 'planet', diamond: 'star' };
const SLOT_NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const HSL: Record<string, string> = {
  red: 'hsl(0, 85%, 55%)', blue: 'hsl(220, 85%, 55%)', green: 'hsl(145, 70%, 45%)', yellow: 'hsl(45, 95%, 55%)',
  black: 'hsl(0, 0%, 12%)',
};
/** Text colour for a robot's name; black text would vanish on the dark card. */
const textColour = (c: RobotColor) => (c === 'black' ? 'hsl(0, 0%, 72%)' : HSL[c]);

const BoardBuilder: React.FC = () => {
  const navigate = useNavigate();
  const tiles = useMemo<TileSide[]>(() => {
    let custom: TileSide[] = [];
    try { custom = loadTileLibrary(); } catch { /* ignore */ }
    return [...DEFAULT_TILES, ...custom];
  }, []);
  const [slots, setSlots] = useState<string[]>(() => ['1B', '2B', '3B', '4B']);
  const chosen = slots.map(id => tiles.find(t => t.id === id)).filter(Boolean) as TileSide[];
  const board = useMemo(() => assembleBoard(chosen), [slots.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rules, setRules] = useState(loadRules);
  const colours = robotColorsFor(rules.includeBlackRobot);
  const [robots, setRobots] = useState<Robot[]>(() => randomizeRobotPositions(board, rules.includeBlackRobot));
  // Swapping in a side with diagonals can leave a robot standing on one; move it off.
  useEffect(() => {
    const onDiagonal = (r: Robot) => board.barriers.some(b => b.x === r.position.x && b.y === r.position.y);
    setRobots(prev => {
      if (!prev.some(onDiagonal)) return prev;
      const spare = randomizeRobotPositions(board).map(r => r.position)
        .filter(p => !prev.some(r => r.position.x === p.x && r.position.y === p.y));
      return prev.map(r => (onDiagonal(r) && spare.length ? { ...r, position: spare.pop()! } : r));
    });
  }, [board]);
  const [placing, setPlacing] = useState<RobotColor | 'target'>('red');
  const [target, setTarget] = useState<ActiveTarget | null>(null);
  const [result, setResult] = useState<SolverResult | null>(null);
  const solver = useSolver();
  const solving = solver.solving;
  // A change to the board, robots or target makes a running solve out of date.
  const { stop: stopSolver } = solver;
  useEffect(() => { stopSolver(); }, [board, robots, target, stopSolver]);
  const [scanFile, setScanFile] = useState<File | null>(null);
  // The last photo, kept so the player can redo it with hand-placed corners.
  const [lastScan, setLastScan] = useState<File | null>(null);
  const [manualScan, setManualScan] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [scanPhoto, setScanPhoto] = useState<string | null>(null);
  // What the photo reader wasn't sure about, until the player confirms or fixes it.
  const [unsureRobots, setUnsureRobots] = useState<RobotColor[]>([]);
  const [unsureSlots, setUnsureSlots] = useState<number[]>([]);

  const handleReading = (reading: BoardReading, photo: string) => {
    setLastScan(scanFile);
    setScanFile(null);
    setScanPhoto(photo);
    setSlots(reading.slots.map(s => s.tile.id));
    let nextRobots: Robot[] = robots.map(r => {
      const seen = reading.robots.find(x => x.color === r.color)?.position;
      return seen ? { ...r, position: seen } : r;
    });
    // A black robot in the photo puts it in play, where the photo shows it.
    if (reading.black) {
      nextRobots = [...nextRobots.filter(r => r.color !== 'black'), { color: 'black', position: reading.black.position }];
      if (!rules.includeBlackRobot) {
        saveSettings({ ...loadSettings(), includeBlackRobot: true });
        setRules({ ...rules, includeBlackRobot: true });
      }
    }
    setRobots(nextRobots);
    // A chip lying on the centre block is this round's target.
    const chip = reading.target;
    setTarget(chip ? { position: chip.position, color: chip.color, symbol: chip.symbol, type: chip.symbol === 'vortex' ? 'vortex' : 'colored' } : null);
    setResult(null);
    const chipName = chip ? (chip.color === 'any' ? 'the wild target' : `the ${chip.color} ${SYMBOL_NAMES[chip.symbol] ?? chip.symbol} target`) : '';
    const robotsToCheck: RobotColor[] = reading.robots.filter(r => !r.sure).map(r => r.color);
    // Black is in play but the photo didn't clearly show it (or not for certain): ask where it is.
    if (nextRobots.some(r => r.color === 'black') && !reading.black?.sure) robotsToCheck.push('black');
    const slotsToCheck = reading.slots.flatMap((s, i) => (s.sure ? [] : [i]));
    setUnsureRobots(robotsToCheck);
    setUnsureSlots(slotsToCheck);
    setPlacing(robotsToCheck[0] ?? 'target');
    if (robotsToCheck.length === 0 && slotsToCheck.length === 0) {
      setScanMsg(`Read ${reading.slots.map(s => s.tile.name).join(', ')} and all ${nextRobots.length} robots. ${chip ? `Target from the centre chip: ${chipName}${chip.sure ? '' : ' (please check it is ringed on the right symbol)'}.` : 'Tap the target symbol.'}`);
    } else {
      const parts: string[] = [];
      if (slotsToCheck.length) parts.push(`check the ${slotsToCheck.map(i => SLOT_NAMES[i].toLowerCase()).join(', ')} board side${slotsToCheck.length > 1 ? 's' : ''} (highlighted)`);
      if (robotsToCheck.length) parts.push(`check the robots marked "?": tap one if it is right, or tap its real square`);
      if (chip) parts.push(`check the target is ${chipName}`);
      setScanMsg(`Not sure about everything. Please ${parts.join(', and ')}. Compare with your photo below.`);
    }
  };

  // Tapping a "?" robot confirms it is where the reader put it.
  const handleRobotTap = (c: RobotColor) => {
    if (!unsureRobots.includes(c)) return setPlacing(c);
    const rest = unsureRobots.filter(x => x !== c);
    setUnsureRobots(rest);
    setPlacing(rest[0] ?? 'target');
  };

  const confirmScan = () => {
    setUnsureRobots([]); setUnsureSlots([]); setPlacing('target');
    setScanMsg(target ? 'Board confirmed.' : 'Board confirmed. Tap the target symbol.');
  };

  const pieceOf = (id: string) => { const t = tiles.find(x => x.id === id); return t?.pieceId ?? id; };
  const setSlot = (i: number, id: string) => {
    setSlots(prev => prev.map((s, j) => (j === i ? id : s)));
    setUnsureSlots(prev => prev.filter(j => j !== i));
    setTarget(null); setResult(null);
  };

  const handleCellTap = (x: number, y: number) => {
    setResult(null);
    if (placing === 'target') {
      const t = board.targets.find(g => g.x === x && g.y === y);
      if (t) setTarget({ position: { x, y }, color: t.type === 'vortex' ? 'any' : t.color, symbol: t.symbol, type: t.type });
      return;
    }
    if ((x === 7 || x === 8) && (y === 7 || y === 8)) return;
    if (robots.some(r => r.position.x === x && r.position.y === y)) return;
    if (board.barriers.some(b => b.x === x && b.y === y)) return; // robots never stop on a diagonal
    setRobots(prev => prev.map(r => (r.color === placing ? { ...r, position: { x, y } } : r)));
    if (unsureRobots.length) {
      // After a scan, step through only the robots that still need checking.
      const rest = unsureRobots.filter(c => c !== placing);
      setUnsureRobots(rest);
      setPlacing(rest[0] ?? 'target');
      return;
    }
    const next = colours[colours.indexOf(placing) + 1];
    setPlacing(next ?? 'target');
  };

  const handleSolve = async () => {
    if (!target) return;
    setResult(null);
    const r = await solver.run(board, robots, target, rules);
    if (r.stopReason !== 'stopped') setResult(r);
  };

  // Like the real game: robots stay where the solution left them, then a new target is chosen.
  const nextRound = () => {
    if (!result) return;
    setRobots(prev => prev.map(r => {
      const last = [...result.solution].reverse().find(m => m.robotColor === r.color);
      return last ? { ...r, position: { ...last.to } } : r;
    }));
    setTarget(null); setResult(null); setPlacing('target');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Physical sets differ: let the player add or remove the black robot right here.
  const toggleBlack = () => {
    const on = !rules.includeBlackRobot;
    saveSettings({ ...loadSettings(), includeBlackRobot: on });
    setRules({ ...rules, includeBlackRobot: on });
    setResult(null);
    if (on) {
      const taken = new Set(robots.map(r => `${r.position.x},${r.position.y}`));
      const free = Array.from({ length: 256 }, (_, i) => ({ x: i % 16, y: Math.floor(i / 16) }))
        .filter(p => !taken.has(`${p.x},${p.y}`) && !((p.x === 7 || p.x === 8) && (p.y === 7 || p.y === 8))
          && !board.barriers.some(b => b.x === p.x && b.y === p.y));
      setRobots([...robots, { color: 'black', position: free[Math.floor(Math.random() * free.length)] }]);
      setPlacing('black');
    } else {
      setRobots(robots.filter(r => r.color !== 'black'));
      setUnsureRobots(prev => prev.filter(c => c !== 'black'));
      if (placing === 'black') setPlacing('target');
    }
  };

  const duplicatePiece = new Set(slots.map(pieceOf)).size < 4;
  const btn = 'flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold active:scale-95 transition-all disabled:opacity-40';

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Board Builder</h1>
        <div className="w-11" />
      </div>

      <div className="px-3 pb-2 max-w-[500px] mx-auto w-full">
        <div className="flex gap-2">
          <label className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground font-semibold cursor-pointer active:scale-95 transition-all">
            <Camera className="w-5 h-5" /> Take photo
            <input type="file" accept="image/*" capture="environment" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) { setManualScan(false); setScanFile(f); } e.target.value = ''; }} />
          </label>
          <label className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-secondary text-secondary-foreground font-semibold cursor-pointer active:scale-95 transition-all">
            Upload photo
            <input type="file" accept="image/*" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) { setManualScan(false); setScanFile(f); } e.target.value = ''; }} />
          </label>
        </div>
        {scanMsg && <p className={`text-xs text-center mt-1 ${unsureRobots.length || unsureSlots.length ? 'text-warning' : 'text-muted-foreground'}`}>{scanMsg}</p>}
        {(unsureRobots.length > 0 || unsureSlots.length > 0) && (
          <button onClick={confirmScan} className="mt-1 mx-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold">
            <Check className="w-4 h-4" /> It all looks right
          </button>
        )}
      </div>

      <div className="px-3 grid grid-cols-2 gap-2 max-w-[500px] mx-auto w-full">
        {SLOT_NAMES.map((name, i) => (
          <label key={name} className="text-xs text-muted-foreground">
            {name}
            <select value={slots[i]} onChange={e => setSlot(i, e.target.value)} aria-label={`${name} quadrant`}
              className={`mt-1 w-full rounded-lg bg-secondary text-foreground px-2 py-2 text-sm ${unsureSlots.includes(i) ? 'ring-2 ring-warning' : ''}`}>
              {tiles.map(t => (
                <option key={t.id} value={t.id}
                  disabled={t.id !== slots[i] && slots.some((s, j) => j !== i && pieceOf(s) === (t.pieceId ?? t.id))}>
                  {t.name}{t.setType === 'custom' ? ' (custom)' : ''}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {(duplicatePiece || !hasFullTargetSet(chosen)) && (
        <p className="text-xs text-warning text-center mt-1 px-3">
          {duplicatePiece ? 'Two sides of the same piece are selected.' : 'This layout is missing some symbols.'}
        </p>
      )}

      <div className="px-3 py-3">
        <BoardRenderer board={board} robots={robots} activeTarget={target} selectedRobot={placing === 'target' ? null : placing}
          onRobotSelect={handleRobotTap} onCellTap={handleCellTap} flaggedRobots={unsureRobots} />
        {scanPhoto && (
          <details className="max-w-[520px] mx-auto mt-2 text-xs text-muted-foreground">
            <summary className="cursor-pointer text-center">Compare with your photo</summary>
            <img src={scanPhoto} alt="Your board photo, straightened" className="w-full rounded-xl mt-2" />
          </details>
        )}
        {scanPhoto && lastScan && (
          <button onClick={() => { setManualScan(true); setScanFile(lastScan); }}
            className="block mx-auto mt-1 text-xs text-muted-foreground underline">
            Board read wrong? Set the corners by hand
          </button>
        )}
      </div>

      <div className="px-3 pb-4 space-y-3 max-w-[500px] mx-auto w-full">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">Tap board to place:</span>
          {colours.map(c => (
            <button key={c} onClick={() => setPlacing(c)} aria-label={`Place ${c} robot`}
              className={`w-9 h-9 rounded-full border-2 ${placing === c ? 'border-foreground scale-110' : c === 'black' ? 'border-muted-foreground/60' : 'border-transparent'}`}
              style={{ background: HSL[c] }} />
          ))}
          <button onClick={() => setPlacing('target')}
            className={`px-3 h-9 rounded-lg text-xs font-semibold border-2 ${placing === 'target' ? 'border-foreground bg-secondary' : 'border-transparent bg-muted'}`}>
            Target
          </button>
        </div>
        <button onClick={toggleBlack} className="mx-auto block text-xs text-muted-foreground underline">
          {rules.includeBlackRobot ? 'Remove the black robot (my set has no black robot)' : 'Add the black robot'}
        </button>
        <p className="text-xs text-center text-muted-foreground">
          {placing === 'target' ? (target ? 'Target chosen. Tap another symbol to change it.' : 'Tap a symbol on the board to choose the target.') : `Tap where the ${placing} robot is.`}
        </p>

        <div className="flex justify-center gap-2 flex-wrap">
          <button className={`${btn} bg-secondary text-secondary-foreground`} onClick={() => { setRobots(randomizeRobotPositions(board, rules.includeBlackRobot)); setUnsureRobots([]); setResult(null); }}>
            <Shuffle className="w-4 h-4" /> Random robots
          </button>
          {solving ? (
            <button className={`${btn} bg-secondary text-secondary-foreground`} onClick={solver.stop}>
              <Square className="w-4 h-4" /> Stop
            </button>
          ) : (
            <button className={`${btn} bg-secondary text-secondary-foreground`} disabled={!target} onClick={handleSolve}>
              <Lightbulb className="w-4 h-4" /> Best solution
            </button>
          )}
          <button className={`${btn} bg-primary text-primary-foreground`} disabled={!target}
            onClick={() => navigate('/play', { state: { board, robots, target } })}>
            <Play className="w-4 h-4" /> Play this
          </button>
        </div>

        {solving && <p className="text-center text-sm text-muted-foreground" aria-live="polite">{progressText(solver.progress)}</p>}

        {result && (
          <div className="bg-card border border-border rounded-xl p-3 text-sm">
            {result.optimal && result.solution.length > 0 ? (
              <>
                <p className="font-semibold text-foreground mb-1">Best: {result.solution.length} moves</p>
                <ol className="list-decimal list-inside text-muted-foreground space-y-0.5">
                  {result.solution.map((m, i) => (
                    <li key={i}><span style={{ color: textColour(m.robotColor) }} className="font-semibold capitalize">{m.robotColor}</span> {DIR_NAMES[m.direction]}</li>
                  ))}
                </ol>
                <button onClick={nextRound} className={`${btn} bg-primary text-primary-foreground mt-3 w-full`}>
                  Next round: move robots there, pick a new target
                </button>
              </>
            ) : <p className="text-muted-foreground">{describeResult(result)}.</p>}
          </div>
        )}
      </div>
      {scanFile && <BoardScanner key={`${scanFile.name}-${scanFile.lastModified}-${manualScan}`} file={scanFile} tiles={tiles} manual={manualScan} onRead={handleReading} onCancel={() => setScanFile(null)} />}
    </div>
  );
};

export default BoardBuilder;

