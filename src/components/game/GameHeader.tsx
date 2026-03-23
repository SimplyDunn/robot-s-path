import React, { useEffect, useState } from 'react';
import { Timer, Hash } from 'lucide-react';
import type { ActiveTarget, RobotColor, TargetSymbol } from '@/engine/types';

interface GameHeaderProps {
  moveCount: number;
  activeTarget: ActiveTarget | null;
  startTime: number;
  solved: boolean;
  optimalMoves: number | null;
}

const SYMBOL_LABELS: Record<TargetSymbol | 'vortex', string> = {
  circle: '●',
  triangle: '▲',
  square: '■',
  diamond: '◆',
  vortex: '✦',
};

const COLOR_CLASSES: Record<RobotColor | 'any', string> = {
  red: 'text-robot-red',
  blue: 'text-robot-blue',
  green: 'text-robot-green',
  yellow: 'text-robot-yellow',
  black: 'text-muted-foreground',
  any: 'text-primary',
};

const GameHeader: React.FC<GameHeaderProps> = ({
  moveCount,
  activeTarget,
  startTime,
  solved,
  optimalMoves,
}) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (solved) return;
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime, solved]);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  return (
    <div className="flex items-center justify-between px-4 py-3 bg-card rounded-xl border border-border">
      {/* Target */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Target</span>
        {activeTarget ? (
          <span className={`text-xl ${COLOR_CLASSES[activeTarget.color]}`}>
            {SYMBOL_LABELS[activeTarget.symbol]}
          </span>
        ) : (
          <span className="text-muted-foreground text-sm">None</span>
        )}
      </div>

      {/* Move counter */}
      <div className="flex items-center gap-1.5">
        <Hash className="w-4 h-4 text-muted-foreground" />
        <span className="text-lg font-bold tabular-nums text-foreground">{moveCount}</span>
        {optimalMoves !== null && (
          <span className="text-xs text-muted-foreground">/ {optimalMoves}</span>
        )}
      </div>

      {/* Timer */}
      <div className="flex items-center gap-1.5">
        <Timer className="w-4 h-4 text-muted-foreground" />
        <span className="text-lg font-mono tabular-nums text-foreground">
          {minutes}:{seconds.toString().padStart(2, '0')}
        </span>
      </div>
    </div>
  );
};

export default GameHeader;
