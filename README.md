# Robot's Path

Build a mobile-first PWA version of Ricochet Robots with a polished touch-friendly UI, fast exact solving, and both official-style board assembly and custom board authoring.

Core product goals

- Mobile first: optimize for portrait phones first, then tablets and desktop.

- Smooth touch interactions: tap-to-select, swipe/drag to move robots, large controls, haptics-ready UI patterns, no tiny buttons.

- Offline-friendly PWA with local persistence.

- The app must support:

  1. Play mode

  2. Solver mode

  3. Random puzzle generator

  4. Official-style board builder from 16 possible tile sides

  5. Custom tile/board editor

  6. Saved library management with “Main Set” and “Custom Set”

  7. Replay / step-through best solution

Game rules to implement

- The board is a 16x16 grid made from 4 quadrant sections, each an 8x8 tile side.

- A complete official-style board is built from 4 selected quadrant sides, one from each board color group, with each selected side oriented so its recessed corner faces the center.

- Support 8 physical double-sided sections = 16 possible sides in the main set.

- Also support a custom library of user-created sides.

- Robots move only orthogonally.

- Robots have no brakes: once a robot moves, it continues in a straight line until it hits an obstacle.

- Obstacles are walls, other robots, the center block, and the board edge.

- A move is counted each time a robot travels to the next stopping obstacle.

- Include the official-style target system:

  - 16 unique colored target combinations from 4 colors x 4 symbols

  - 1 multicolored vortex target

- For a colored target, the matching colored robot must end on the matching target.

- For the multicolored vortex, any robot may reach it.

- Enforce the rule that a valid solution must include at least one ricochet / direction change before reaching the target.

- Support optional colored diagonal barriers on tile sides:

  - robot of matching color passes through

  - other robots bounce at 90 degrees

  - robots may not stop on a colored diagonal barrier square

  - reject illegal moves that would end on such a barrier square

- Include optional black robot variant as an advanced rules toggle.

Important implementation note

Do NOT rely on copyrighted scans or artwork of the physical board. Use a clean original abstract visual style and a data-driven board model. If exact main-set tile data is not available, provide a built-in editor so I can enter each official side manually and save it to the Main Set library for future use.

Main app modes

1) Home

- Big buttons for:

  - Quick Random Puzzle

  - Build Official Board

  - Build Custom Board

  - Resume Last Game

  - Solver Lab

  - Tile Library

  - Settings

- Show recent boards and saved puzzles.

2) Play Mode

- Show the assembled board, target chip, robots, move counter, and timer.

- Let me place robots randomly or manually.

- Let me choose target chip randomly or manually.

- Controls:

  - tap a robot, then tap direction arrows

  - swipe to move

  - undo

  - reset puzzle

  - scramble robot positions

  - replay best solution

  - show next best move

  - reveal full optimal line

- Optional competitive local mode:

  - “think first, reveal later”

  - hidden solver until user requests hint

- Show whether current board/target is solvable and exact minimum moves.

3) Solver Lab

- Input:

  - selected board

  - robot positions

  - target

  - rules toggles

- Output:

  - exact shortest solution

  - move list

  - animation replay

  - number of nodes explored

  - time taken

  - alternative optimal lines if multiple exist

- Include “why this is optimal” debug panel with search stats.

4) Random Puzzle Generator

- Generate a random official-style board from 4 selected sides from the main set OR from the custom set.

- Also support “mixed custom board”.

- Options:

  - random board

  - random target

  - random robot placement

  - filter by minimum optimal path length

  - filter by maximum optimal path length

  - include/exclude diagonal barrier sections

  - include/exclude black robot variant

- Include a “daily challenge” mode based on deterministic seed.

5) Official Board Builder

- Main purpose: build a board from 4 of the 16 possible official tile sides.

- UI flow:

  - choose set source: Main Set or Custom Set

  - choose top-left, top-right, bottom-right, bottom-left quadrant sides

  - optionally rotate if allowed by the chosen ruleset; otherwise enforce official orientation with recessed corner toward center

  - preview final 16x16 board

  - validate legality

  - save board as favorite / puzzle preset

- Include a compact quadrant picker that works well on phones.

6) Custom Tile / Board Editor

- If exact board pieces are not preloaded, let me author them.

- Tile side editor must support:

  - 8x8 grid editing

  - place interior walls on cell edges

  - place target spaces with:

    - color

    - symbol

  - place colored diagonal barriers with color and slash direction

  - define board color group / set membership

  - define metadata:

    - id

    - name

    - source set = Main Set or Custom Set

    - notes

- Let me save tile sides into a persistent library.

- Allow duplication/editing/export/import of tile definitions as JSON.

- Allow assembling a full board from custom tiles and saving it.

Tile library requirements

Create a persistent tile library with two top-level collections:

- Main Set

- Custom Set

Main Set behavior

- Intended for official-style tile sides.

