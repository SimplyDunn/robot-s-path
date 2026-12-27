import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gamepad2, Puzzle, Settings, Zap, Camera,
} from 'lucide-react';

// The Tile Editor (/tile-editor) and Tile Library (/library) are left out until saving works (see roadmap.md).
const menuItems = [
  { icon: Camera, label: 'Scan or Set Up a Real Board', path: '/board-builder', accent: 'primary' },
  { icon: Zap, label: 'Quick Random Puzzle', path: '/play', accent: 'secondary' },
  { icon: Puzzle, label: 'Solver Lab', path: '/solver', accent: 'secondary' },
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
          Robot's Path
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Slide · Bounce · Solve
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
      <div className="mt-10 max-w-sm text-center text-xs text-muted-foreground space-y-2">
        <p>
          An unofficial, free helper for a sliding-robot board game you already own. Not affiliated with,
          endorsed by or sponsored by the makers or publishers of any board game.
        </p>
        <a href={`${import.meta.env.BASE_URL}privacy.html`} className="inline-block py-2 underline">Privacy policy</a>
      </div>
    </div>
  );
};

export default Index;
