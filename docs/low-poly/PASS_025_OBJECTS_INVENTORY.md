# Pass 025 — Objects, decorations and interactive props: inventory and validation

This completes Pass 025 across two PRs:

- 025: the decorations GLB, the procedural shipwreck and the fallback ornaments ([#189](https://github.com/bryce496913/Cozy-Dive/pull/189));
- 025b: this PR. It covers the office, the aquarium exterior, the shared object language and this inventory.

## Object inventory

| Object family                                                                                           | Source                                        | Migration                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Treasure chest: body, bands, lid, keyhole, moving lid proxy                                             | `reef-props.glb`                              | 025: faceted. Wood, cut wood, brass and dark colour regions; lid and hinge nodes, `DYNAMIC_ChestLid` and bubbles unchanged                                                         |
| Aquarium filter: housing, intake, metal, growth                                                         | `reef-props.glb`                              | 025: faceted equipment, metal and dark regions; placement and bubbles unchanged                                                                                                    |
| Log / driftwood: bark, cut ends, hollow bore, growth                                                    | `reef-props.glb`                              | 025: tapered faceted trunk with cut-wood ends; bore (shelter) kept                                                                                                                 |
| Stone arch                                                                                              | `reef-props.glb`                              | 025: 34.8k → 2.4k faceted stone                                                                                                                                                    |
| Statue (the existing tank statue)                                                                       | `reef-props.glb`                              | 025: 17.9k → 1.8k, same silhouette, scale and placement; identity preserved by reducing the authored shape, not redesigning it                                                     |
| Rowboat wreck (tank decoration)                                                                         | `reef-props.glb`                              | 025: planked hull at 4.2k triangles, authored breach kept                                                                                                                          |
| Shipwreck (wreck world): hull, bow, stern, decks, hold walls and ribs, superstructure, fittings, growth | `ShipwreckModel.ts`                           | 025: faceted geometry and flat-shaded steel, hull and growth materials. Shape, openings, hatch, bridge and breach unchanged                                                        |
| Wreck cavern fallen rock                                                                                | `limestoneGeometry`                           | 024c: broad hull planes, collider equals visual                                                                                                                                    |
| Fallback ornaments (shown if the GLB fails)                                                             | `OrnamentGeometry.ts`                         | 025: flat-shaded                                                                                                                                                                   |
| Customisation decorations: corals, plants, arch                                                         | Passes 022/023 libraries                      | Already faceted; the arch's limestone is now flat-shaded (025b)                                                                                                                    |
| Tank hardscape rock piles                                                                               | `HardscapeSystem.ts`                          | 024c: faceted full envelopes, colliders unchanged                                                                                                                                  |
| Office furniture, shelving, cabinet, desk objects, trim, door, window frame                             | `OfficeEnvironment.ts` / `OfficeFurniture.ts` | **025b: every batched box is a chamfered box** (one bevel plane per edge, same size and centre); wood and grasscloth photographic maps removed (flat colour regions, flat shading) |
| Aquarium housing in the office: stand, cabinet, hood, frame                                             | `OfficeEnvironment.buildTank`                 | **025b: chamfered**; glass stays smooth and transparent                                                                                                                            |
| Open-plan office beyond the glass                                                                       | `OfficeEnvironment.buildOpenPlan`             | **025b: chamfered, flat colour**                                                                                                                                                   |
| Office imagery: screens, posters, clock face, street view, floor and ceiling tiles                      | Office textures                               | Kept: these are pictures and patterns, not surface realism                                                                                                                         |
| Glass: tank, office front, windows                                                                      | —                                             | Kept smooth and transparent, as the brief allows                                                                                                                                   |

No player or equipment model exists in the repository. No props were added or removed. Customisation kinds, identifiers, placement and saves are untouched.

## Shared object language

`src/environment/shared/ObjectGeometry.ts`:

- `chamferedBox(w, h, d)`: a box with one chamfer plane per edge. The chamfer is 18% of the smallest dimension, capped at 12 mm. Size and centre are exact.
- `chamferIfBox()`: swaps it in for a box, following any translation. A turned or deformed box is left as it is.

## Interactions and collision

- Chest lid, hinge and bubbles: nodes unchanged since 025.
- All 211 collider and dynamic proxies in `reef-props.glb` are bit-identical to before Pass 025.
- Office bounds: the room-containment test passes. Office walking uses the configured room, not meshes.
- Tank exploration and the wreck: the wreck circuit, log opening, crevice, moray den, discovery routes and customisation suites all pass.

## Visual evidence (`pass025/`)

Captures were taken with SwiftShader in headless Chromium:

- the office with the tank housing;
- arch, log, filter, statue, chest (open, with bubbles) and rowboat;
- two views of the wreck-world shipwreck.

## Validation

- Typecheck, ESLint and the build pass.
- Tests: 1531 passed, 4 failed. The 4 failures are the same ones already failing on main.

## Known limitations

- The chest lid was checked visually in its open pose only. There is no automated sweep for intersections over the whole animation.
- The office wood-grain and grasscloth textures are still generated, but no longer applied. Removing their generators is left as cleanup.
- No real-GPU or laptop performance has been measured.
