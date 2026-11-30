import React, { useMemo, useRef } from 'react';
import type { Board, Robot, ActiveTarget, RobotColor, TargetSymbol, Direction } from '@/engine/types';
import { WALL_N, WALL_E, WALL_S, WALL_W } from '@/engine/types';
import { computePath } from '@/engine/movement';

interface BoardRendererProps {
  board: Board;
  robots: Robot[];
  activeTarget: ActiveTarget | null;
  selectedRobot: RobotColor | null;
  onRobotSelect: (color: RobotColor) => void;
  onCellTap?: (x: number, y: number) => void;
  /** When set, tapping in line with the selected robot or dragging a robot moves it. */
  onDirection?: (color: RobotColor, direction: Direction) => void;
  animatingMove?: { robotColor: RobotColor; from: { x: number; y: number }; to: { x: number; y: number } } | null;
  /** Robots the photo reader wasn't sure about: drawn with a dashed ring and a "?" until confirmed. */
  flaggedRobots?: RobotColor[];
}

const ROBOT_HSL: Record<RobotColor, string> = {
  red: 'hsl(0, 85%, 58%)', blue: 'hsl(218, 90%, 60%)', green: 'hsl(145, 70%, 46%)',
  yellow: 'hsl(45, 95%, 55%)', black: 'hsl(0, 0%, 35%)',
};
const ROBOT_DARK: Record<RobotColor, string> = {
  red: 'hsl(0, 75%, 35%)', blue: 'hsl(220, 75%, 35%)', green: 'hsl(145, 65%, 25%)',
  yellow: 'hsl(40, 85%, 35%)', black: 'hsl(0, 0%, 12%)',
};
const WALL = 'hsl(38, 45%, 82%)';
/** Outline and move-hint colour: the black robot gets a light one so it shows up on the dark board. */
const ROBOT_EDGE = (c: RobotColor) => (c === 'black' ? 'hsl(0, 0%, 78%)' : ROBOT_DARK[c]);
const ROBOT_HINT = (c: RobotColor) => (c === 'black' ? 'hsl(0, 0%, 85%)' : ROBOT_HSL[c]);

function TargetIcon({ symbol, color, r = 0.2 }: { symbol: TargetSymbol | 'vortex'; color: string; r?: number }) {
  const p = { fill: color, fillOpacity: 0.35, stroke: color, strokeWidth: 0.05, strokeLinejoin: 'round' as const };
  switch (symbol) {
    case 'circle': return <circle cx={0.5} cy={0.5} r={r} {...p} />;
    case 'triangle': return <polygon points={`0.5,${0.5 - r} ${0.5 - r * 0.95},${0.5 + r * 0.7} ${0.5 + r * 0.95},${0.5 + r * 0.7}`} {...p} />;
    case 'square': return <rect x={0.5 - r * 0.8} y={0.5 - r * 0.8} width={r * 1.6} height={r * 1.6} rx={0.03} {...p} />;
    case 'diamond': return <polygon points={`0.5,${0.5 - r * 1.1} ${0.5 + r * 0.8},0.5 0.5,${0.5 + r * 1.1} ${0.5 - r * 0.8},0.5`} {...p} />;
    case 'vortex': return (
      <g fill="none" strokeWidth={0.05}>
        <circle cx={0.5} cy={0.5} r={r} stroke="hsl(0,85%,60%)" />
        <circle cx={0.5} cy={0.5} r={r * 0.68} stroke="hsl(218,90%,62%)" />
        <circle cx={0.5} cy={0.5} r={r * 0.36} stroke="hsl(145,70%,50%)" />
        <circle cx={0.5} cy={0.5} r={r * 0.1} fill="hsl(45,95%,58%)" stroke="none" />
      </g>
    );
    default: return null;
  }
}

