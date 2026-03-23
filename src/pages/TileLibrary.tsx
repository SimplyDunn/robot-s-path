import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FolderOpen, Plus } from 'lucide-react';

const TileLibrary: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Tile Library</h1>
        <div className="w-11" />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <FolderOpen className="w-16 h-16 text-muted-foreground/30 mb-4" />
        <h2 className="text-xl font-bold text-foreground mb-2">Tile Library</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Your saved tile sides will appear here. Create tiles using the Tile Editor and save them to the Main Set or Custom Set.
        </p>

        <div className="w-full max-w-sm space-y-3">
          <div className="bg-card rounded-xl border border-border p-4">
            <h3 className="font-semibold text-foreground mb-1">Main Set</h3>
            <p className="text-xs text-muted-foreground">0/16 official sides entered</p>
          </div>
          <div className="bg-card rounded-xl border border-border p-4">
            <h3 className="font-semibold text-foreground mb-1">Custom Set</h3>
            <p className="text-xs text-muted-foreground">0 custom sides</p>
          </div>
        </div>

        <button onClick={() => navigate('/tile-editor')}
          className="mt-6 flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground font-medium active:scale-95 transition-all">
          <Plus className="w-5 h-5" /> Create New Tile
        </button>
      </div>
    </div>
  );
};

export default TileLibrary;
