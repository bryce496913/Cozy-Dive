# Loading performance pass

Later work: [Astra phase 5](astra/phase5-performance/README.md) found and removed most of the cost of repeat visits.

Measured on 2 December 2026 with production scene geometry and the same deterministic seeds.
CPU constructor timings use `validation/loading-construction.ts`; browser measurements use
`validation/perf-profile.mjs`. Timings vary with CPU and GPU/driver, so geometry and resource
counts are the stable regression signals.

## Findings

- Antarctic: `IceEnvironment` was the blocking operation (1.3–2.9 s cold in the available
  runners), not garden attachment (33–94 ms). Welding the immutable ice sculpt bases accounted
  for roughly 0.5 s of cold construction. Those bases now prepare one detail level per frame;
  unchanged warm environment construction measured about 0.90 s.
- Shipwreck: `ShipwreckModel` was 0.53–1.03 s. `hullShell` represented about 72% of that time.
  Hull, decks, hold, superstructure, and fittings now build on separate frames, with their exact
  durations included in world build statistics.
- Outer reef: placement calculation was only 3–42 ms. Remaining time was authored template
  construction and GPU warm-up. Reef template groups now yield between batches. Warm-up uploads
  complete instance buffers but rasterises one representative instance into its 1x1 warm-up
  viewport, then restores every authored instance count before display.
- Cancellation: each in-flight world build now has identity and demand state. Leaving a preload
  radius cancels it at the next batch boundary; late results are disposed and cannot delete or
  replace a later visit's build.

## Content invariants

No meshes, placements, wildlife, coral instances, materials, lights, animations, or detail levels
were removed or reduced. The existing random streams and seeds are preserved. Warm-up temporarily
changes only the draw count, never the instance buffer or displayed count.

## Hardware-dependent limits

The available headless Chromium runner uses SwiftShader. A full outer-reef checkpoint can take
minutes there even when individual main-thread batches remain bounded; that wall-clock result is
not representative of hardware WebGL. Shader compilation can also remain driver-dependent where
`KHR_parallel_shader_compile` is unavailable. The harness therefore records blocked-frame and
frame-time percentiles separately from total preparation time, plus renderer geometry/texture and
lease counts for repeated-visit leak checks.
