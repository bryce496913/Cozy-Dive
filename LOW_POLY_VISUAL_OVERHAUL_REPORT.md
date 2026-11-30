# Low-poly visual overhaul — audit report (Pass 028, first stage)

Status: **READY WITH KNOWN LIMITATIONS.** Not visually accepted: that waits for the project owner's playthrough. The coral library is being redesigned separately (Pass 027A).

## Runtime legacy-asset audit

Method: every world (aquarium, kelp forest, sea cave, under the ice, wreck, outer reef, office) was built in the browser with the app's renderer. Every visible mesh whose material still carried an image map was then listed. This audit checks what is actually drawn, not just the files.

| Found                                                                            | Where                | Resolution                                                                                                                                                                                               |
| -------------------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5 Pass 015 nudibranchs with photographic skin maps (`creatures/nudibranchs.glb`) | Aquarium             | **Re-authored as faceted slugs** from their own vertex-colour regions (about 6.5k → 900 triangles each, flat facets, no images; 550 KB → 43 KB). Script: `tools/art/lowpoly/props/facet_nudibranchs.mjs` |
| Reef debris shells and rubble with photographic coral maps                       | Aquarium, outer reef | **Flat faceted debris material** (`debrisMaterial`)                                                                                                                                                      |
| Reef sponges (benchmark and habitat) with normal and roughness maps              | Aquarium             | **Faceted** (maps removed, flat shading)                                                                                                                                                                 |
| A leftover `metalnessMap` on the sand                                            | Aquarium, outer reef | `facetMaterial` now clears every map slot                                                                                                                                                                |
| Marine-snow and mote particle sprites                                            | All worlds           | Retained: technical particle sprites, not surface realism                                                                                                                                                |
| Screens, posters, clock face, street view, floor and ceiling tiles               | Office               | Retained: imagery and patterns on manufactured objects                                                                                                                                                   |

### Shipped GLBs still containing images

These were checked against runtime:

- **Fish libraries (18):** not drawn. Canonical faceted Pass 017 fish are generated in their place. Retained as source assets.
- **Great white, minke, sea otter, western gull, barracuda:** not drawn. Pass 019 generated faceted builders are used (`largeCreatureAsset`). Retained as source.
- **`reef-environment.glb` (21 images):** its rocks are re-faceted (024a). Its debris materials are now replaced. Its textures remain in the file, and its sponge relief source is no longer applied.
- **`anchored-life`, `cave-minis`, `acropora`:** not visible in any scan. Hidden-until-discovered creatures need a runtime check during the playthrough.

## Long-standing test failures: resolved

The 4 failures carried since Pass 024 were **stale tests**, not regressions. The owner's commit `1777a37` ("Redesign reviewed large creature families") gave the bat ray, scalloped hammerhead and Weddell seal pup their own models, taking the roster from 22 to 25. The tests were updated to that contract.

## Automated validation (this branch)

- `npm run typecheck` passes.
- `eslint .` passes.
- `npm run build` passes. Entry bundle 3,386 kB / 788 kB gzip, against Pass 015's 1,636 kB / 498 kB. **This is a +107% increase that needs investigating:** the generated coral and vegetation mesh tables are embedded in the bundle.
- `npm run test`: **139 files, 1,549 / 1,549 passed.**

## Performance

- No comparable runtime measurement was taken in this stage. The Pass 015 baseline (aquarium close-up: 94 draw calls, 898k triangles) used a specific harness view that was not re-run.
- Every capture in these passes used SwiftShader. **Pending local measurement** on the target MacBook Air (Settings → Show frame time).

## Remaining before READY FOR LOCAL PLAYTHROUGH

- Coral redesign (Pass 027A).
- Bundle-size investigation.
- Reconciliation of the full inventory records (1,573 technical records remain "pending" from the Pass 015 census).
- Lifecycle long-session run (`npm run test:stress`).
- Performance run on real hardware.

## Local playthrough commands (from `package.json`)

