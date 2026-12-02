# Pass 027C — Natural surface attachment, coral and vegetation placement

**Status:** implemented on `codex/pass-027c-surface-attachment`. **Human visual approval: pending.** Browser renders and audits are SwiftShader (software WebGL) only. No real-GPU timings were taken.

## 1. Confirmed causes (audit of `main`)

| Placement path                                                                     | Method on `main`                                                                                              | Problem                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tank composed sections (habitat and benchmark coral, `CoralColonies.libraryField`) | Each library colony seated at its old baked field's bounding-box bottom minus 6% of height, at the box centre | No query of the rock surface. On the shipped assets, 38 of 190 habitat colonies floated more than 3 cm and 142 had their root more than 12 cm inside the rock; the benchmark had 13 floating and 17 buried of 31. 20 habitat colonies had no rock under them at all. Size caps and centring ignored neighbours. |
| Tank plants (`HabitatRegions` placement, section plant spots)                      | Rock **collider hulls** and plant-to-plant spacing                                                            | They did not know about the section coral, which is built later from the GLB fields, so plants grew through coral.                                                                                                                                                                                              |
| Outer reef (`seatOnRocks`)                                                         | Collider hull heights                                                                                         | Uses hulls, not the visible rock.                                                                                                                                                                                                                                                                               |
| Kelp, chest garden, meadows                                                        | Sand height function                                                                                          | Fine for sand roots.                                                                                                                                                                                                                                                                                            |
| Wreck and cave growth                                                              | Authored offsets                                                                                              | Not changed in this pass (see Limitations).                                                                                                                                                                                                                                                                     |

## 2. New architecture (`src/environment/shared/SurfaceAttachment.ts`)

- **`SurfaceQuery`:** rays against the **visible** supporting meshes. Each support's world-space triangles (parent transforms, scale, nesting and instancing included) are extracted once and bucketed in a 0.25 m grid, so a ray only tests the triangles in the cells its segment crosses. Hits are two-sided, and return the contact, the geometric normal, the surface kind and the support id. On the habitat section this cut planning from 7.2 s (brute-force raycasting) to 0.16 s in node.
- **Surface kinds:** rock, reef, sand, sediment, ledge, cave wall, wood, wreck, coral and ice. Each profile lists the kinds its family may grow from; hard coral, for example, never grows on sand.
- **`ATTACHMENT_PROFILES`:** one per family (branching, cauliflower, massive, brain, plate, sponge, soft, fan, seagrass, algae, kelp and anemone). Each gives the surfaces, maximum slope, footprint radius, minimum supported share, embed depth, tolerance, growth-up blend, maximum tilt, body and growth radii and motion envelope. Sizes are fractions of the placed span and height, so every scale works.
- **Multi-point support (`footprintSupport`):** the centre plus 16 ring points under the footprint, cast along the surface normal. It reports the supported share and the largest gap. A broad colony on a narrow peak is rejected, while narrow-rooted fans and branching are allowed.
- **Orientation (`growthOrientation`):** a blend of the surface normal and world up per family (kelp and seagrass upright, plates near horizontal, massive coral conforming, fans outward), clamped to the family's tilt, plus a deterministic yaw. It stays finite on walls and overhangs.
- **Occupancy (`OccupancyIndex`):** one uniform 0.5 m grid shared by every family. Occupants have root, body and growth radii (growth includes the motion envelope) and a vertical span. Overlap policies (`allowedDistance`):
  - Hard against hard: growth may touch, with at most about 15% interpenetration.
  - Plants against coral: stems and roots stay outside coral bodies; leaves may frame a colony.
  - Plants against plants: dense patches are allowed, but no duplicated roots.
  - Flexible against hard: the swept growth stays clear of the other's body.
  - Protected clearances (anemone host, moray den mouth, seahorse fan, frogfish perch): nothing enters.
