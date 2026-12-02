# Pass 027 — Creature and environmental animation polish

## Inventory

| System                                                                    | Input state                                 | Movement                                  | Update                                                   | Deformation                                                                                                                        | Speed relationship                                                            | Status                              |
| ------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------- |
| Tank and world fish (`FishSystem`, `FishMovement`)                        | Simulated fish: speed, velocity, yaw, phase | Swim, hover, forage, rest, burst, scatter | Fixed-step simulation at 1/240 s, interpolated per frame | Tail and rear-body joints, stroke morphs, pectoral joints and morphs                                                               | Cadence scaled with actual speed; amplitude with speed                        | **Refined (below)**                 |
| Authored fish rigs (`AuthoredSchool`)                                     | The fish visual's stroke                    | As above                                  | Per frame, instanced                                     | Stroke morphs, pectoral joints                                                                                                     | Follows the fish                                                              | **Now reads the true fin effort**   |
| Schooling (`FishSchooling`)                                               | Neighbours                                  | Cohesion, alignment, scatter, regroup     | Fixed step                                               | —                                                                                                                                  | Per-fish phase, speed factor and turn factor already desynchronise neighbours | Reviewed, unchanged                 |
| Large creatures (`Cruiser`: sharks, rays, turtles, whales, mantas, seals) | Route, give-way offset                      | Cruise, glide bouts, bank into turns      | Per frame, frame-rate independent (tested)               | Authored per-species `Stroke_Left` / `Stroke_Right` morphs: vertical flukes on whales, lateral tails on sharks, wing waves on rays | Was a fixed rate                                                              | **Stroke now follows actual speed** |
| Moray                                                                     | Den state, diver approach                   | Emerge and retreat, head motion           | Per frame                                                | Head and jaw nodes                                                                                                                 | Behaviour-driven                                                              | Reviewed (Pass 017 contracts pass)  |
| Seahorse, frogfish                                                        | Perch                                       | Still, breathing, fin flutter             | Per frame                                                | Authored                                                                                                                           | Mostly still, by design                                                       | Reviewed                            |
| Nudibranchs                                                               | Slide path                                  | Slow glide, mantle ripple                 | Vertex shader on simulation time                         | Shader ripple anchored at the foot                                                                                                 | —                                                                             | Reviewed                            |
| Crabs and lobsters (`BenthicGait`)                                        | Walk path                                   | Stepping gait                             | Per frame                                                | Leg nodes                                                                                                                          | Gait follows walking                                                          | Reviewed (gait tests pass)          |
| Anemones (`hostAnemoneMotion`)                                            | —                                           | Tentacle sway                             | Shader                                                   | Anchored base, tips bend, neighbours out of phase                                                                                  | —                                                                             | Reviewed (tests pass)               |
| Plants, seagrass, kelp, soft coral                                        | Shared current                              | Sway with travelling flow                 | Shader on simulation time (frozen under reduced motion)  | Anchored base; height-lagged flow, so stems curve rather than tip                                                                  | Per-plant gust phase from each instance's origin                              | Reviewed (anchoring tests pass)     |
| Hard coral                                                                | —                                           | Static                                    | —                                                        | —                                                                                                                                  | —                                                                             | Static, by design                   |
| Treasure chest lid, filter bubbles                                        | Interaction or time                         | Hinge open and close, bubble rise         | Per frame on simulation time                             | Pivoted hinge node                                                                                                                 | —                                                                             | Reviewed (ornament tests pass)      |

## Changes

### Fish: locomotion families (`src/fish/SwimStyle.ts`)

- **Families:** species are assigned **subcarangiform** (default), **carangiform** (trevally, barracuda, silverfish, toothfish: stiff body, tail-driven, pectorals tucked), **labriform** (chromis, clownfish, damsels, wrasses, tangs, butterflyfish, idol, bannerfish, parrotfish: pectoral rowers, smaller tail share) or **hoverer** (gramma, assessor, firefish, cardinalfish, soldierfish, flashlight fish, sweepers: sculling pectorals).
- **Per-family tuning:** each family sets rear-body amplitude, wave lag, tail share and pectoral effort.
- **Pectorals:** they work hardest when hovering and ease off while cruising. They fold back at speed and flare as brakes. Previously they stroked identically at every speed.
- **Thrust:** each fish carries a smoothed thrust value (acceleration). Accelerating strokes up to 35% harder; gliding and braking ease off. Previously only speed set the amplitude.
- **Unchanged:** turn curvature in the tail and reduced motion (half amplitude).

### Large creatures: stroke follows movement (`src/creatures/cruising.ts`)

A smoothed `pace` (actual speed over cruise speed) now sets the stroke rate (55–100% plus) and its strength. A creature hurrying to give the diver room strokes harder and faster, then eases back. Glide bouts, banking and route timing are unchanged, so the wall-visitor schedule is unaffected.

## Frame-rate independence

- The app loop caps frame gaps at 0.1 s, and fish run on a fixed 1/240 s step.
- Cruisers integrate with `dt`. A new test shows identical pace and effort after 12 s at 30 and 120 fps.
- Pause freezes the simulation, because animations advance only while active.

## Evidence

- `pass027/chromis-sequence.jpg`: 12 frames, about 0.12 s apart, of a chromis swimming in the tank (SwiftShader). The tail sweep changes frame to frame with no separation.
- The thrust log matched speed changes. It read negative while the camera hovered near the fish, which is the diver reaction slowing it.
- Video capture was not available in this environment.

## Tests (`tests/animation-polish.test.ts`, 12)

For every family:

- the tail works harder with speed and with acceleration, and less in a glide;
- hovering hands the work to the pectorals, which fold at speed and flare when braking.

Also covered:

- the families differ as designed;
- turns curve the tail, and reduced motion halves it;
- the cruiser stroke is frame-rate independent at cruise pace;
- across the whole tank, thrust matches the direction of real speed changes more than 80% of the time and averages near zero.

## Validation

- Typecheck, ESLint and the build pass.
- Tests: 1545 passed, 4 failed. The 4 failures are the same ones already failing on main.

## Unresolved and not done

- The large creatures' authored stroke morphs were not re-authored or reviewed frame by frame in the browser this pass. Their shapes come from Passes 019 and 084.
- Kelp-, cave- and ice-world visitors that use their own animators (not `Cruiser`) were reviewed by reading code only.
- No real-GPU frame timing has been measured.