```bash
git fetch origin main && git checkout main && git pull
```

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run test
```

```bash
npm run test:stress
```

```bash
npm run build:benchmark && npm run preview
```

Checklist (each world): office and tank glass; aquarium (chest garden, nudibranchs, coral, moray, clownfish, seahorse, frogfish); outer reef and its open-water visitors; kelp forest; sea cave; under the ice; wreck interior and exterior; every passage both ways; pause and resume; settings; tank customisation; save and reload.

## Pass 028 — Stage 2 (final audit)

**Readiness: B — ready with known limitations** (for the owner's local playthrough). No P0 is
known. The one P1 found during this audit is fixed. Human visual acceptance and real-hardware
performance are **pending**.

### Revision and passes

The audit is of main at 516d0fc, which includes:

- 027A: coral redesign;
- 027B: rock redesign;
- 027C and 027C.2: surface attachment and clearance;
- 027D: regression cleanup;
- 027D.2: coral gardens;
- 027E: lazy world loading.

### Corrections made in this audit

- **P1, fixed: outer reef freeze during the tunnel.** The 027D.2 coral gardens (569 colonies, 240
  foundations, 48 gardens) were placed in one synchronous step: 7.35 s in this container, a
  multi-second freeze on the way into the outer waters. They are now built a garden at a time
  (`buildCoralGardensAsync`, about 150 ms per step here), before the reef reports ready. The
  placements are identical: 569 / 240 / 48 re-measured.

### Validation (automated / software-rendered)

| Check                                      | Result                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Typecheck, lint, build                     | Pass                                                                                                  |
| `npm run test`                             | 1,691 / 1,691                                                                                         |
| `npm run test:stress` (long session)       | 10 / 10                                                                                               |
| `validation/visual-tour.mjs` (SwiftShader) | 23 / 23 views, 0 errors; office → tank → outer → kelp → wreck → cave → ice and back                   |
| `validation/field-guide-sheet.mjs`         | 116 / 116 entries load with the real preview builder after 027E's lazy loading; none blank or clipped |
| Attachment and clearance                   | 027C.2 / 027D regression suites pass; every 027D.2 garden colony goes through `placeAsset`            |
| Startup JS (027E)                          | 3.53 MB (0.99 MB gzipped), down from 4.98 MB                                                          |

### Density (measured)

| World      | Measured                                                     |
| ---------- | ------------------------------------------------------------ |
| Aquarium   | 155 existing + 127 garden colonies (Node)                    |
| Outer reef | 569 garden colonies on top of ~575 existing growth (browser) |

The wreck, cave and Antarctic garden counts are not measured separately. Those worlds load with
their growth in the tour.

### Remaining defects

- **P2 — D-04.** The West Massif's west-end crumple needs a Blender remesh.
- **P2 — empty foundations.** Some outer reef foundation stones carry no colony: pale stones on the
  sand. They are judged acceptable; the playthrough should confirm.
- **P3 — D-11 / D-12.** Small field guide framing for thin creatures; the fringehead does not
  move.

### Pending

- **Human acceptance** of every world.
- **Real-GPU frame timing** on the MacBook Air (Settings → Show frame time).
- **In-person checks:** the pufferfish inflation and the dolphin turn-back.

### Local playthrough checklist

1. **Office:** glass, walk to the tank, dive.
2. **Aquarium:**
   - coral gardens on both massifs and the stone foundations;
   - chest, filter, moray den, clownfish anemone, seahorse fan, frogfish perch;
   - customisation; save and reload.
3. **Outer reef:**
   - coral coverage and foundations;
   - no hitch in the tunnel;
   - pufferfish inflates when approached;
   - octopus den, cleaning station, big visitors.
4. **Kelp forest:** kelp identity, the sinkhole, the cleft.
5. **Shipwreck:**
   - rock gardens; the hull still readable;
   - interior and the torch;
   - dolphins turn before the far wall when you are near it.
6. **Sea cave:** sponge gardens, light shaft, rare creatures.
7. **Antarctic:** denser sponges, soft corals and anemones; open lanes; seals and penguins.
8. **Field guide:** every card, animation, expanded view.
9. **Every passage both ways:** pause and resume, quality settings, high-detail benchmark.

Commands: as listed above. Also:

- `npm run build:benchmark && npm run preview` for the high-detail benchmark;
- `?attach=debug` on the game URL for the attachment diagnostics overlay.

### Pass 028 polish — the three remaining items, resolved

- **D-04, West Massif crumple: fixed.**
  - **Rebuild.** The formation was rebuilt in Blender (bpy 5.3) with `tools/art/pass028/`: voxel
    remesh (3.5 cm), the moray's den tunnel carved back along its axis, decimation to the
    original budget, and the original colours (with the weathering alpha) and UVs transferred
    back.
  - **Result.** Folded edges went from 795 to 84 and open edges from 209 to 0; the bounds are
    unchanged to within 3 cm.
  - **Checks.** The den and habitat tests pass, and the guard test now holds the massif to the
    same <1% bar as the other formations. Colonies and plants re-attach to it at load.
- **Bare foundation stones: fixed.** A foundation that no colony took root on is now removed from
  both the surfaces and the drawing (`SurfaceQuery.remove`). The outer reef keeps only the stones
  under coral.
- **Field guide: fixed.**
  - **Flat animals** (rays, gull) are tipped to show their backs: eagle, manta and bat rays and
    the gull now fill about 2× more of their cards.
  - **Very long, thin animals** use more of the card: ribbon worm ×2.5, mysids ×2.6, juvenile wolf
    eel ×1.7.
  - None clip.
  - **The fringehead** breathes between its gapes, so its card now moves.
  - The octopuses with widely spread arms remain small (inherent to their shape).