- **`attach()`:** validates substrate, slope, support and occupancy, then accepts and registers. It tries a bounded candidate set (the intended point plus four rings of eight, 33 candidates). `planCoralSection` adds one retry at 0.8 scale and never stretches. Anything still failing is skipped with a counted reason (`PlacementReport`).
- **Placement order:** protected habitats first, then hard colonies from largest to smallest, then soft coral, then plants. The order is stable and deterministic.
- **Attachment records:** contact, root, normal, orientation, support share, gap, seat depth and the support id. Static worlds are regenerated deterministically, so nothing new is persisted and saves are unaffected.
- **Quality tiers:** each colony's plan is computed once and shared by the near and far tiers. Quality changes never move, tilt or re-randomise coral (tested).

## 3. Integration

- **Tank sections (`AuthoredReef`):** all coral fields of a section are planned together against the section's own rock node meshes, which are the ones drawn. The sections' plant spots and the aquarium's plants and soft corals are then checked against the shared index. A plant that would grow through coral or a habitat is moved to the nearest free visible spot (12 bounded candidates) or withheld. Plant moves go through the existing reversible `reseated` and `withheld` lists, so presentation swaps and restores still work. The seahorse's sea fan never moves. Caches, records and the index are released on cleanup, and the surface grids right after building.
- **Diagnostics (development only):**
  - `?attach=debug` draws each attachment as a point (green valid, yellow seated contact), its normal (blue) and the protected clearance rings (purple), in two draw calls plus one per zone, and logs the placement report.
  - `auditRoots` / `summariseAudit` audit any world's instanced life along each instance's own growth axis.

## 4. Results

- **Tank, in game:**
  - evaluated 1,340, accepted 1,303, repositioned 156, skipped 37, bounded retries 1,426;
  - skip reasons: no rock under the colony 19, slope 7, occupied 7, unsupported 3, substrate 1;
  - coral by family (accepted/skipped): branching 34/1, cauliflower 28/3, massive 14/3, brain 19/6, plate 33/14, sponge 16/2, soft 48/6;
  - plants: algae 1,091/0, seagrass 16/0, sea fan 4/2.
- **Shipped assets (`tests/attachment-validation-027c.test.ts`):** every accepted colony's contact is on the visible rock (within 1 mm), supported to its family minimum, and seated by exactly its controlled embed (under 8 cm). No two hard colonies merge (pairwise check). At least 78% of colonies are placed, and every skip has a reason.
- **Instanced-life root audit (SwiftShader):**
  - tank, before → after: floating 15 → 9, buried 71 → 60, no surface 12 → 11 (2,293 roots);
  - other worlds: identical before and after (not changed in this pass). This audit is coarse: plants under overhangs count as "buried".

Evidence: `docs/low-poly/pass027c/tank-before-after.jpg` and `tank-low-angle-before-after.jpg` (before on the left, after on the right, same viewpoints). The low-angle shots show colonies that were sunk into the rock now standing on its surface.

## 5. Tests

- **`tests/surface-attachment-027c.test.ts`:**
  - surface queries on flat, rounded, sloped, vertical, concave, transformed, scaled, nested and instanced meshes;
  - seating and embed, substrate and slope rejection, narrow-peak support, base-step detection;
  - orientation per family, determinism, and bounded retries;
  - occupancy for coral against coral, coral against plants both ways, dense seagrass, flexible growth, protected zones, height separation and removal.
- **`tests/attachment-validation-027c.test.ts`:** the real habitat and benchmark sections (see section 4), plus determinism and shared near/far plans.
- **Suite:** typecheck, ESLint and build pass, and all 1,632 tests pass.

## 6. Known limitations

- **Tank only so far:** the shared system is integrated in the tank, the highest-priority environment and the one with the reported problems. The outer reef (`seatOnRocks` on hulls), kelp holdfasts, cave and wreck growth and Antarctic life keep their existing placement. Their root audit is recorded unchanged above, and moving them onto `attach()` is the next step.
- **Audit gaps:** the kelp stalks and the outer reef's life aren't measured correctly by the instanced audit (stalk origins and the hidden distance levels need world-specific handling).
- **Skipped coral:** 37 tank placements (2.8%) are skipped. Most are colonies whose old footprint had no rock under it, or plates on slopes too steep for a table coral.
- **No animation sampling:** animation clearance is a conservative growth and motion radius, not sampled poses.
- **No support-relative records:** customization doesn't move section rocks, so attachments are regenerated, not stored relative to their support.
- **Plate undersides:** a few tilted plate colonies show their undersides from low angles.
