import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { loadSettings, saveSettings } from '@/engine/persistence';
import type { GameSettings } from '@/engine/types';

const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [settings, setSettings] = React.useState<GameSettings>(loadSettings);

  const toggle = (key: keyof GameSettings) => {
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    saveSettings(updated);
  };

  const toggleClass = (on: boolean) =>
    `relative w-12 h-7 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-muted'}`;
  const dotClass = (on: boolean) =>
    `absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-foreground transition-transform ${on ? 'translate-x-5' : ''}`;

  const items: Array<{ key: keyof GameSettings; label: string; desc: string }> = [
    { key: 'requireRicochet', label: 'Require Ricochet', desc: 'Solution must include at least one direction change' },
    { key: 'includeBlackRobot', label: 'Black Robot', desc: 'Add the black robot as a 5th piece. It can block and help other robots, but can only win the wild (swirl) target' },
    { key: 'includeDiagonalBarriers', label: 'Diagonal Barriers', desc: 'Enable colored diagonal bounce barriers' },
    { key: 'haptics', label: 'Haptics', desc: 'Vibration feedback on moves (if supported)' },
    { key: 'showTimer', label: 'Show Timer', desc: 'Display elapsed time during play' },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Settings</h1>
        <div className="w-11" />
      </div>

      <div className="px-4 py-4 space-y-1">
        {items.map(({ key, label, desc }) => (
          <button key={key} onClick={() => toggle(key)}
            className="w-full flex items-center justify-between p-4 rounded-xl hover:bg-secondary/50 transition-colors">
            <div className="text-left">
              <p className="text-sm font-semibold text-foreground">{label}</p>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
            <div className={toggleClass(!!settings[key])}>
              <div className={dotClass(!!settings[key])} />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default SettingsPage;
