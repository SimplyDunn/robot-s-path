# Robot's Path — Ricochet Robots companion (mobile-first PWA)

Play Ricochet Robots on your phone, build boards from the real game pieces, scan a photo of a physical board, and get the provably shortest solution.

## Features

| Area | Where | What it does |
| --- | --- | --- |
| Play | `/play` (`src/pages/PlayMode.tsx`) | Random board from available sides. Move robots by arrows, keyboard, tapping in line with the selected robot, or dragging a robot. After a solve, compares your moves with the computer's best path. "Next target" keeps robots where they landed and picks an unfound symbol (17 per board). |
| Board Builder | `/board-builder` (`src/pages/BoardBuilder.tsx`) | Pick a side per quadrant, place robots, tap the target, get the best solution or play it. "Take photo" / "Upload photo" reads the board on the phone itself (no server, no AI cost) and asks you to check anything it isn't sure of. |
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
  vision/image.ts   perspective warp of the board photo into a straight 16×16 grid
  vision/recognize.ts  read colour per square + wall lines, pick the known sides that fit, find robots, flag doubts
  sampleData.ts     random robots/targets, createRandomBoard()
  persistence.ts    localStorage helpers
src/components/game/BoardRenderer.tsx   SVG board, move previews, tap/drag input
src/components/game/BoardScanner.tsx    photo step: drag four corner dots, live grid preview, read on device
```

Rules that must hold:
- A random board uses four different physical pieces (`pieceId`) and must contain all 16 colour/symbol targets plus the vortex.
- Each side stores its `recessedCorner` (corner touching the centre); assembly rotates it into place.
- Photo scanning runs entirely in the browser. It never reads walls from scratch: it scores every known side in every quadrant (orientation is fixed by the centre corner) and picks the best set, one side per piece. A quadrant or robot it isn't confident about is flagged for the player to confirm.
- Scanning can only recognise sides that exist in `defaultTiles.ts` (or the custom tile library). Add the "A" sides before scanning boards that use them.

## Backend

None is needed. The app is a static site; scanning, solving and storage all happen on the device. A Lovable Cloud (Supabase) project is still configured (`.env`, `supabase/config.toml`, `src/integrations/supabase/`) but nothing in the app calls it. The old `scan-board` AI function was removed from the code; if it is still deployed in Lovable Cloud, delete it there.

## Running

```bash
bun install
bun run dev      # http://localhost:8080
bun run test     # vitest: board assembly, random pick, photo reading on simulated photos
bun run build
```

## Hosting

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main` (one-time setup: Settings > Pages > Source: "GitHub Actions"). The site is then at `https://<user>.github.io/robot-s-path/`; open it on a phone and choose "Add to Home Screen" to install. `VITE_BASE` sets the path the site is served from (default `/`), so any other static host works too.

## Known gaps

See `roadmap.md`.
