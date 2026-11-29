import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Lightbulb, Play, Shuffle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { matchQuadrants, scanRobots, type ScanResult } from '@/engine/scanMatch';
import BoardRenderer from '@/components/game/BoardRenderer';
import { DEFAULT_TILES } from '@/engine/defaultTiles';
import { assembleBoard, hasFullTargetSet } from '@/engine/boardAssembly';
import { loadTileLibrary } from '@/engine/persistence';
import { randomizeRobotPositions } from '@/engine/sampleData';
import { solveAsync } from '@/engine/solver';
import { DIR_NAMES, ROBOT_COLORS } from '@/engine/types';
import type { ActiveTarget, Robot, RobotColor, SolverResult, TileSide } from '@/engine/types';

const SLOT_NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const HSL: Record<string, string> = {
  red: 'hsl(0, 85%, 55%)', blue: 'hsl(220, 85%, 55%)', green: 'hsl(145, 70%, 45%)', yellow: 'hsl(45, 95%, 55%)',
};

const BoardBuilder: React.FC = () => {
  const navigate = useNavigate();
  const tiles = useMemo<TileSide[]>(() => {
    let custom: TileSide[] = [];
    try { custom = loadTileLibrary(); } catch { /* ignore */ }
    return [...DEFAULT_TILES, ...custom];
  }, []);
  const [slots, setSlots] = useState<string[]>(() => tiles.slice(0, 4).map(t => t.id));
  const chosen = slots.map(id => tiles.find(t => t.id === id)).filter(Boolean) as TileSide[];
  const board = useMemo(() => assembleBoard(chosen), [slots.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const [robots, setRobots] = useState<Robot[]>(() => randomizeRobotPositions(board));
  const [placing, setPlacing] = useState<RobotColor | 'target'>('red');
  const [target, setTarget] = useState<ActiveTarget | null>(null);
  const [result, setResult] = useState<SolverResult | null>(null);
  const [solving, setSolving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setScanning(true); setScanMsg(null);
    try {
      const image = await shrinkImage(file);
      const { data, error } = await supabase.functions.invoke<ScanResult & { error?: string }>('scan-board', { body: { image } });
      if (error || !data || data.error) throw new Error(data?.error ?? 'Could not read the photo. Try again.');
      const quads = matchQuadrants(tiles, data);
      if (!quads) throw new Error('No matching board pieces found.');
      setSlots(quads.map(t => t.id));
      setRobots(prev => scanRobots(data, prev));
      setTarget(null); setResult(null); setPlacing('target');
      setScanMsg(`Found ${quads.map(t => t.name).join(', ')}. Check the robots, then tap the target.`);
    } catch (e) {
      setScanMsg(e instanceof Error ? e.message : 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const pieceOf = (id: string) => { const t = tiles.find(x => x.id === id); return t?.pieceId ?? id; };
  const setSlot = (i: number, id: string) => {
    setSlots(prev => prev.map((s, j) => (j === i ? id : s)));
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
    setRobots(prev => prev.map(r => (r.color === placing ? { ...r, position: { x, y } } : r)));
    const next = ROBOT_COLORS[ROBOT_COLORS.indexOf(placing) + 1];
    setPlacing(next ?? 'target');
  };

  const handleSolve = async () => {
    if (!target) return;
    setSolving(true);
    setResult(await solveAsync(board, robots, target, { includeBlackRobot: false, includeDiagonalBarriers: false, requireRicochet: true }));
    setSolving(false);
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
        <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold cursor-pointer active:scale-95 transition-all ${scanning ? 'opacity-60 pointer-events-none' : ''}`}>
          <Camera className="w-5 h-5" /> {scanning ? 'Reading photo…' : 'Scan board photo'}
          <input type="file" accept="image/*" capture="environment" className="hidden"
            onChange={e => { handlePhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {scanMsg && <p className="text-xs text-center text-muted-foreground mt-1">{scanMsg}</p>}
      </div>

      <div className="px-3 grid grid-cols-2 gap-2 max-w-[500px] mx-auto w-full">
        {SLOT_NAMES.map((name, i) => (
          <label key={name} className="text-xs text-muted-foreground">
            {name}
            <select value={slots[i]} onChange={e => setSlot(i, e.target.value)} aria-label={`${name} quadrant`}
              className="mt-1 w-full rounded-lg bg-secondary text-foreground px-2 py-2 text-sm">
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
          onRobotSelect={c => setPlacing(c)} onCellTap={handleCellTap} />
      </div>

      <div className="px-3 pb-4 space-y-3 max-w-[500px] mx-auto w-full">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">Tap board to place:</span>
          {ROBOT_COLORS.map(c => (
            <button key={c} onClick={() => setPlacing(c)} aria-label={`Place ${c} robot`}
              className={`w-9 h-9 rounded-full border-2 ${placing === c ? 'border-foreground scale-110' : 'border-transparent'}`}
              style={{ background: HSL[c] }} />
          ))}
          <button onClick={() => setPlacing('target')}
            className={`px-3 h-9 rounded-lg text-xs font-semibold border-2 ${placing === 'target' ? 'border-foreground bg-secondary' : 'border-transparent bg-muted'}`}>
            Target
          </button>
        </div>
        <p className="text-xs text-center text-muted-foreground">
          {placing === 'target' ? (target ? 'Target chosen. Tap another symbol to change it.' : 'Tap a symbol on the board to choose the target.') : `Tap where the ${placing} robot is.`}
        </p>

        <div className="flex justify-center gap-2 flex-wrap">
          <button className={`${btn} bg-secondary text-secondary-foreground`} onClick={() => { setRobots(randomizeRobotPositions(board)); setResult(null); }}>
            <Shuffle className="w-4 h-4" /> Random robots
          </button>
          <button className={`${btn} bg-secondary text-secondary-foreground`} disabled={!target || solving} onClick={handleSolve}>
            <Lightbulb className="w-4 h-4" /> {solving ? 'Solving…' : 'Best solution'}
          </button>
          <button className={`${btn} bg-primary text-primary-foreground`} disabled={!target}
            onClick={() => navigate('/play', { state: { board, robots, target } })}>
            <Play className="w-4 h-4" /> Play this
          </button>
        </div>

        {result && (
          <div className="bg-card border border-border rounded-xl p-3 text-sm">
            {result.optimal && result.solution.length > 0 ? (
              <>
                <p className="font-semibold text-foreground mb-1">Best: {result.solution.length} moves</p>
                <ol className="list-decimal list-inside text-muted-foreground space-y-0.5">
                  {result.solution.map((m, i) => (
                    <li key={i}><span style={{ color: HSL[m.robotColor] }} className="font-semibold capitalize">{m.robotColor}</span> {DIR_NAMES[m.direction]}</li>
                  ))}
                </ol>
              </>
            ) : <p className="text-muted-foreground">No solution found.</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export default BoardBuilder;

async function shrinkImage(file: File, max = 1600): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
