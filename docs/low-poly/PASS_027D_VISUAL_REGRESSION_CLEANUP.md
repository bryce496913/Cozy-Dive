# Pass 027D — Targeted Visual Integration and Regression Cleanup

**Readiness: B — ready with known limitations.** No known P0 or P1 defect remains open. One
confirmed P2 rock artifact (D-04) is open because it needs a Blender remesh. Several visual and
hardware checks remain pending. Human visual acceptance has **not** been given; that belongs to
Pass 028.

All browser evidence below comes from headless Chromium with SwiftShader (software rendering). No
real-GPU or laptop measurements were taken.

## Baseline (main at 70f322f, PR #209 merged)

| Check     | Result on main                                     |
| --------- | -------------------------------------------------- |
| Typecheck | pass                                               |
| Lint      | **fail**: four files not Prettier-formatted (D-01) |
| Tests     | 149 files, 1678 passing                            |
| Build     | pass                                               |
| JS bundle | 5,864,563 B (1,386,335 B gzipped)                  |
| Models    | 30,609,500 B                                       |

## Defect inventory and resolution

Severity follows the brief's P0–P3 scale.

| ID   | Env / asset                                                      | Symptom                                                                                                                                          | Confirmed cause                                                                                                                                                              | Sev | Resolution                                                                                                                                                                                                                                                                   | Test                                                 | Status                    |
| ---- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------- |
| D-01 | repo                                                             | `npm run lint` fails on main                                                                                                                     | 4 docs/tools files not Prettier-formatted                                                                                                                                    | P2  | Formatted                                                                                                                                                                                                                                                                    | lint                                                 | Fixed                     |
| D-02 | Coral library (branching, cauliflower, plate 0/2, soft 0/1, fan) | Dark smudges on smooth coral; inconsistent shading                                                                                               | Faces wound against their neighbours inside one surface. DoubleSide hides the see-through symptom, but creased normals average a flipped face with its neighbours and cancel | P2  | `mesh_orient.py` rewinds each orientable surface: closed surfaces outward, open ones to their majority winding. Non-orientable (overlapping) joins are left as authored. Applied to the table (1,365 tris in 22 meshes) and wired into the Blender exporter. DoubleSide kept | `visual-regression-027d` C                           | Fixed                     |
| D-03 | Sea cave sun-coral cups                                          | Cups wound inward under a single-sided material (signed volume < 0): outer walls culled, cups read hollow                                        | Exported inside-out                                                                                                                                                          | P1  | Rewound outward (same tool)                                                                                                                                                                                                                                                  | C                                                    | Fixed                     |
| D-04 | Aquarium West Massif, west end (x −16.4…−12.6, near the seabed)  | Crumpled, shattered patch on a softly faceted rock (captured from above and behind)                                                              | Composed rocks R21, R9 and R25 interpenetrate: 795 folded edges (>160°), 175 open, 12 non-manifold. The other formations have ≤16 folded edges                               | P2  | Local Taubin relaxation tried and **rejected**: folds rose 795→916, because smoothing cannot untangle intersecting shells. Needs a local remesh in Blender (unavailable here). The moray den (x −9…−7.75) is outside the region                                              | B (guards the other six formations; bounds this one) | **Open** → Pass 028 / art |
| D-05 | Flexible-life attachment                                         | The motion envelope under-represented the real sway: soft coral bends up to 0.20 h at peak flow against a 0.08 envelope; fans 0.071 against 0.06 | Envelope constants were not tied to the shader's deformation                                                                                                                 | P1  | `plantFlowAt` is a CPU reference of the plant shader. Envelopes are now soft 0.22 and fan 0.08, verified against every shipped soft, fan and plant geometry and sway. Seagrass and algae were already covered                                                                | `animation-clearance-027d`                           | Fixed                     |
| D-06 | 027C.2 carry-over                                                | No dedicated animation-clearance regression                                                                                                      | —                                                                                                                                                                            | P1  | Added: a colony whose root and resting body are valid but whose sway cuts the rock beside it is rejected for `animation`. It is accepted rigid, or with the rock moved clear                                                                                                 | `animation-clearance-027d` B                         | Fixed                     |
| D-07 | Vegetation fitting (`fittedPlant`)                               | `?reef=original` meadow blades crushed 20–44× flat. Default-tank halimeda and caulerpa stretched 2.2–2.8×; turtle grass 2.6–2.9×                 | Exact box fit into old template bounds                                                                                                                                       | P2  | Height and base centre stay exact; width and depth within 1.6× of the height scale (`PLANT_FIT_MAX_ANISOTROPY`)                                                                                                                                                              | `vegetation-library`                                 | Fixed                     |
| D-08 | Shipwreck dolphin pod                                            | Pod swims into the rock in view when the swimmer is near the exit wall (the PR #203 limitation)                                                  | Passes start and end 6 m inside the end walls; the fog hides only beyond ~15 m                                                                                               | P1  | When the swimmer is within 22 m of the exit wall, the pod makes a level U-turn 8 m short of it and leaves through the murk at the far end. Otherwise it crosses straight, as before. Pod, lanes and schedule unchanged                                                       | `wreck-dolphin-pod` (fails on main, passes now)      | Fixed                     |
| D-09 | Field guide framing                                              | Tube sponges clipped at the card top; tall models filled the full height                                                                         | Fit by largest dimension only; bounds also counted hidden objects                                                                                                            | P2  | `visibleBounds` uses visible meshes only; tall models fill at most 88% of the height                                                                                                                                                                                         | `visual-regression-027d` G; contact sheet            | Fixed                     |
| D-10 | Legacy code                                                      | Nine superseded code-built creature geometries (`*Coded`), unreferenced anywhere, plus their helpers                                             | Kept "for reference" after the Blender rebuilds                                                                                                                              | P3  | Removed (≈1,000 lines). `*Coded` functions the tests use as reference fixtures are kept                                                                                                                                                                                      | tsc, lint, tests                                     | Fixed                     |
| D-11 | Field guide                                                      | Very small previews: mimic octopus (0.7% of the card), ribbon worm, western gull; rays seen nearly edge-on                                       | Thin or spread-armed shapes fitted by their largest dimension; camera pitch shows flat animals edge-on                                                                       | P3  | Documented; not changed (would need per-entry framing)                                                                                                                                                                                                                       | —                                                    | Open                      |
| D-12 | Field guide                                                      | Sarcastic fringehead does not move                                                                                                               | Registry motion is `still`                                                                                                                                                   | P3  | Documented (catalog motion is out of scope)                                                                                                                                                                                                                                  | —                                                    | Open                      |

## Placement density

| Section                    | main      | 027D                                                    |
| -------------------------- | --------- | ------------------------------------------------------- |
| Aquarium habitat section   | 157 / 190 | 156 / 190 (one soft colony withheld for sway into rock) |
| Aquarium benchmark section | 26 / 31   | 26 / 31                                                 |

These were measured in Node from the shipped GLBs.

The outer reef's soft corals and fans use the same corrected envelope. Their browser count was
**not** re-measured in this pass (pending).

The wreck, cave, kelp and Antarctic placements do not use the changed profiles, except the wreck's
fan growth (fan envelope 0.06 → 0.08). Those counts were not re-measured (pending).

## Animation evidence

- **Field guide:** contact sheets at three moments of each entry's cycle, with the turntable off
  (`spin: false`), so pixel change is the creature's own motion. 112 of 116 entries move. The
  still ones are the three hard corals (correct) and the fringehead (D-12).
- **Pufferfish:** verified only by existing unit tests. No in-browser capture of the inflation
  sequence was taken (pending).
- **Dolphins:** verified by simulation tests. No in-browser capture was taken (pending).

## Visual evidence

Generated with these harnesses, which are included:

- `validation/visual-tour.mjs`: 23 fixed views across tank, outer reef, kelp, wreck, cave and ice,
  for both main and this branch.
- `validation/field-guide-sheet.mjs`: all 116 entries, real preview builder.
- `validation/defect-views.mjs`: close views of the D-04 site.

Captures stay out of the repository (size). Reproduce them with each script's header command.

## Performance

| Measure        | main         | 027D                                       |
| -------------- | ------------ | ------------------------------------------ |
| JS             | 5,864,563 B  | 5,866,013 B (+0.02%)                       |
| Models         | 30,609,500 B | 30,609,500 B (unchanged; no GLB rewritten) |
| Per-frame work | —            | No per-frame validation added              |

The animation envelope is checked at placement time only. The dolphin U-turn is closed-form, with
no allocation per frame.

Draw-call and triangle counts per tour view are compared in the PR description. They come from
SwiftShader only.

## Scorecard

Statuses below are automated and software-rendered checks only. Real-hardware validation is
**PENDING** everywhere, and human acceptance is **PENDING** everywhere.

| Area        | Load           | Geometry             | Material               | Attachment        | Animation clearance | Creatures       | Habitats          | LOD                     | Collision         |
| ----------- | -------------- | -------------------- | ---------------------- | ----------------- | ------------------- | --------------- | ----------------- | ----------------------- | ----------------- |
| Office      | PASS (tour)    | PENDING              | PENDING                | N/A               | N/A                 | N/A             | N/A               | PENDING                 | PENDING           |
| Aquarium    | PASS           | **FAIL (D-04 open)** | PASS (coral)           | PASS              | PASS                | PASS (guide)    | PASS (unit tests) | PASS (LOD contact test) | PASS (unit tests) |
| Outer reef  | PASS           | PASS (rock audit)    | PASS                   | PENDING (recount) | PASS                | PASS            | PASS (unit tests) | PENDING                 | PASS (unit tests) |
| Kelp forest | PASS           | PASS (rock audit)    | PASS                   | PENDING           | PASS (plants)       | PASS            | PASS (unit tests) | PENDING                 | PASS (unit tests) |
| Sea cave    | PASS           | PASS (rock audit)    | PASS (sun coral fixed) | PENDING           | N/A                 | PASS            | PASS (unit tests) | PENDING                 | PASS (unit tests) |
| Shipwreck   | PASS           | PENDING              | PENDING                | PENDING           | PASS (fan)          | PASS (dolphins) | PASS (unit tests) | PENDING                 | PASS (unit tests) |
| Antarctic   | PASS           | PENDING              | PENDING                | PENDING           | PENDING             | PASS (guide)    | PASS (unit tests) | PENDING                 | PASS (unit tests) |
| Field guide | PASS (116/116) | PASS                 | PASS (opaque bodies)   | N/A               | N/A                 | PASS            | N/A               | N/A                     | N/A               |

## Not done in this pass

These were outside what could be completed and verified here:

- the West Massif remesh (D-04);
- per-creature in-game inspection beyond the field guide sheet, including the frogfish, moray,
  Antarctic anemone and soft coral in their habitats;
- browser pufferfish inflation frames;
- an LOD swim-through;
- an in-game collision sweep;
- outer reef and wreck placement recounts after the envelope change.

### For Pass 027E

- The JS bundle is 5.9 MB (1.39 MB gzipped).
- The removed dead code was already tree-shaken, so the bundle did not shrink.

### For Pass 028

- D-04.
- D-11 and D-12.
- Human visual acceptance of every environment.
