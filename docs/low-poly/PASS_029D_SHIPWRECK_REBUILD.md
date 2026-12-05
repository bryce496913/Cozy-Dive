# Pass 029D — Shipwreck rebuild and interior exploration

Supersedes the Pass 029B report, which described the earlier wreck as the finished rebuild.

## Size

The freighter is enlarged ×1.22 through her pose (`SHIP_LIE.scale`). That pose places her meshes,
colliders, fish habitats, darkness, minis and attached growth together, so they stay in one
coordinate system.

| | Before | After |
| --- | --- | --- |
| Length | 34.8 m | 42.5 m |
| Beam | 8 m | 9.8 m |
| Mast top | 15.5 m | 13.4 m in her frame, about 15.9 m in the cavern |
| Funnel top | 13.6 m | 12.9 m in her frame |

The mast and funnel are shortened so the enlarged ship clears the 17 m roof. She still lists, trims
and is partly buried. The cavern, the kelp shaft and the sea-cave link are unchanged.

Cavern-space users take her new extents from `SHIP_SPAN`:
- the sand heaped round the hull and the rocks kept clear of it;
- the garden keep-outs and the deck-coral height;
- the darkness test and the shaft's light.

`placed()` (the collider transform) now handles a scaled pose.

## Interior

The ship's frame and its colliders share the room definitions in `WreckLayout` (`SHIP.engine`,
`ladder`, `roofHole`, `cabins`, `bridgeOpen`, `ENGINE_MACHINERY`, `CABIN_BUNKS`,
`BRIDGE_FITTINGS`). Spaces:

1. **Cargo hold** (existing): hatch, upper level, after drop, lower zig-zag, starboard breach.
2. **Engine room** (new): through a framed doorway low in the hold's after bulkhead. It holds an
   engine on its bed with cylinder heads, a flywheel and an exhaust trunk, two tanks, a pump,
   deckhead pipework with valve wheels, a control panel with dead gauges, and a ladder up.
3. **Crew corridor** (new): the ladder hatch rises into the deckhouse. A partition makes a corridor
   to the deckhouse door, with doorways into a bunk cabin and a chart/locker room.
4. **Wheelhouse** (new interior): a stair hole in the deckhouse roof leads up. Inside are the helm,
   a navigation console, an engine telegraph and a toppled chair. Its three middle front windows
   are broken out onto the boat deck: the overlook and a second way out.

Routes:
- **Primary:** hatch → hold → breach.
- **Discovery:** hold → engine room → corridor → deckhouse door.
- **Bridge:** corridor → wheelhouse → front windows.

All three are swum with the real swimmer collision in `tests/wreck-rooms-029d.test.ts`, in both
directions.

## Darkness and torch

`WRECK_ROOMS` gains the engine room and the wheelhouse, so the shade and torch come on in them.
The hold-darkness boxes are posed with the ship and built at construction, so the warm-up compiles
them.

## Life

Fish habitats include the maze. Adjusted for the larger hull:
- the swim loops keep cavern-metre radii round her middle, with the wrasse and turtle loops widened;
- the trevally ring and the barracuda column are placed in cavern metres, the barracuda off the
  raked bow;
- the reef shark is raised clear of the banked sand;
- the glassy sweeper shoals are re-spread.

Populations are unchanged.

## Growth

- **Hull and deck growth:** the wreck's own growth layers (#239) scale with the ship.
- **Deck coral gardens:** the hard-coral deck gardens (#240) keep their deck-only and no-interior
  rules. Their keep-outs now include the wheelhouse's open front.

## Limitations

- The enlargement is a uniform scale of the existing hull form plus new rooms. It is not a new hull
  silhouette.
- Interior props are low-poly blocks, tubes and tori in the existing style.
- One outer-reef test ("keeps the outer reef out of the cleft") fails on main as well; it is
  unrelated to this pass.
- Not checked in the browser here.
