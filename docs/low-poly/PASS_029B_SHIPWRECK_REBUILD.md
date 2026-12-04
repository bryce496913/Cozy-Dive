# Pass 029B — Shipwreck Rebuild and Interior Exploration

## Goals and result

Pass 029B replaces the early wreck landmark with an original, enterable low-poly steel freighter.
The surrounding wreck cavern, its world bounds, approach shaft, coral gardens, discoveries, and
exterior wildlife remain in place. The finished wreck is the biome's hero object while leaving a
wide exterior circuit around the hull.

The implementation was audited against the final Pass 029B brief on December 4, 2026. The current
main branch already contains the completed rebuild and its later visual-quality refinements; this
report records the resulting design and validation rather than duplicating or replacing that work.

## Reference interpretation

The CGTrader vessel was used only as broad direction: an industrial silhouette, multiple exterior
levels, readable openings, internal framing, and a rusted abandoned mood. Cozy Diver's ship is an
original code-authored freighter. It does not import or reproduce the commercial model.

## Current versus rebuilt wreck

The former landmark was primarily an exterior object. The rebuilt ship is a coherent plated hull
with a forecastle, main deck, cargo hatch, deckhouse, wheelhouse, bridge wings, funnel, mast,
derrick, railings, anchors, deck machinery, propeller, and rudder. Weathered plate seams, dents,
torn edges, rust runs, settled silt, and marine growth preserve the softened low-poly style while
making the silhouette legible in the cavern's dense water.

The ship frame is 34.8 m long (`z -49` to `-14.2`), 8 m wide amidships, and approximately 15.4 m
from keel to masthead. It remains comfortably inside the unchanged 52 m by 62 m wreck cavern,
with exterior water on every side.

## Exterior design and biome integration

- A fine bow, full amidships body, rounded/undercut stern, list, trim, and partial burial make the
  vessel read as a grounded wreck rather than a level prop.
- The shaft still delivers the player above the deck and preserves the established approach view.
- Thirty deterministic growth sites distribute coralline mats, turf, sponges, plates, and fans
  across hull and deck surfaces without closing entries.
- Existing cavern rocks, gardens, marine snow, fog, discoveries, and exterior animal routes remain
  unchanged. Attached growth uses the shared attachment lifecycle and collision rules.

## Interior exploration layout

There are two principal interior volumes: the cargo hold below the main deck and the aft
deckhouse/bridge room. The hold is split into upper and lower routes by a tween deck. Plate baffles
alternate their openings from side to side, creating a deliberate zig-zag route rather than an
empty box. Cargo, ribs, beams, bulkheads, supports, and the broken structure provide landmarks and
line-of-sight breaks.

The primary route descends through the cargo hatch, crosses the upper hold, drops through the aft
opening, and returns forward through the lower baffles to the hull breach. The deckhouse is a
smaller, separate upper room. Exterior ladders and multi-level deck structures provide vertical
visual circulation without forcing the swimmer through narrow stair collision.

## Entries and exits

Three independently usable entries are retained and covered by traversal tests:

1. The large open cargo hatch from the main deck.
2. A ragged, swimmable breach in the starboard hull.
3. The forward deckhouse door into the bridge room.

The hatch and breach form a through-route, so interior exploration never depends on one concealed
opening. Collision leaves each aperture wider than the swimmer clearance and keeps the surrounding
deck, hull, and door frame solid.

## Darkness and player light

`wreckShade` measures how deeply the camera is inside the hold or bridge. Scene ambient light,
water colour, and fog ease toward darkness instead of switching abruptly. Dark interior volumes
make openings read as near-black from outside and are hidden once the swimmer crosses inside.

The scene-owned warm spotlight is compiled during warm-up, follows the camera, and fades in with
the same interior factor. It fades out on exit and requires no new shader compilation when
re-entering. Pause and reduced-motion states use the existing scene lifecycle; the light and its
target are disposed with the scene.

## Creature habitats

Glassy sweepers occupy two compact regions at opposite ends of the hold, and a Queensland grouper
patrols a deterministic path along its centre. The hold patrol remains within the fully dark room.
Schooling fish use `wreckHabitat`, whose obstacle set is the same wreck collision used by the
player, so sealed hull plating, bulkheads, deck, and superstructure remain solid to their steering.

Decorator crabs, painted greenling, skeleton shrimp, and the juvenile wolf eel use deterministic,
collision-checked wreck microhabitats. Existing exterior schools, turtles, sharks, rays, groupers,
dolphins, wrasse, barracuda, and trevally remain around the ship.

## Collision and navigation

The hull uses lightweight convex and box proxies rather than mesh collision. Separate proxies
cover the bow, stern, hull plating, deck around the hatch, breach edges, deckhouse walls and roof,
wheelhouse, gear, and hold maze. The visual tear is guaranteed to contain the collision opening.
Interior baffles are shared by rendering and collision, preventing the route from drifting out of
alignment. No general-purpose navigation system was introduced.

## Performance and ownership

The wreck is staged across frames during world construction. Related pieces are merged, repeated
life uses instancing or existing posed-creature systems, collision stays coarse, and the torch is
pre-warmed. Environment, model, maze, attachment, wildlife, miniature, light, geometry, material,
and asset-lease lifecycles all have explicit disposal paths.

## Validation

The focused audit uses the existing shipwreck suites for:

- hatch, breach, and deckhouse entry;
- solid deck, hull, and deckhouse boundaries;
- interior darkness and exterior visibility;
- hold-maze bounds and route clearance;
- hull-tear visual/collision agreement;
- contained grouper and schooling-fish habitat;
- deterministic miniature habitats and discovery placement;
- staged loading and disposal behavior.

For this playtest handoff, the requested lightweight validation was used: TypeScript checking plus
the focused shipwreck, wreck-life, wreck-miniature, and overhaul tests. The user will perform the
final visual and traversal playthrough on target hardware.

## Known limitations

- The bridge is a compact room; the wheelhouse above is exterior silhouette rather than another
  full interior deck.
- Vertical movement is designed for swimming. Exterior ladder/stair forms are visual structure,
  not walking mechanics.
- Interior darkness is room-volume based rather than portal-aware volumetric fog. This keeps the
  browser render path lightweight and deterministic.
- Final frame time and GPU behavior remain hardware-dependent and should be judged during the
  requested playthrough.
