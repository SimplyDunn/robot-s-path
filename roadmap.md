# Roadmap

- [ ] Photograph the faces still missing: the other sides of 1B, 2C, 3A, 3B and 4C. Confirm with the owner that 1C/1D and 4A/4B are front and back of the same pieces.
- [ ] Re-check side 3B against a photo (1B, 2B and 4B were confirmed against the newer photos).
- [ ] Wire Tile Editor save + Tile Library list (custom sides already feed random boards and the builder via localStorage `rr_tile_library`).
- [x] Coloured diagonals in moves, solver, drawing and scanning. Black robot can be placed or scanned in Board Builder.
- [ ] Play mode random boards never add the black robot; the old rule toggles in Settings are unused.
- [ ] Test photo scanning on real board photos and tune thresholds in `src/engine/vision/recognize.ts`.
- [ ] Optional: find the board corners automatically (today the player drags four dots; the positions are remembered between scans).
