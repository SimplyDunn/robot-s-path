# Robot's Path — Ricochet Robots companion (mobile-first PWA)

Play Ricochet Robots on your phone, build boards from the real game pieces, and get the provably shortest solution.

## Features

| Area | Where | What it does |
| --- | --- | --- |
| Play | `/play` (`src/pages/PlayMode.tsx`) | Random board from available sides. Move robots by arrows, keyboard, tapping in line with the selected robot, or dragging a robot. After a solve, compares your moves with the computer's best path. "Next target" keeps robots where they landed and picks an unfound symbol (17 per board). |
| Board Builder | `/board-builder` (`src/pages/BoardBuilder.tsx`) | Pick a side per quadrant, place robots, tap the target, get the best solution or play it. |
| Solver Lab | `/solver` | Random positions + solver debug stats. |
| Tile Editor / Library | `/tile-editor`, `/library` | Editor draws an 8×8 side; **saving and the library list are not wired yet** (see roadmap). |
| Settings | `/settings` | Rule toggles, stored in localStorage. |

## Architecture

```text
src/engine/
  types.ts          board, tile, robot, target types (walls are a N/E/S/W bitmask per cell)
  movement.ts       sliding moves, goal check
  solver.ts         IDA* exact solver with transposition table
  defaultTiles.ts   official sides 1B–4B, transcribed from a photo (orientation as photographed)
  boardAssembly.ts  rotate sides, assemble 16×16 board, random pick (one side per piece, full target set)
  sampleData.ts     random robots/targets, createRandomBoard()
  persistence.ts    localStorage helpers
src/components/game/BoardRenderer.tsx   SVG board, move previews, tap/drag input
```

Rules that must hold:
- A random board uses four different physical pieces (`pieceId`) and must contain all 16 colour/symbol targets plus the vortex.
- Each side stores its `recessedCorner` (corner touching the centre); assembly rotates it into place.

## Backend

None is needed. The app is a static site; solving and storage happen on the device. A Lovable Cloud project is still configured (`.env`, `supabase/config.toml`, `src/integrations/supabase/`) but nothing in the app calls it. The old `scan-board` AI function and photo-scanning UI have been removed.

## Running

```bash
bun install
bun run dev      # http://localhost:8080
bun run test     # vitest: board assembly and random pick
bun run build
```

## Known gaps

See `roadmap.md`.
