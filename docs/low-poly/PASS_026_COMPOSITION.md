# Pass 026 — Habitat composition and environmental art direction

This pass depends on the stylised coral in [#192](https://github.com/bryce496913/Cozy-Dive/pull/192): it is branched from it, so the captures show the new coral.

## Environment review

All captures are SwiftShader, built with the app's renderer. Mean frame brightness is 0–255.

| Environment             | Brightness          | Review                                                                                                                                                                                            | Action                               |
| ----------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Office                  | —                   | Warm, readable, chamfered furniture (025b). The tank housing frames the miniature tank.                                                                                                           | None                                 |
| Aquarium                | —                   | Reef massifs carry varied stylised coral colonies (pastel hues per variant, so the reef is not uniformly saturated). Clear sand channel and spawn. The **treasure chest sat alone on bare sand**. | **Chest garden** (below)             |
| Outer reef / open water | 10–29               | Darkens with depth and distance by design (Pass 026 "the blue"). Open water is left empty on purpose.                                                                                             | None: preserves the open-water scale |
| Kelp forest             | 107–119             | Clear lane, faceted boulders with sea stars and urchins, layered canopy. Broad seabed planes (024c).                                                                                              | None                                 |
| Sea cave                | 71–95               | Light shaft and pool read as a focal point; ledges frame the cavern.                                                                                                                              | None                                 |
| Under the ice           | 86–101              | Distinct faceted bergs, filtered light, clear movement space.                                                                                                                                     | None                                 |
| Wreck cavern            | **48–55 (darkest)** | The near-black ground light flattened the faceted hull's undersides.                                                                                                                              | **Gentle lighting lift**             |

## Changes

### Aquarium: chest garden (`src/environment/ChestGarden.ts`)

The treasure chest is framed by a small planted bed:

- tall seagrass behind it;
- caulerpa and red algae at its back corners;
- short grass at its sides.

Its front (the approach and the lid's swing) stays open sand. Details:

- **Tufts:** 10, from the shared vegetation library, swaying with the tank's own plant material. That material's shader is instanced, so the bed is one instanced draw per plant kind (four draws).
- **Collision:** none; plants only, so collision, fish routes and the chest interaction are unchanged.
- **Placement:** follows the chest's actual bounds and yaw. Ornaments are fixed (not editable), so no saved or custom layout is touched.
- **Cleanup:** disposal is idempotent; the lifecycle test caught a double dispose.

### Wreck: light rig (`src/config/waterProfiles.ts`)

- Ground colour `0x161c1c` → `0x2c3a3a`.
- Hemisphere 0.9 → 1.05.
- Fill 0.35 → 0.5.

Measured brightness rose only slightly, from 47.9 to 48.7 and from 53.5 to 55.1 on the two comparison views. The murk is kept, but undersides are no longer black. See `pass026/wreck-before.png` and `pass026/wreck-after.png`.

## Habitats

Each habitat already has automated contracts, and all of them pass:

- clownfish anemone open centre;
- moray den carved through rock, open at its mouth;
- frogfish seated at its perch height;
- seahorse fan perch;
- nudibranch surface contact;
- rare-miniature seats and the wreck's fit-to-box perches.

The stylised coral keeps every envelope, so no seat moved. Nothing secret was highlighted.

## Navigation and performance

- Navigation: no colliders were added or moved. Route, passage, wreck-circuit, shelter, long fish-simulation and tank-baby suites all pass.
- Performance: +4 draw calls in the aquarium (the garden). No change elsewhere.

## Validation

- Typecheck, ESLint and the build pass.
- Tests: 1532 passed, 4 failed. The 4 failures are the same ones already failing on main.
- SwiftShader only. No real-GPU or laptop performance has been measured.

## Not done

- No larger re-layout of any world. Their structure was judged sound, and the brief asks not to multiply assets.
- The outer reef's darkness is a deliberate earlier design and was left as it is.
