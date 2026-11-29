# Robot's Path — Ricochet Robots companion (mobile-first PWA)

Play Ricochet Robots on your phone, build boards from the real game pieces, scan a photo of a physical board, and get the provably shortest solution.

## Features

| Area | Where | What it does |
| --- | --- | --- |
| Play | `/play` (`src/pages/PlayMode.tsx`) | Random board from available sides. Move robots by arrows, keyboard, tapping in line with the selected robot, or dragging a robot. After a solve, compares your moves with the computer's best path. "Next target" keeps robots where they landed and picks an unfound symbol (17 per board). |
| Board Builder | `/board-builder` (`src/pages/BoardBuilder.tsx`) | Pick a side per quadrant, place robots, tap the target, get the best solution or play it. "Scan board photo" fills everything in from a camera shot. |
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
  scanMatch.ts      match AI-read targets to known sides; place robots
  sampleData.ts     random robots/targets, createRandomBoard()
  persistence.ts    localStorage helpers
src/components/game/BoardRenderer.tsx   SVG board, move previews, tap/drag input
supabase/functions/scan-board/          photo → targets + robots via Lovable AI Gateway
```

Rules that must hold:
- A random board uses four different physical pieces (`pieceId`) and must contain all 16 colour/symbol targets plus the vortex.
- Each side stores its `recessedCorner` (corner touching the centre); assembly rotates it into place.
- Photo scanning asks the AI only for symbol and robot squares; the app then picks the closest known sides, so small reading errors are tolerated.

## Backend

Lovable Cloud hosts one edge function, `scan-board` (no database tables, no sign-in). It calls the AI Gateway with the model `openai/gpt-6.1-sol`; each scan uses AI credits. It is callable without sign-in.

## Running

```bash
bun install
bun run dev      # http://localhost:8080
bun run test     # vitest: board assembly, random pick, photo matching
bun run build
```

## Known gaps

See `roadmap.md`.
