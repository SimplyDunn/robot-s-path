import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Grid3X3 } from 'lucide-react';

const BoardBuilder: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-xl bg-secondary" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <h1 className="text-lg font-bold text-foreground flex-1 text-center">Board Builder</h1>
        <div className="w-11" />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <Grid3X3 className="w-16 h-16 text-muted-foreground/30 mb-4" />
        <h2 className="text-xl font-bold text-foreground mb-2">Official Board Builder</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Assemble a 16×16 board from 4 quadrant tile sides. Select one tile side per quadrant from the Main Set or Custom Set.
        </p>
        <p className="text-xs text-muted-foreground">
          First, create tile sides in the Tile Library to unlock board building.
        </p>

        <button onClick={() => navigate('/library')}
          className="mt-6 flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground font-medium active:scale-95 transition-all">
          Go to Tile Library
        </button>
      </div>
    </div>
  );
};

export default BoardBuilder;
