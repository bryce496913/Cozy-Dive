# Pass 026b — Tank coral clean-up

After the stylised coral (#192), the tank's coral read as a mess. Three causes were found and fixed.

1. **Stretched colonies.** `libraryField` fitted each new colony to the old colony's box, sometimes 2–3 m across, so tube clusters and brains became huge, fat blobs.
   - Colonies now keep their own proportions (height within ±15%).
   - Their span is capped at `MAX_COLONY_SPAN` (0.95 m) in world metres, with the colony seated at the old footprint's centre.
2. **Confetti colour.** Every colony picked its palette at random. Colonies in the same 2.6 m area now share one palette (`patchVariant`), so the reef reads as a few natural patches. The same rule covers the habitat fields and the rock-mounted formation corals. The choice between brain and tube cluster is also by area.
3. **Flat pads and garish brains.**
   - Staghorn and tube-sponge feet are smaller, rounder mounds, so they seat into the rock instead of spreading as coloured pads.
   - The purple/teal and blue/ice brain palettes are now tan/cream and sage/lime.

Nothing moved: placements, colliders, perches, habitat anchors and customisation are unchanged.

Validation:

- Typecheck, ESLint and the build pass.
- Tests: 1533 passed, 4 failed. The 4 failures are the same ones already failing on main.
- A new test covers the size cap, proportions and shared patch palettes.
- Captures (SwiftShader): see `pass026b/`.
