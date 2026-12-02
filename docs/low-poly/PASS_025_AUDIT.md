# Pass 025 — Wreck, props and tank decorations

## Tank decorations (`ornaments/reef-props.glb`)

The log, rowboat wreck, stone arch, filter, treasure chest and statue were re-authored in Blender as faceted low-poly props:

1. `tools/art/lowpoly/props/dump_props.mjs` dumps every visible mesh. `COLLIDER_*` and `DYNAMIC_ChestLid` are left alone.
2. `tools/art/lowpoly/props/facet_props.py` (Blender):
   - welds the UV seams and collapses the dense parts to designed counts:
     - stone arch 34,848 → 2,400 triangles;
     - statue 17,936 → 1,800;
     - bark log 11,808 → 1,800;
     - rowboat planks 6,004 → 4,200;
   - leaves small trim (bands, keyhole, lid) as it was;
   - colours each facet from its material's palette by orientation;
   - saves `tools/art/lowpoly/sources/props.blend`.
3. `tools/art/lowpoly/rocks/swap_rocks.mjs <out> ornaments/reef-props.glb --untexture`:
   - writes the facets back;
   - drops the wood and stone textures (base colour white, double-sided);
   - prunes the images and re-encodes with the repo Draco settings.

Result: 1.26 MB → 477 KB, with no images. All 211 collider and dynamic proxies are bit-identical, checked by nearest-point comparison against main. The inventory is in `pass025_props_inventory.txt`.

## Shipwreck (procedural, wreck world)

The hull, decks, hold, superstructure and fittings are faceted with `facetTerrain`, which gives flat facets and stepped colour blocks. The steel, hull and growth materials are flat-shaded. The shape is unchanged, so the wreck colliders and the swim-through openings are unchanged.

## Fallback ornaments

The code-built fallback ornament materials are flat-shaded.

## Tests

- `reefProps` is added to the image-free asset list.
- A new test checks that `reef-props` ships facet colours and no images, and keeps its colliders and the chest-lid proxy.

## Validation

- Typecheck, ESLint and the build pass.
- Tests: 1526 passed, 4 failed. The 4 failures are the same ones already failing on main.
- Browser check: SwiftShader only. Aquarium views of the arch, log, filter, statue, chest and rowboat render with no errors.
- The wreck world was not captured, because its capture harness is out of date. No real-GPU or MacBook performance has been measured.

## Known limitations

- The rowboat keeps more facets than the other props, because its thin planks open holes when collapsed further.
- The wreck world's shipwreck is faceted at runtime from its existing dense geometry rather than re-modelled in Blender.
