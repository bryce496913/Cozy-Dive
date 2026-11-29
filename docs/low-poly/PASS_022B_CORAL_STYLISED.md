# Pass 022b/c — Stylised coral, after the user's references

The coral library (`tools/art/lowpoly/coral_library.py`, Blender source `sources/coral-library.blend`) was rebuilt to match the user's reference images: stylised low-poly coral packs with smooth rounded tubes, hollow open mouths, soft pastel base-to-tip gradients, contrasting tips and fine golden gorgonians.

| Family (unchanged name and envelope) | New form                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| branching                            | Staghorn spikes: tapering forked branches with soft gradients to contrasting rounded tips. Variants: periwinkle with pink, sage with pink, lilac with blush, aqua with butter. |
| massive                              | Finger-tube cluster: a tight bunch of fat tubes with flared, bright open mouths. Variants: peach, lilac, mint, coral pink.                                                     |
| brain                                | Smooth dome with soft-edged meandering ridges in two contrasting tones.                                                                                                        |
| plate                                | Layered plates whorling out of a broad core (not a stalk), fading to a pale rim.                                                                                               |
| fan                                  | Fine gorgonian: thin forking branches, kept in one plane. Variants: gold, amber, rose, teal.                                                                                   |
| soft                                 | Tube sponge: long tubes rising from a foot, with flared bright mouths.                                                                                                         |

Runtime changes:

- `CompactMesh` gains per-vertex colours (`vc`). `compactGeometry` builds those meshes with smooth normals and keeps them through fitting via `scaleLibraryGeometry`, which transforms the normals correctly for non-uniform scale.
- The coral material is now smooth-shaded (roughness 0.78).
- Flat-faceted meshes (vegetation, creatures) are unchanged.

Unchanged: the families, variants, tiers and envelopes, so placements, colliders, habitat anchors, coral motion, perches, customisation and the wreck's fit-to-box contract all stay as they were. Near tiers range from 484 to 1,062 triangles, and far tiers are lighter.

Tests updated: the colour limit now allows gradients, and the ice soft coral now expects smooth unit normals rather than flat facets.

Validation:

- Typecheck, ESLint and the build pass.
- Tests: 1531 passed, 4 failed. The 4 failures are the same ones already failing on main.
- Captures (SwiftShader): see `pass022b/`.
