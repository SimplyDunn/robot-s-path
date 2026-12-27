import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import {
  Gamepad2, Puzzle, Wrench, BookOpen, Settings, Zap, Camera,
} from 'lucide-react';

const menuItems = [
  { icon: Camera, label: 'Scan or Set Up a Real Board', path: '/board-builder', accent: 'primary' },
  { icon: CalendarDays, label: 'Daily Challenge', path: '/daily', accent: 'secondary' },
  { icon: Zap, label: 'Quick Random Puzzle', path: '/play', accent: 'secondary' },
  { icon: Wrench, label: 'Custom Board Editor', path: '/tile-editor', accent: 'secondary' },
  { icon: Puzzle, label: 'Solver Lab', path: '/solver', accent: 'secondary' },
  { icon: BookOpen, label: 'Tile Library', path: '/library', accent: 'secondary' },
  { icon: Settings, label: 'Settings', path: '/settings', accent: 'muted' },
];

const Index: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-8 safe-area-inset">
      {/* Logo / Title */}
      <div className="text-center mb-10">
        <div className="flex items-center justify-center mb-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/20 flex items-center justify-center game-glow">
            <Gamepad2 className="w-9 h-9 text-primary" />
          </div>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          Ricochet Robots
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Slide · Ricochet · Solve
        </p>
      </div>

      {/* Menu */}
      <div className="w-full max-w-sm space-y-3">
        {menuItems.map((item) => {
          const isPrimary = item.accent === 'primary';
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`w-full flex items-center gap-4 px-5 py-4 rounded-2xl
                transition-all duration-150 active:scale-[0.97]
                ${isPrimary
                  ? 'bg-primary text-primary-foreground shadow-lg game-glow'
                  : 'bg-card text-card-foreground border border-border hover:bg-secondary'
                }`}
            >
              <item.icon className={`w-6 h-6 ${isPrimary ? 'text-primary-foreground' : 'text-muted-foreground'}`} />
              <span className="text-base font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <p className="mt-10 text-xs text-muted-foreground/50">
        Offline PWA · Exact Solver · Open Board Format
      </p>
    </div>
  );
};

export default Index;
