# Robot's Path — Ricochet Robots companion (mobile-first PWA)

Play Ricochet Robots on your phone, build boards from the real game pieces, scan a photo of a physical board, and get the provably shortest solution.

## Features

| Area | Where | What it does |
| --- | --- | --- |
| Play | `/play` (`src/pages/PlayMode.tsx`) | Random board from available sides. Move robots by arrows, keyboard, tapping in line with the selected robot, or dragging a robot. After a solve, compares your moves with the computer's best path. "Next target" keeps robots where they landed and picks an unfound symbol (17 per board). |
| Daily Challenge | `/daily` (`src/pages/DailyChallenge.tsx`) | One puzzle per calendar day, the same for everyone, worked out on the device from the date (`src/engine/daily.ts`). Best possible is always 4 to 8 moves. Your fewest moves are kept on the device and compared with the best possible. |
| Board Builder | `/board-builder` (`src/pages/BoardBuilder.tsx`) | Pick a side per quadrant, place robots, tap the target, get the best solution or play it. "Take photo" / "Upload photo" reads the board on the phone itself (no server, no AI cost) and asks you to check anything it isn't sure of. |
| Solver Lab | `/solver` | Random positions + solver debug stats. |
| Tile Editor / Library | `/tile-editor`, `/library` | Editor draws an 8×8 side; **saving and the library list are not wired yet** (see roadmap). |
| Settings | `/settings` | Rule toggles, stored in localStorage. |

## Architecture

```text
src/engine/
  types.ts          board, tile, robot, target types (walls are a N/E/S/W bitmask per cell)
  movement.ts       sliding moves (coloured diagonals bend the path), goal check
  solver.ts         IDA* exact solver with transposition table
  defaultTiles.ts   all 16 board sides (8 two-faced pieces) transcribed from photos (orientation as photographed); ids are <target set 1-4><letter>
  boardAssembly.ts  rotate sides, assemble 16×16 board, random pick (one side per piece, full target set)
  vision/image.ts   perspective warp of the board photo into a straight 16×16 grid, plus a small automatic nudge onto the printed grid lines
  vision/locate.ts  find the board's four corners by itself (busy-area blob, snap to the dark rim, confirm by reading)
  vision/recognize.ts  read colour per square + wall lines, pick the known sides that fit, find robots (and the optional black one), read the target chip on the centre block, flag doubts
  sampleData.ts     random robots/targets, createRandomBoard()
  persistence.ts    localStorage helpers
src/components/game/BoardRenderer.tsx   SVG board, move previews, tap/drag input
src/components/game/BoardScanner.tsx    photo step: finds the board itself; falls back to four draggable corner dots with a live grid preview
```

Rules that must hold:
- A random board uses four different physical pieces (`pieceId`) and must contain all 16 colour/symbol targets plus the vortex.
- Each side stores its `recessedCorner` (corner touching the centre); assembly rotates it into place.
- Photo scanning runs entirely in the browser. It never reads walls from scratch: it scores every known side in every quadrant (orientation is fixed by the centre corner) and picks the best set, one side per piece. A quadrant or robot it isn't confident about is flagged for the player to confirm.
- Scanning can only recognise sides that exist in `defaultTiles.ts` (or the custom tile library).
- A target chip on the centre block becomes the round's target. Its symbol is matched against the same-colour symbols printed on the board in the same photo, by rings around the ink so the chip's rotation doesn't matter. An empty centre reads as no target.
- Coloured diagonals turn a robot of another colour by 90 degrees; a robot of the same colour passes through. Robots never start or stop on a diagonal.
- The black robot is optional: Board Builder adds it when a photo shows one, or when the player places it.

## Backend

None is needed. The app is a static site; scanning, solving and storage all happen on the device. Nothing depends on Lovable.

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

## Android app

The same app is packed as an Android app with Capacitor (`android/` folder, `capacitor.config.ts`). GitHub Actions builds it on every push ("Android app" workflow). See [ANDROID.md](ANDROID.md) for testing on a phone and publishing to Google Play.
