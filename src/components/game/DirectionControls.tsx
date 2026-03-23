import React from 'react';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import type { Direction } from '@/engine/types';
import { NORTH, EAST, SOUTH, WEST } from '@/engine/types';

interface DirectionControlsProps {
  onMove: (direction: Direction) => void;
  disabled?: boolean;
  selectedRobot: string | null;
}

const ROBOT_BORDER_COLORS: Record<string, string> = {
  red: 'border-robot-red/50',
  blue: 'border-robot-blue/50',
  green: 'border-robot-green/50',
  yellow: 'border-robot-yellow/50',
  black: 'border-muted-foreground/50',
};

const DirectionControls: React.FC<DirectionControlsProps> = ({ onMove, disabled, selectedRobot }) => {
  const borderClass = selectedRobot ? ROBOT_BORDER_COLORS[selectedRobot] || 'border-border' : 'border-border';

  const btnClass = `touch-target flex items-center justify-center rounded-xl
    bg-secondary hover:bg-secondary/80 active:scale-95
    transition-all duration-100 border-2 ${borderClass}
    disabled:opacity-30 disabled:active:scale-100`;

  return (
    <div className="grid grid-cols-3 gap-2 w-fit mx-auto" role="group" aria-label="Direction controls">
      <div />
      <button className={btnClass} onClick={() => onMove(NORTH)} disabled={disabled} aria-label="Move North">
        <ArrowUp className="w-6 h-6 text-foreground" />
      </button>
      <div />
      <button className={btnClass} onClick={() => onMove(WEST)} disabled={disabled} aria-label="Move West">
        <ArrowLeft className="w-6 h-6 text-foreground" />
      </button>
      <div className="touch-target flex items-center justify-center rounded-xl bg-muted/50">
        <div className={`w-3 h-3 rounded-full ${selectedRobot ? '' : 'bg-muted-foreground/30'}`}
          style={selectedRobot ? { background: `hsl(var(--robot-${selectedRobot}))` } : undefined} />
      </div>
      <button className={btnClass} onClick={() => onMove(EAST)} disabled={disabled} aria-label="Move East">
        <ArrowRight className="w-6 h-6 text-foreground" />
      </button>
      <div />
      <button className={btnClass} onClick={() => onMove(SOUTH)} disabled={disabled} aria-label="Move South">
        <ArrowDown className="w-6 h-6 text-foreground" />
      </button>
      <div />
    </div>
  );
};

export default DirectionControls;
