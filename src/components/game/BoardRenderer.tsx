import React, { useMemo, useCallback } from 'react';
import type { Board, Robot, Target, ActiveTarget, RobotColor, TargetSymbol } from '@/engine/types';
import { WALL_N, WALL_E, WALL_S, WALL_W } from '@/engine/types';

interface BoardRendererProps {
  board: Board;
  robots: Robot[];
  activeTarget: ActiveTarget | null;
  selectedRobot: RobotColor | null;
  onRobotSelect: (color: RobotColor) => void;
  onCellTap?: (x: number, y: number) => void;
  animatingMove?: { robotColor: RobotColor; from: { x: number; y: number }; to: { x: number; y: number } } | null;
}

const ROBOT_HSL: Record<RobotColor, string> = {
  red: 'hsl(0, 85%, 55%)',
  blue: 'hsl(220, 85%, 55%)',
  green: 'hsl(145, 70%, 45%)',
  yellow: 'hsl(45, 95%, 55%)',
  black: 'hsl(0, 0%, 30%)',
};

const ROBOT_GLOW: Record<RobotColor, string> = {
  red: 'hsl(0, 85%, 55%)',
  blue: 'hsl(220, 85%, 55%)',
  green: 'hsl(145, 70%, 45%)',
  yellow: 'hsl(45, 95%, 55%)',
  black: 'hsl(0, 0%, 50%)',
};