const BoardRenderer: React.FC<BoardRendererProps> = ({
  board, robots, activeTarget, selectedRobot, onRobotSelect, onCellTap, onDirection, flaggedRobots,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const start = useRef<{ cx: number; cy: number; x: number; y: number; robot: RobotColor | null } | null>(null);

  const walls = useMemo(() => {
    const out: React.ReactNode[] = [];
    const line = (k: string, x1: number, y1: number, x2: number, y2: number) =>
      out.push(<line key={k} x1={x1} y1={y1} x2={x2} y2={y2} />);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const w = board.cells[y][x];
      if (w & WALL_N && y === 0) line(`n${x}-${y}`, x, y, x + 1, y);
      if (w & WALL_W && x === 0) line(`w${x}-${y}`, x, y, x, y + 1);
      if (w & WALL_S) line(`s${x}-${y}`, x, y + 1, x + 1, y + 1);
      if (w & WALL_E) line(`e${x}-${y}`, x + 1, y, x + 1, y + 1);
    }
    return out;
  }, [board.cells]);

  // Where the selected robot would end up in each direction (the path bends at diagonals)
  const paths = useMemo(() => {
    if (!selectedRobot || !onDirection) return [];
    const i = robots.findIndex(r => r.color === selectedRobot);
    if (i < 0) return [];
    const from = robots[i].position;
    return ([0, 1, 2, 3] as Direction[])
      .map(d => ({ d, cells: computePath(board, robots, i, d) }))
      .filter(p => p.cells.length > 0)
      .map(p => ({
        d: p.d, to: p.cells[p.cells.length - 1],
        points: [from, ...p.cells].map(c => `${c.x + 0.5},${c.y + 0.5}`).join(' '),
      }));
  }, [selectedRobot, robots, board, onDirection]);

  const toCell = (cx: number, cy: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: Math.floor(((cx - r.left) / r.width) * 16), y: Math.floor(((cy - r.top) / r.height) * 16) };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = toCell(e.clientX, e.clientY);
    const robot = robots.find(r => r.position.x === x && r.position.y === y)?.color ?? null;
    start.current = { cx: e.clientX, cy: e.clientY, x, y, robot };
    if (robot) onRobotSelect(robot);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.cx, dy = e.clientY - s.cy;
    const mover = s.robot ?? selectedRobot;
    // Drag / swipe
    if (onDirection && mover && Math.hypot(dx, dy) > 18) {
      onDirection(mover, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
      return;
    }
    if (s.robot) return; // plain tap on a robot just selects it
    // Tap in line with the selected robot
    if (onDirection && selectedRobot) {
      const pos = robots.find(r => r.color === selectedRobot)!.position;
      if (s.x === pos.x && s.y !== pos.y) return onDirection(selectedRobot, s.y < pos.y ? 0 : 2);
      if (s.y === pos.y && s.x !== pos.x) return onDirection(selectedRobot, s.x < pos.x ? 3 : 1);
    }
    onCellTap?.(s.x, s.y);
  };

  return (
    <div className="w-full max-w-[min(calc(100vw-1.5rem),520px)] mx-auto rounded-2xl p-1.5 bg-gradient-to-br from-board-frame to-board-frame-dark shadow-board">
      <svg ref={svgRef} viewBox="-0.05 -0.05 16.1 16.1" className="w-full aspect-square rounded-xl touch-none select-none"
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => (start.current = null)}>
        <defs>
          <linearGradient id="cell" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="hsl(225, 26%, 21%)" />
            <stop offset="1" stopColor="hsl(225, 28%, 17%)" />
          </linearGradient>
          <pattern id="tiles" width="1" height="1" patternUnits="userSpaceOnUse">
            <rect width="1" height="1" fill="hsl(225, 30%, 12%)" />
            <rect x="0.04" y="0.04" width="0.92" height="0.92" rx="0.1" fill="url(#cell)" />
          </pattern>
          {(Object.keys(ROBOT_HSL) as RobotColor[]).map(c => (
            <radialGradient key={c} id={`rb-${c}`} cx="0.35" cy="0.3" r="0.75">
              <stop offset="0" stopColor="white" stopOpacity="0.85" />
              <stop offset="0.25" stopColor={ROBOT_HSL[c]} />
              <stop offset="1" stopColor={ROBOT_DARK[c]} />
            </radialGradient>
          ))}
          <filter id="wallShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0.04" dy="0.06" stdDeviation="0.04" floodColor="black" floodOpacity="0.6" />
          </filter>
        </defs>

        <rect x={0} y={0} width={16} height={16} fill="url(#tiles)" />

        {/* Centre block with the current target */}
        <rect x={7.05} y={7.05} width={1.9} height={1.9} rx={0.2} fill="hsl(225, 30%, 10%)" stroke={WALL} strokeWidth={0.1} />
        {activeTarget && (
          <g transform="translate(7.25 7.25) scale(1.5)">
            <TargetIcon symbol={activeTarget.symbol} color={activeTarget.color === 'any' ? WALL : ROBOT_HSL[activeTarget.color]} r={0.3} />
          </g>
        )}

        {/* Targets */}
        {board.targets.map(t => {
          const active = activeTarget?.position.x === t.x && activeTarget?.position.y === t.y;
          const col = ROBOT_HSL[t.color];
          return (
            <g key={`t${t.x}-${t.y}`} transform={`translate(${t.x}, ${t.y})`} opacity={active ? 1 : 0.55}>
              {active && (
                <rect x={0.06} y={0.06} width={0.88} height={0.88} rx={0.12} fill={t.type === 'vortex' ? WALL : col} opacity={0.25}>
                  <animate attributeName="opacity" values="0.15;0.4;0.15" dur="1.6s" repeatCount="indefinite" />
                </rect>
              )}
              <TargetIcon symbol={t.symbol} color={col} />
            </g>
          );
        })}

        {/* Coloured diagonals: robots of another colour bounce off, the matching colour passes through */}
        {board.barriers?.map(b => {
          const up = b.direction === '/';
          return (
            <line key={`d${b.x}-${b.y}`} x1={b.x + 0.14} y1={b.y + (up ? 0.86 : 0.14)} x2={b.x + 0.86} y2={b.y + (up ? 0.14 : 0.86)}
              stroke={ROBOT_HSL[b.color]} strokeWidth={0.16} strokeLinecap="round" opacity={0.9} pointerEvents="none" />
          );
        })}

        {/* Possible moves for the selected robot */}
        {paths.map(({ d, to, points }) => (
          <g key={d} pointerEvents="none">
            <polyline points={points} fill="none"
              stroke={ROBOT_HINT(selectedRobot!)} strokeWidth={0.08} strokeDasharray="0.15 0.15" strokeLinecap="round" strokeLinejoin="round" opacity={0.55} />
            <circle cx={to.x + 0.5} cy={to.y + 0.5} r={0.22} fill="none" stroke={ROBOT_HINT(selectedRobot!)} strokeWidth={0.06} opacity={0.8} />
          </g>
        ))}

        {/* Walls */}
        <g stroke={WALL} strokeWidth={0.14} strokeLinecap="round" filter="url(#wallShadow)">{walls}</g>

        {/* Robots */}
        {robots.map(robot => {
          const sel = selectedRobot === robot.color;
          return (
            <g key={robot.color} style={{ transform: `translate(${robot.position.x + 0.5}px, ${robot.position.y + 0.5}px)`, transition: 'transform 0.22s cubic-bezier(.3,.7,.4,1)', cursor: 'grab' }}>
              <ellipse cx={0.04} cy={0.3} rx={0.3} ry={0.09} fill="black" opacity={0.45} />
              {sel && (
                <circle r={0.46} fill="none" stroke="white" strokeWidth={0.05} opacity={0.6}>
                  <animate attributeName="r" values="0.42;0.49;0.42" dur="1.4s" repeatCount="indefinite" />
                </circle>
              )}
              <circle r={0.34} fill={`url(#rb-${robot.color})`} stroke={sel ? 'white' : ROBOT_EDGE(robot.color)} strokeWidth={sel ? 0.07 : 0.04} />
              <circle cx={-0.1} cy={-0.12} r={0.07} fill="white" opacity={0.7} />
              {flaggedRobots?.includes(robot.color) && (
                <g pointerEvents="none">
                  <circle r={0.47} fill="none" stroke="hsl(38, 92%, 55%)" strokeWidth={0.07} strokeDasharray="0.12 0.1" />
                  <circle cx={0.3} cy={-0.3} r={0.17} fill="hsl(38, 92%, 55%)" />
                  <text x={0.3} y={-0.24} fontSize={0.24} fontWeight={700} textAnchor="middle" fill="hsl(38, 10%, 10%)">?</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default BoardRenderer;
