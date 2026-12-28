# Roadmap

- [ ] Wire Tile Editor save + Tile Library list (custom sides already feed random boards and the builder via localStorage `rr_tile_library`). Both pages are off the home menu until this works; put them back in `src/pages/Index.tsx`.
- [x] Coloured diagonals in moves, solver, drawing and scanning. Black robot can be placed or scanned in Board Builder.
- [ ] Play mode random boards never add the black robot; the old rule toggles in Settings are unused.
- [ ] Test photo scanning on real board photos and tune thresholds in `src/engine/vision/recognize.ts`.
- [ ] Optional: find the board corners automatically (today the player drags four dots; the positions are remembered between scans).
