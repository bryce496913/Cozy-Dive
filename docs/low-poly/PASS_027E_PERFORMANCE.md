# Pass 027E — Asset Loading and Performance Optimization

A lightweight pass. No visual, density, attachment or gameplay change.

## Baseline (main at b22e507)

The production build put almost everything in a single entry chunk:

- JavaScript at startup: **4,981,760 B** (1,208,983 B gzipped, `gzip -9`).
- Every world's code and its generated mesh tables loaded with the first page. That includes the
  1.15 MB-source `smallMeshesB8` used only by the cave, ice and outer-reef creatures.

## Changes

1. **World code on demand.** The kelp forest, sea cave, Antarctic and shipwreck scenes are
   `import()`ed inside their existing asynchronous staged builds. The outer waters' module starts
   loading as soon as the swimmer is in the tank, and the scene is constructed, as before, once
   the swimmer is within the passage's preload distance.
2. **Tank code no longer drags in other worlds.**
   - `TankCollectionArt` loads the other worlds' creature shapes (`TankCollectionShapes`) inside
     its already-async `acquireCollectionArt`.
   - `TankDecoration` loads the cave arch builder inside its already-async load.
   - `hullTop` moved to `player/collision` (it was the tank's only import from `OuterReef`).
   - `RIBBON_WORM_COLOUR` moved to `IceMiniAnimation` (it was the tank's only import from
     `IceCritters`).
3. **Test fix.** The Antarctic garden test now asserts the configured `GARDEN` counts. It had
   been failing on main since Pass 027D.2 raised them.

## Measured

Measured from the production build. Startup set = entry chunk + its `modulepreload` chunks.

|                      | main         | 027E         | Change                  |
| -------------------- | ------------ | ------------ | ----------------------- |
| Startup JS           | 4,981,760 B  | 3,528,949 B  | **−29%**                |
| Startup JS (gzip -9) | 1,208,983 B  | 990,999 B    | **−18%**                |
| Total build          | 38,938,801 B | 38,959,684 B | +0.05% (chunk overhead) |

The remaining startup JS is mostly the tank's own tables: rock, coral, vegetation and fish meshes.

## Validation

- Typecheck, lint and build pass.
- Tests: 1,691 passing.
- The visual tour (all six worlds, in SwiftShader) was run against this branch; the result is in
  the PR description.
- There are no real-GPU frame timings. Draw calls and triangles are unchanged by construction: no
  rendering code changed.

## Deferred

- **Coral garden meshes.** Pass 027D.2 builds them per world at load. They could be cached
  across revisits, but this is not needed yet.
- **The tank's own tables (~2.5 MB).** Moving them to binary assets (for example GLB or
  quantised buffers) rather than TS modules would be the next large saving, but it changes the
  pipeline, so it is out of scope here.
- **Duplicate Draco wrapper.** Two copies (~58 kB each) come from two decoder paths. Unifying
  them is a small follow-up.
