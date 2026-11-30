# Pass 027C.2 — Complete Surface Attachment and Geometry Clearance

Status: **B — partially complete.** The shared attachment system now places growth in every
environment and checks it against each asset's real geometry. The remaining gaps are listed under
"Known limitations". This pass has had no human visual review, and nothing here claims approval.

## What changed

- **One attachment path for every world.** The aquarium, outer reef, kelp forest, sea cave,
  shipwreck and Antarctic now all place their growth through `SurfaceAttachment`:
  - `placeAsset` places single assets;
  - `attachInstances` (in `AttachmentPlacement.ts`) places instanced growth;
  - `EnvironmentGrowth.ts` wires up the four worlds that had no attachment step before.
- **Placement measured from real geometry.** `AttachmentShape` measures each geometry once and
  caches the result:
  - the footprint (the lowest 5% of the model);
  - body samples above the root band;
  - a sphere proxy of the whole body.

  Placement seats each asset by its real base (`shape.min.y`), not its model origin.

- **Validation on every placement.** Each placement passes these checks, in order:
  1. surface hit along the search direction;
  2. substrate, facing and slope checks;
  3. conform to the footprint's mean normal;
  4. growth orientation;
  5. transformed footprint contact;
  6. body penetration (segments from the spine to the body samples);
  7. animation sweep clearance;
  8. occupancy (broad phase, then narrow-phase sphere overlap).

  Roots may never overlap, and that rule is applied before the broad-phase skip. Habitat zones
  use a precise sphere-intrusion test.

- **Hard coral no longer blocked by plants.** Plants and hard coral sit in separate occupancy
  classes, with narrow-phase limits between them. A new `crust` class covers encrusting growth.
- **Bounded retries.** An asset that fails at full size is retried at smaller sizes:
  - aquarium colonies: 0.8 and 0.66;
  - outer reef: 0.85 and 0.7;
  - instanced growth: 0.85.

  Anything that still fails is withheld and reported, never left floating or buried.

- **Faster SurfaceQuery.**
  - height-field supports;
  - a coarse grid for large triangles (kelp placement went from 6 s to 0.39 s);
  - stamp-array dedupe;
  - a `facing` flag on hits.
- **Root audit fixes.** The audit skips invisible meshes and distance-LOD meshes. It counts a root
  as buried only when the surface above it faces outward.

## Results

Node measurements, except the outer reef, which was measured in a SwiftShader browser.

| Environment              | Accepted / candidates | Notes                                           |
| ------------------------ | --------------------- | ----------------------------------------------- |
| Aquarium habitat section | 156 / 190             | Baseline 161. Plate coral 21 vs 28 (see below). |
| Aquarium benchmark       | 26 / 31               | Baseline 25.                                    |
| Outer reef               | 575 / 633             | Massive 142 / 176; seagrass 129 / 135.          |
| Shipwreck                | 948 / 995             | 0.41 s                                          |
| Sea cave                 | 150 / 150             |                                                 |
| Antarctic                | 328 / 370             | Glass sponges 84 / 110.                         |
| Kelp forest              | 203 / 217             | 0.39 s                                          |

**Density.** The aquarium is down 3% against the baseline, which is inside the 5% budget.

Plate coral is down 25% (28 to 21). The drop was investigated: the rejected plates were either
buried in the rock ledges above them or sat on slopes steeper than they can grow on. These were
real defects, not over-strict thresholds, so the tolerances were not widened.

**LOD contact (test G).** Every accepted aquarium colony's root was cast against the far-tier
rocks. All 157 found contact.

| Far-tier rocks | Median gap | 90th percentile | Max    | Over 3 cm |
| -------------- | ---------- | --------------- | ------ | --------- |
| LOD1           | 2 mm       | 7 mm            | 3.7 cm | 2         |
| LOD2           | 3 mm       | 12 mm           | 4.8 cm | 3         |

**Performance.** Placement runs once, while each world loads:

- outer reef: about 3.1 s (SwiftShader);
- wreck: 0.41 s;
- kelp: 0.39 s;
- cave and Antarctic: well under a second.

There is no per-frame cost. Instance counts and draw calls are unchanged, because withheld
instances are drawn at scale 0 inside the same instanced meshes.

## Tests

- **`tests/attachment-completion-027c2.test.ts`** covers regression cases A–F and I–L:
  - A: body penetration under an overhanging ledge;
  - B: footprint and slope;
  - C: coral against coral;
  - D: coral against plant;
  - E: directional attachment;
  - F: root audit;
  - I: protected habitats;
  - J: occupancy across sections;
  - K: determinism and bounds;
  - L: the instanced adapter and dispose.
- **`tests/attachment-lod-027c2.test.ts`** covers G: contact against the LOD1 and LOD2 rocks.
- **`tests/attachment-validation-027c.test.ts`** was extended with the real-asset footprint,
  penetration, narrow-phase and counting contracts.
- **`tests/lifecycle-dispose.test.ts`** now includes the new `attachment` stage.

## Known limitations

- **H (animation clearance)** is covered only by the sweep inside placement and by case D. It has
  no dedicated test of its own.
- **Before/after captures** for every environment were not produced in this pass. All browser
  checks use SwiftShader, so laptop and GPU performance has not been measured.
- **Winding.** The wreck plating and the cave walls have unreliable winding, so the facing check is
  turned off there. Those worlds rely on the nearest hit along the growth axis instead.
- **Withheld instances** stay in their instanced buffers at scale 0. This costs nothing visible,
  but the vertex work is still submitted.
- **Antarctic glass sponges** are at 76% acceptance (84 of 110). They are large, and the seabed
  under them is uneven. A designer may want to re-space them rather than shrink them.
