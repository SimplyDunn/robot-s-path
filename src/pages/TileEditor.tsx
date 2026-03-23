import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Eraser } from 'lucide-react';
import { WALL_N, WALL_E, WALL_S, WALL_W } from '@/engine/types';
import type { RobotColor, TargetSymbol } from '@/engine/types';

type EditorTool = 'wall-n' | 'wall-e' | 'wall-s' | 'wall-w' | 'target' | 'eraser';

const TileEditor: React.FC = () => {
  const navigate = useNavigate();
  const [cells, setCells] = useState<number[][]>(() =>
    Array.from({ length: 8 }, () => Array(8).fill(0))
  );
  const [tool, setTool] = useState<EditorTool>('wall-s');
  const [targetColor, setTargetColor] = useState<RobotColor>('red');
  const [targetSymbol, setTargetSymbol] = useState<TargetSymbol>('circle');
  const [targets, setTargets] = useState<Array<{ x: number; y: number; color: RobotColor; symbol: TargetSymbol }>>([]);

  const handleCellClick = useCallback((x: number, y: number) => {
    if (tool === 'eraser') {
      setCells(prev => {
        const next = prev.map(r => [...r]);
        next[y][x] = 0;
        return next;
      });
      setTargets(prev => prev.filter(t => t.x !== x || t.y !== y));
      return;
    }
    if (tool === 'target') {
      setTargets(prev => {
        const existing = prev.findIndex(t => t.x === x && t.y === y);
        if (existing >= 0) {
          const next = [...prev];
          next[existing] = { x, y, color: targetColor, symbol: targetSymbol };
          return next;
        }
        return [...prev, { x, y, color: targetColor, symbol: targetSymbol }];
      });
      return;
    }

    const wallMap: Record<string, number> = {
      'wall-n': WALL_N, 'wall-e': WALL_E, 'wall-s': WALL_S, 'wall-w': WALL_W,
    };
    setCells(prev => {
      const next = prev.map(r => [...r]);
      next[y][x] ^= wallMap[tool]; // Toggle wall
      return next;
    });
  }, [tool, targetColor, targetSymbol]);

  const colors: RobotColor[] = ['red', 'blue', 'green', 'yellow'];
  const symbols: TargetSymbol[] = ['circle', 'triangle', 'square', 'diamond'];

  const robotColors: Record<RobotColor, string> = {
    red: 'hsl(0, 85%, 55%)', blue: 'hsl(220, 85%, 55%)',
    green: 'hsl(145, 70%, 45%)', yellow: 'hsl(45, 95%, 55%)', black: 'hsl(0,0%,30%)',
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Tile Editor</h1>
        <button className="touch-target flex items-center justify-center rounded-xl bg-primary text-primary-foreground px-3">
          <Save className="w-4 h-4" />
        </button>
      </div>

      {/* 8x8 Grid */}
      <div className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-[min(calc(100vw-2rem),360px)]">
          <svg viewBox="0 0 8 8" className="w-full aspect-square rounded-lg" style={{ background: 'hsl(225, 30%, 14%)' }}>
            {Array.from({ length: 9 }).map((_, i) => (
              <React.Fragment key={i}>
                <line x1={i} y1={0} x2={i} y2={8} stroke="hsl(225, 20%, 22%)" strokeWidth={0.03} />
                <line x1={0} y1={i} x2={8} y2={i} stroke="hsl(225, 20%, 22%)" strokeWidth={0.03} />
              </React.Fragment>
            ))}

            {/* Walls */}
            {cells.map((row, y) => row.map((cell, x) => (
              <React.Fragment key={`${x}-${y}`}>
                {cell & WALL_N ? <line x1={x} y1={y} x2={x + 1} y2={y} stroke="hsl(210,25%,80%)" strokeWidth={0.12} strokeLinecap="round" /> : null}
                {cell & WALL_E ? <line x1={x + 1} y1={y} x2={x + 1} y2={y + 1} stroke="hsl(210,25%,80%)" strokeWidth={0.12} strokeLinecap="round" /> : null}
                {cell & WALL_S ? <line x1={x} y1={y + 1} x2={x + 1} y2={y + 1} stroke="hsl(210,25%,80%)" strokeWidth={0.12} strokeLinecap="round" /> : null}
                {cell & WALL_W ? <line x1={x} y1={y} x2={x} y2={y + 1} stroke="hsl(210,25%,80%)" strokeWidth={0.12} strokeLinecap="round" /> : null}
              </React.Fragment>
            )))}

            {/* Targets */}
            {targets.map(t => (
              <circle key={`t-${t.x}-${t.y}`} cx={t.x + 0.5} cy={t.y + 0.5} r={0.25}
                fill={robotColors[t.color]} opacity={0.6} />
            ))}

            {/* Click zones */}
            {Array.from({ length: 8 }).map((_, y) =>
              Array.from({ length: 8 }).map((_, x) => (
                <rect key={`click-${x}-${y}`} x={x} y={y} width={1} height={1}
                  fill="transparent" onClick={() => handleCellClick(x, y)} style={{ cursor: 'pointer' }} />
              ))
            )}

            {/* Border */}
            <rect x={0} y={0} width={8} height={8} fill="none" stroke="hsl(210,25%,80%)" strokeWidth={0.12} />
          </svg>
        </div>
      </div>

      {/* Tool palette */}
      <div className="px-3 pb-4 pt-3 space-y-3 bg-card/50 border-t border-border">
        <div className="flex flex-wrap justify-center gap-2">
          {(['wall-n', 'wall-e', 'wall-s', 'wall-w'] as EditorTool[]).map(t => (
            <button key={t} onClick={() => setTool(t)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${tool === t ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>
              Wall {t.split('-')[1].toUpperCase()}
            </button>
          ))}
          <button onClick={() => setTool('target')}
            className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${tool === 'target' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>
            Target
          </button>
          <button onClick={() => setTool('eraser')}
            className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${tool === 'eraser' ? 'bg-destructive text-destructive-foreground' : 'bg-secondary text-secondary-foreground'}`}>
            <Eraser className="w-4 h-4 inline" /> Erase
          </button>
        </div>

        {tool === 'target' && (
          <div className="flex gap-4 justify-center">
            <div className="flex gap-1">
              {colors.map(c => (
                <button key={c} onClick={() => setTargetColor(c)}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${targetColor === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                  style={{ background: robotColors[c] }} />
              ))}
            </div>
            <div className="flex gap-1">
              {symbols.map(s => (
                <button key={s} onClick={() => setTargetSymbol(s)}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm border-2 transition-all ${targetSymbol === s ? 'border-foreground bg-secondary' : 'border-transparent bg-muted'}`}>
                  {{ circle: '●', triangle: '▲', square: '■', diamond: '◆' }[s]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TileEditor;
