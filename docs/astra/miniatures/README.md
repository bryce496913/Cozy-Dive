# Miniature creatures touch-up

A light pass over the smallest animals. Eight were so simple they barely looked like themselves, three had a part floating off their backs, and four carried far more triangles than anyone could see.

![Before and after](before-after.jpg)
![At home: cleaner shrimps, a comb jelly, a salp chain and Christmas tree worms](at-home.jpg)

## What changed

**Rebuilt**

- **Ornate ghost pipefish:** its plank fins are now rayed, streaked fans, on a ringed body with skin threads.
- **Harlequin shrimp:** ringed blue spots, two broad paddle claws, leaf-shaped feelers, banded legs and a tail fan.
- **Cleaner shrimp:** pale flanks, a white stripe down a red back, six white whips, small claws and a tail fan.
- **Comb jelly:** eight narrow shimmering comb rows on a rounded body, with two fringed tentacles.
- **Salp:** hoops of muscle round an open barrel, with its gut showing inside.
- **Sea butterfly:** a coiled shell under two rayed wings.
- **Christmas tree worms:** feathered spirals that cup upwards. They were three stacked cones on a trunk, like fir trees.
- **Pikachu nudibranch:** ridged black feelers in sheaths, two long horns banded black and tipped blue, and a frilled gill.

**Repaired:** the gill plumes of the purple-edged chromodorid, blue-dotted dorid and violet dorid stood about 2 cm clear of their backs. They now grow out of the skin.

**Lightened:** the giant isopod, red octopus, wonderpus and weedy seadragon look the same with roughly half the triangles.

Homes, routes, animations, album entries and saves are unchanged. Overall sizes are within about a centimetre of before.

## Triangles

| Animal                | Before | After |
| --------------------- | -----: | ----: |
| Ornate ghost pipefish |    148 | 1,014 |
| Harlequin shrimp      |    332 | 1,520 |
| Cleaner shrimp        |    206 |   906 |
| Comb jelly            |     64 |   322 |
| Salp                  |     76 |   468 |
| Sea butterfly         |     74 |   292 |
| Christmas tree worms  |    104 |   304 |
| Pikachu nudibranch    |    214 |   737 |
| Giant isopod          | 12,456 | 6,200 |
| Red octopus           | 10,768 | 4,400 |
| Wonderpus             |  9,844 | 4,400 |
| Weedy seadragon       |  5,966 | 3,600 |

The art direction suggests 100–500 triangles for small creatures. Four of the rebuilt ones are above that: they are rare or few, and seen from about a metre. The four lightened ones are still well above it, to keep their outlines and markings: at 4,800 the isopod began to lose its shell rings.

## Cost per world

Triangles drawn from the standard viewpoint, before and after. Draw calls are the same everywhere.

| World      |    Before |     After | Change |
| ---------- | --------: | --------: | -----: |
| Aquarium   | 1,013,568 | 1,013,950 |  +0.0% |
| Outer reef |   827,509 |   863,930 |  +4.4% |
| Kelp       | 1,224,277 | 1,224,277 |   0.0% |
| Shipwreck  | 1,287,134 | 1,312,334 |  +2.0% |
| Sea cave   |   886,601 |   886,601 |   0.0% |
| Under ice  | 1,484,521 | 1,533,365 |  +3.3% |

The reef's and wreck's rise is mostly the worms, which are drawn by the hundred; under the ice it is mostly the salps. The lightened animals were out of view from these viewpoints, so their saving does not show here.

## How it works

- `tools/art/lowpoly/mini_parts.py` holds the shared parts: rayed fins, spotted plates and barrels. The animals are in `small_rare_creatures.py`, `small_b7.py` and `small_b8.py`.
- `tools/art/lowpoly/simplify_minis.mjs` drops whole vertices and never moves one, so colours and every pose stay the original's.
- `tools/art/lowpoly/props/seat_nudibranch_gills.mjs` lowers the gill plumes.
- `validation/miniatures-turnaround.mjs` draws the changed models from four sides and in their poses.

## Checks

- 2,043 unit tests, typecheck, lint and build pass. New tests hold the triangle budgets, the poses of the lightened models, the worms' space and the seated gills.
- All 64 readability cases pass, including every rare miniature.
- All 15 changed album cards are filled and unclipped through their whole turn.
- Every world was watched for 300 seconds against the creature baseline. Triangle counts are the only difference.

Browser checks used Chromium with software rendering, not Safari or a real device.

## Not in this pass (done since)

The shipwreck's **tiger shark** (266 triangles) is a large animal that the large-creature passes missed, because it lives in the wreck's own library. The batfish beside it (268) is as simple. Both were rebuilt in [large creatures, pass 7](../large-creatures/tiger-shark.md).