- If preloaded exact tile data is unavailable, show an onboarding tool:

  - “Create Main Set”

  - guides me through entering all 16 sides one by one

  - validates that all 16 color+symbol targets exist exactly once across the full main set

  - tracks completion progress

- Once saved, these should behave as reusable official-style sides forever unless edited.

Custom Set behavior

- User-created experimental sides and boards.

- No need to enforce official distribution unless I turn validation on.

- Allow multiple custom sets and tags.

Data model

Use a strict data-driven schema.

TileSide:

- id

- name

- setType: "main" | "custom"

- boardColorGroup: "red" | "blue" | "green" | "yellow" | "custom"

- size: 8

- recessedCorner: one of tl/tr/br/bl

- walls: list of wall segments, each as edge between adjacent cells or border edge

- targets: list of {x, y, color, symbol}

- barriers: list of {x, y, color, diagonal: "/" or "\\"}

- metadata: createdAt, updatedAt, notes

BoardAssembly:

- id

- setType

- quadrants:

  - topLeftTileSideId

  - topRightTileSideId

  - bottomRightTileSideId

  - bottomLeftTileSideId

- centerBlock: standard

- rulesProfile

- seed

- derivedBoardHash

PuzzleState:

- boardAssemblyId or embedded board snapshot

- robots: positions by color

- optional black robot position

- target: {type: "colored" | "vortex", color?, symbol?}

- moveHistory

- optimalSolution

- solved

- timestamps

Rules/validation engine

Implement a validation engine that can:

- verify board legality

- verify robot placement legality

- verify official-style board assembly:

  - 4 quadrant sides selected

  - one from each board color group

  - correct recessed-corner orientation

- verify the full Main Set completeness:

  - all 16 unique color+symbol targets represented exactly once across the set

  - optional vortex support

- verify movement legality with barriers and bounce rules

- reject impossible or illegal end states

Solver requirements

This is important: build a real exact optimal solver, not a greedy approximation.

- Use an exact shortest-path solver.

- Preferred approach:

  - A* search for exact optimal solutions

  - strong visited-state caching / transposition table

  - optional iterative deepening A* fallback

- Precompute static movement rays and wall collisions for each board cell and direction.

- During search, compute robot stopping points efficiently with current robot occupancy.

- Use a strong admissible heuristic.

- Support colored diagonal barriers correctly by robot color.

- Support the “must ricochet at least once before reaching target” rule.

- Run solving in a background worker so the UI remains responsive on mobile.

- Expose debug stats:

  - nodes explored

  - cache hits

  - branching factor

  - elapsed time

- Let the user choose:

  - exact solve

  - quick solve

  - hint depth only

- Exact solve must always return a provably shortest sequence.

Puzzle generation requirements

- Generate only solvable puzzles.

- Allow difficulty tuning by exact optimal solution length.

- Avoid trivial direct-shot puzzles that reach the target without a ricochet.

- Optionally score puzzle quality by:

  - optimal path length

  - uniqueness of optimal solution

  - number of plausible near-optimal decoys

- Include seed-based reproducibility.

UI/UX requirements

- Mobile-first responsive design

- Large bottom-sheet controls

- Board should pinch-zoom only if needed; default fit should work on phones

- High contrast and colorblind-friendly icon shapes

- Minimal but premium look

- Original vector visuals for robots, targets, barriers, center block

- Animate robot movement clearly segment by segment

- Haptic-friendly events for solve, illegal move, success

- Dark mode

- Accessibility:

  - screen-reader labels

  - keyboard support on desktop

  - never rely on color alone; always combine color + symbol

Persistence

- Save tile libraries, boards, puzzles, settings, and recent sessions locally first.

- Structure code so cloud sync can be added later.

- Add export/import JSON for:

  - tile sides

  - full sets

  - board assemblies

  - puzzle snapshots

Tech preferences

- Build this as a clean mobile-first web app / PWA.

- Use a component architecture with clear separation between:

  - rendering

  - rules engine

  - solver engine

  - persistence

  - editor

- Include test coverage for:

  - move legality

  - barrier behavior

  - official board validation

  - solver correctness

  - shortest-path guarantees

- Include a small seed dataset and mocks if the Main Set is not fully entered yet.

Important fallback behavior

If exact official 16 tile sides are not already defined, do this:

- ship the app with a fully working custom board engine

- add a guided “Main Set capture wizard” so I can enter each of the 16 official sides manually

- save them into the Main Set library

- once all 16 are entered, unlock official random board generation from the Main Set

Nice-to-have features

- board code sharing

- screenshot export

- animated solve replay

- compare my solution vs optimal

- local multiplayer hot-seat

- challenge friends with same seed

- stats dashboard with average solve depth and time

Deliverables

- Fully working app

- Seeded example custom set

- Complete tile editor

- Main Set / Custom Set library system

- Official-style board builder

- Exact solver

- Random puzzle generator

- Clean mobile-first UI

- Tests proving solver correctness

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3d93de2b-cb24-4a4d-b0bb-77edf24c094b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
