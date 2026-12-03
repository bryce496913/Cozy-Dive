# PR #226 follow-up validation

Validated on December 2, 2026 against merge `cbd5082` and its exact first
parent, `8ac7323`.

## Failure provenance

The same unmodified full-suite command (`npm test -- --reporter=dot`) was run
at both commits:

| Revision                 | Failed | Passed | Total | Duration |
| ------------------------ | -----: | -----: | ----: | -------: |
| Parent `8ac7323`         |     34 |  1,662 | 1,696 | 348.20 s |
| Merged PR #226 `cbd5082` |     34 |  1,664 | 1,698 | 352.40 s |
| Follow-up branch         |     23 |  1,675 | 1,698 | 389.71 s |

PR #226 therefore introduced no full-suite failure delta. Its two additional
tests passed on the merge. The eight failures previously reported on the PR
branch do not describe the merged comparison: seven model/catalog failures do
not reproduce at the exact parent, while the coral suite already fails there
as a deterministic geometry assertion rather than a timeout. The lifecycle
timeout also predates PR #226.

`validation/large-creature-review/review.ts` already contains the required
model-map and type corrections in the parent and current main. Repository-wide
typecheck and lint pass without a gameplay or visual-content edit to that file.

## Follow-up changes

- Moved the heavyweight construction profiler out of the normal parallel unit
  suite and gave it a dedicated, single-worker command. Assertions are
  unchanged.
- Added coverage for cancellation, disposal of a late result, duplicate-build
  prevention, and successful repeated entry after the cancelled build unwinds.
- Raised only the two resource-heavy lifecycle suites to a 20-second harness
  timeout. The tests and their assertions are unchanged.
- Extended the browser profiler to the shipwreck and added P95/P99 frame and
  simulation timings.
- Restored the original outer-reef lateral bounds after the playtest regression:
  reef width `±44 m`, swim reach `±29.5 m`, and viewing glass `±32.5 m`.
  Terrain and reef distribution again cover that original area. The level
  seabed depth from the preceding ground-depth request remains intact.

## Validation

- `npm run typecheck`: pass
- `npm run lint`: pass
- `npm run build`: pass (existing large-chunk warnings only)
- `npm run test:loading-profile -- --reporter=verbose`: 1/1 pass, 6.55 s
- `npm run test:stress -- --reporter=dot`: 10/10 pass, 204.30 s
- Full suite: 23 failed, 1,675 passed; no loading/cancellation timeout
- Relevant outer-reef tests: 99/102 pass; the three remaining creature-lane
  assertions reproduce on the parent and were not changed

The remaining full-suite failures are pre-existing content/geometry contract
issues, dominated by the missing polar-bear collection entry. They are outside
this loading/cancellation follow-up and were not masked or weakened.

## Hardware profile

Chromium was run on the managed Linux environment with the existing harness.
The managed browser advanced scripted frames extremely slowly; after 29 minutes
it had completed tank, outer reef, and kelp forest, then was stopped while
measuring shipwreck. These figures are therefore useful for bottleneck
identification, not a complete all-six hardware acceptance run.

| World       | Tick median / P95 / P99 / max | Simulation median / P95 / P99 / max | Draw calls | Triangles | Geometries | Textures |
| ----------- | ----------------------------- | ----------------------------------- | ---------: | --------: | ---------: | -------: |
| Tank        | 11.8 / 43.5 / 54.2 / 54.2 ms  | 2.8 / 9.3 / 17.9 / 17.9 ms          |        144 |    1.20 M |        368 |       31 |
| Outer reef  | 20.4 / 57.1 / 63.5 / 63.5 ms  | 17.1 / 50.5 / 58.2 / 58.2 ms        |         88 |    0.68 M |        586 |      106 |
| Kelp forest | 9.8 / 36.4 / 44.8 / 44.8 ms   | 6.1 / 33.8 / 42.0 / 42.0 ms         |         39 |    2.66 M |        589 |      111 |

Measured transition spikes were outer reef 48.1 ms, kelp forest 102.8 ms, and
shipwreck 1,348.9 ms. The shipwreck transition remains the largest exact
bottleneck. Outer-reef background surface attachment was also prominent in the
CPU sample (`conflict`, 10.6% self share), while fish schooling and habitat
checks dominate steady-state outer simulation. No appearance-affecting change
was made automatically.

The managed run did not reach shipwreck steady state, sea cave, or Antarctic,
so all-six loading times, final coral-generation duration, and post-unload
lease counts still require a run on representative player hardware. The
deterministic construction profile and cancellation/resource tests pass.
