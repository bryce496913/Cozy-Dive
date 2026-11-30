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
