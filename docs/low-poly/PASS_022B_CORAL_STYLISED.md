# Pass 022b — More stylised coral

The Pass 022 Blender coral library (`tools/art/lowpoly/coral_library.py`) was pushed further toward the art direction's stylised look.

- **Chunkier, simpler forms:**
  - Branching: thicker branches and twigs, bigger tip caps, and 5 rather than 6 sides.
  - Massive: fewer rings and sides, for larger facets.
  - Plate: 11 rather than 16 sides.
  - Fan: thicker branches and cross-links.
  - Soft: fewer, fatter fingers with bigger tips.
- **Bolder brain coral:** half as many, broader ridge bands over a coarser dome.
- **Per-variant palettes:** each family's four variants now have their own clean three-tone palette, replacing one muted palette for all:
  - branching: pink, orange, lilac, yellow;
  - massive: ochre, green, rose, blue-grey;
  - brain: lime, amber, teal, rose;
  - plate: sky, violet, green, tan;
  - fan: magenta, orange, purple, gold;
  - soft: sage, pink, mint, straw.

  A reef now reads as deliberate colour blocks with varied hues. Placements keep picking variants by seed, so colour varies naturally across a reef.

Unchanged: the same families, variants, tiers and envelopes, so every placement, collision, habitat anchor, motion attribute and customisation item is unaffected. Near tiers range from 172 to 1,002 triangles, and far tiers are lighter.

Validation:
- Typecheck, ESLint and the build pass.
- Tests: 1531 passed, 4 failed. The 4 failures are the same ones already failing on main.
- Captures (SwiftShader): see `pass022b/`.