function TargetIcon({ symbol, color, size = 0.4 }: { symbol: TargetSymbol | 'vortex'; color: string; size?: number }) {
  const cx = 0.5;
  const cy = 0.5;
  const r = size * 0.45;

  switch (symbol) {
    case 'circle':
      return <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={0.06} opacity={0.7} />;
    case 'triangle':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx - r * 0.87},${cy + r * 0.5} ${cx + r * 0.87},${cy + r * 0.5}`}
          fill="none" stroke={color} strokeWidth={0.06} opacity={0.7}
        />
      );
    case 'square':
      return (
        <rect
          x={cx - r * 0.7} y={cy - r * 0.7} width={r * 1.4} height={r * 1.4}
          fill="none" stroke={color} strokeWidth={0.06} opacity={0.7}
        />
      );
    case 'diamond':
      return (
        <polygon
          points={`${cx},${cy - r} ${cx + r * 0.7},${cy} ${cx},${cy + r} ${cx - r * 0.7},${cy}`}
          fill="none" stroke={color} strokeWidth={0.06} opacity={0.7}
        />
      );
    case 'vortex':
      return (
        <g>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={0.04} opacity={0.5} />
          <circle cx={cx} cy={cy} r={r * 0.5} fill="none" stroke={color} strokeWidth={0.04} opacity={0.7} />
        </g>
      );
    default:
      return null;
  }
}

const BoardRenderer: React.FC<BoardRendererProps> = ({
  board,
  robots,
  activeTarget,
  selectedRobot,
  onRobotSelect,
  onCellTap,
  animatingMove,
}) => {
  const walls = useMemo(() => {
    const lines: React.ReactNode[] = [];
    const cells = board.cells;

    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const w = cells[y][x];
        // Only draw south and east walls to avoid duplicates; draw north/west for border
        if (w & WALL_N && y === 0) {
          lines.push(
            <line key={`n-${x}-${y}`} x1={x} y1={y} x2={x + 1} y2={y}
              stroke="hsl(210, 25%, 80%)" strokeWidth={0.12} strokeLinecap="round" />
          );
        }
        if (w & WALL_W && x === 0) {
          lines.push(
            <line key={`w-${x}-${y}`} x1={x} y1={y} x2={x} y2={y + 1}
              stroke="hsl(210, 25%, 80%)" strokeWidth={0.12} strokeLinecap="round" />
          );
        }
        if (w & WALL_S) {
          lines.push(
            <line key={`s-${x}-${y}`} x1={x} y1={y + 1} x2={x + 1} y2={y + 1}
              stroke="hsl(210, 25%, 80%)" strokeWidth={0.12} strokeLinecap="round" />
          );
        }
        if (w & WALL_E) {
          lines.push(
            <line key={`e-${x}-${y}`} x1={x + 1} y1={y} x2={x + 1} y2={y + 1}
              stroke="hsl(210, 25%, 80%)" strokeWidth={0.12} strokeLinecap="round" />
          );
        }
      }
    }
    return lines;
  }, [board.cells]);

  const handleCellClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * 16);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * 16);

    // Check if a robot is at this position
    const robot = robots.find(r => r.position.x === x && r.position.y === y);
    if (robot) {
      onRobotSelect(robot.color);
      return;
    }

    onCellTap?.(x, y);
  }, [robots, onRobotSelect, onCellTap]);

  return (
    <div className="w-full max-w-[min(calc(100vw-1.5rem),500px)] mx-auto">
      <svg
        viewBox="0 0 16 16"
        className="w-full aspect-square rounded-lg"
        style={{ background: 'hsl(225, 30%, 14%)' }}
        onClick={handleCellClick}
      >
        {/* Grid lines */}
        {Array.from({ length: 17 }).map((_, i) => (
          <React.Fragment key={`grid-${i}`}>
            <line x1={i} y1={0} x2={i} y2={16} stroke="hsl(225, 20%, 22%)" strokeWidth={0.03} />
            <line x1={0} y1={i} x2={16} y2={i} stroke="hsl(225, 20%, 22%)" strokeWidth={0.03} />
          </React.Fragment>
        ))}

        {/* Center block */}
        <rect x={7} y={7} width={2} height={2} rx={0.1}
          fill="hsl(225, 25%, 22%)" stroke="hsl(210, 25%, 80%)" strokeWidth={0.1} />

        {/* Targets */}
        {board.targets.map((target) => {
          const isActive = activeTarget &&
            activeTarget.position.x === target.x && activeTarget.position.y === target.y;
          return (
            <g key={`target-${target.x}-${target.y}`}
              transform={`translate(${target.x}, ${target.y})`}
              opacity={isActive ? 1 : 0.5}
            >
              {isActive && (
                <rect x={0.05} y={0.05} width={0.9} height={0.9} rx={0.08}
                  fill={ROBOT_HSL[target.color]} opacity={0.15}>
                  <animate attributeName="opacity" values="0.1;0.25;0.1" dur="2s" repeatCount="indefinite" />
                </rect>
              )}
              <TargetIcon symbol={target.symbol} color={ROBOT_HSL[target.color]} />
            </g>
          );
        })}

        {/* Walls */}
        {walls}

        {/* Robots */}
        {robots.map((robot) => {
          const isSelected = selectedRobot === robot.color;
          const isAnimating = animatingMove?.robotColor === robot.color;
          const displayX = robot.position.x;
          const displayY = robot.position.y;

          return (
            <g key={robot.color} transform={`translate(${displayX + 0.5}, ${displayY + 0.5})`}
              style={{ cursor: 'pointer', transition: isAnimating ? 'none' : 'transform 0.15s ease-out' }}
            >
              {isSelected && (
                <circle cx={0} cy={0} r={0.45} fill="none"
                  stroke={ROBOT_GLOW[robot.color]} strokeWidth={0.06} opacity={0.5}>
                  <animate attributeName="r" values="0.42;0.48;0.42" dur="1.5s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.3;0.7;0.3" dur="1.5s" repeatCount="indefinite" />
                </circle>
              )}
              <circle cx={0} cy={0} r={0.35} fill={ROBOT_HSL[robot.color]}
                stroke={isSelected ? 'hsl(0, 0%, 100%)' : 'hsl(0, 0%, 0%)'} strokeWidth={isSelected ? 0.08 : 0.04}
                style={{ filter: isSelected ? `drop-shadow(0 0 0.15px ${ROBOT_GLOW[robot.color]})` : undefined }}
              />
              {/* Robot inner detail */}
              <circle cx={0} cy={-0.08} r={0.12} fill="hsl(0, 0%, 100%)" opacity={0.25} />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default BoardRenderer;
